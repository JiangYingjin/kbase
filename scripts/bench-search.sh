#!/usr/bin/env bash
# Cursor Search 性能基准（本地直连 127.0.0.1:8041，不含网络噪声）
# 用法: bash scripts/bench-search.sh [并发数] [每查询次数]
# 输出: 场景矩阵单查耗时（min/p50/p95/p99）+ 并发压测 P50/P95/P99
set -u

BASE="${BASE:-http://127.0.0.1:8041}"
CONCURRENCY="${1:-10}"
ROUNDS="${2:-20}"

# 搜索场景矩阵（覆盖真实使用模式）
QUERIES=(
  "规约"                              # 精确术语
  "提交"                              # 通用高频词
  "怎么提交代码"                      # 口语化长句
  "绘画"                              # 语音错字（同义=会话）
  "authelia"                          # 英文专有名词
  "basic auth"                        # 中英混合
  "django"                            # 前缀/补全型
  "pm2 restart"                       # 命令组合
  "contentHash"                       # 代码标识符
  "基于 ASR 面试复盘"                 # 领域长句
  "django 部署"                       # 多词组合
  "x"                                 # 单字符边界
  "zkjqewlmnx"                        # 无命中词
  ""                                  # 空查询
)

percentile() {
  # 输入: 每行一个毫秒数（stdin）；$1=百分位
  sort -n | awk -v p="$1" '{a[NR]=$1} END {if (NR==0) print "N/A"; else {idx=int(p/100*NR); if (idx<1) idx=1; if (idx>NR) idx=NR; printf "%.1f", a[idx]}}'
}

echo "===== 搜索场景矩阵（每查询 ${ROUNDS} 次，本地直连） ====="
printf "%-28s %8s %8s %8s %8s %8s\n" "场景" "min(ms)" "p50" "p95" "p99" "命中"
for q in "${QUERIES[@]}"; do
  times=$(mktemp)
  hits=""
  for _ in $(seq 1 "$ROUNDS"); do
    resp=$(curl -s -o /dev/null -w '%{time_total}' "${BASE}/api/search?q=$(python3 -c "import urllib.parse,sys; print(urllib.parse.quote(sys.argv[1]))" "$q")")
    awk -v t="$resp" 'BEGIN {printf "%.2f\n", t*1000}' >> "$times"
    hits=$(curl -s "${BASE}/api/search?q=$(python3 -c "import urllib.parse,sys; print(urllib.parse.quote(sys.argv[1]))" "$q")" | grep -o '"total":[0-9]*' | head -1 | cut -d: -f2)
  done
  label=$( [ -z "$q" ] && echo "(空查询)" || echo "$q" )
  printf "%-28s %8s %8s %8s %8s %8s\n" \
    "$label" \
    "$(cat "$times" | percentile 0)" \
    "$(cat "$times" | percentile 50)" \
    "$(cat "$times" | percentile 95)" \
    "$(cat "$times" | percentile 99)" \
    "${hits:-0}"
  rm -f "$times"
done

echo
echo "===== 并发压测（${CONCURRENCY} 并发 × ${ROUNDS} 轮，查询词: 规约） ====="
times_c=$(mktemp)
for i in $(seq 1 "$ROUNDS"); do
  seq 1 "$CONCURRENCY" | xargs -P "$CONCURRENCY" -I{} sh -c \
    'curl -s -o /dev/null -w "%{time_total}" "$1/api/search?q=%E8%A7%84%E7%BA%A6"' \
    sh "$BASE" 2>/dev/null | awk '{printf "%.2f\n", $1*1000}' >> "$times_c"
done
printf "共 %s 请求  min: %s ms  p50: %s ms  p95: %s ms  p99: %s ms  max: %s ms\n" \
  "$(( CONCURRENCY * ROUNDS ))" \
  "$(cat "$times_c" | percentile 0)" \
  "$(cat "$times_c" | percentile 50)" \
  "$(cat "$times_c" | percentile 95)" \
  "$(cat "$times_c" | percentile 99)" \
  "$(cat "$times_c" | sort -n | tail -1)"
rm -f "$times_c"
