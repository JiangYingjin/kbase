#!/usr/bin/env bash
# Demo 实例：独立端口 / 独立索引 / 独立缓存与构建目录，不触碰生产实例（8041 + kbase 索引）。
#
#   scripts/demo.sh build   构建到 .next-demo
#   scripts/demo.sh index   为 kbase_demo 建索引
#   scripts/demo.sh start   前台启动 http://127.0.0.1:8051
#   scripts/demo.sh start --bg   后台启动（pid 写入 /tmp/kbase-demo.pid）
#   scripts/demo.sh stop    停止后台实例
#   scripts/demo.sh status  查看端口与索引文档数
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

DEMO_PORT="${DEMO_PORT:-8051}"
DEMO_INDEX="${DEMO_INDEX:-kbase_demo}"
DEMO_DIST="${DEMO_DIST:-.next-demo}"
DEMO_CACHE="${DEMO_CACHE:-/tmp/kbase-demo-cache}"
DEMO_PIDFILE="${DEMO_PIDFILE:-/tmp/kbase-demo.pid}"
DEMO_SOURCES="${DEMO_SOURCES:-$ROOT/demo/sources.demo.json}"

export PORT="$DEMO_PORT"
export MEILI_INDEX="$DEMO_INDEX"
export NEXT_DIST_DIR="$DEMO_DIST"
export KBASE_CACHE_DIR="$DEMO_CACHE"
export KBASE_SOURCES_CONFIG="$DEMO_SOURCES"
# 索引器事件与站点 WebSocket 用同一 token；demo 允许空值
export KBASE_EVENT_TOKEN="${KBASE_EVENT_TOKEN:-demo-local-token}"

if [[ "$DEMO_PORT" == "8041" || "$DEMO_INDEX" == "kbase" ]]; then
  echo "refusing to run demo on production port/index ($DEMO_PORT/$DEMO_INDEX)" >&2
  exit 1
fi

cmd="${1:-start}"

case "$cmd" in
  build)
    echo "==> building demo bundle into $DEMO_DIST"
    pnpm build
    ;;
  index)
    echo "==> indexing $DEMO_SOURCES -> $DEMO_INDEX"
    pnpm exec tsx scripts/one-shot-index.ts
    ;;
  start)
    if [[ ! -d "$DEMO_DIST" ]]; then
      echo "missing $DEMO_DIST; run: scripts/demo.sh build" >&2
      exit 1
    fi
    if [[ "${2:-}" == "--bg" ]]; then
      if [[ -f "$DEMO_PIDFILE" ]] && kill -0 "$(cat "$DEMO_PIDFILE")" 2>/dev/null; then
        echo "demo already running (pid $(cat "$DEMO_PIDFILE"))" >&2
        exit 1
      fi
      # setsid 让 pnpm 与 node 进入同一进程组，stop 时按组回收，避免只杀 wrapper
      setsid pnpm serve >"/tmp/kbase-demo.log" 2>&1 &
      echo $! >"$DEMO_PIDFILE"
      echo "==> demo started on http://127.0.0.1:$DEMO_PORT (pid $(cat "$DEMO_PIDFILE"), log /tmp/kbase-demo.log)"
    else
      echo "==> demo on http://127.0.0.1:$DEMO_PORT (index $DEMO_INDEX)"
      exec pnpm serve
    fi
    ;;
  stop)
    if [[ ! -f "$DEMO_PIDFILE" ]]; then
      echo "no pidfile: $DEMO_PIDFILE" >&2
      exit 1
    fi
    pid="$(cat "$DEMO_PIDFILE")"
    if kill -0 "$pid" 2>/dev/null; then
      kill -TERM -- "-$pid" 2>/dev/null || kill "$pid"
      timeout 8 bash -c "while kill -0 $pid 2>/dev/null; do sleep 0.2; done" || kill -9 -- "-$pid" 2>/dev/null || true
      echo "==> stopped (pid $pid)"
      ss -tlnp 2>/dev/null | grep -E ":$DEMO_PORT\\b" && echo "warning: port $DEMO_PORT still listening" || true
    else
      echo "stale pidfile (pid $pid not running)"
    fi
    rm -f "$DEMO_PIDFILE"
    ;;
  status)
    ss -tlnp 2>/dev/null | grep -E ":$DEMO_PORT\\b" || echo "port $DEMO_PORT: not listening"
    curl -s -m 3 "http://127.0.0.1:$DEMO_PORT/api/meta" || true
    echo
    ;;
  *)
    echo "usage: $0 {build|index|start [--bg]|stop|status}" >&2
    exit 1
    ;;
esac
