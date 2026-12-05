#!/usr/bin/env bash
# 增量索引性能基准：端到端延迟（保存→可搜索）+ indexer CPU 消耗
# 用法: bash scripts/bench-index.sh
set -u
BASE="${BASE:-http://127.0.0.1:8041}"
AGENTS_ROOT="${AGENTS_ROOT:-${CURSOR_ROOT:-./content}}"
TEST_DIR="${TEST_DIR:-.}"
INDEXER_PID=$(pgrep -f 'indexer/index.ts' | tail -1)
[ -z "$INDEXER_PID" ] && { echo "indexer 未运行"; exit 1; }

jiffies() { awk '{print $14+$15}' "/proc/$1/stat" 2>/dev/null || echo 0; }
cpu_delta_ms() { # $1=before $2=after → CPU 毫秒（jiffies 100Hz）
  echo $(( ( $2 - $1 ) * 10 ))
}

search_total() { # $1=关键词 → total
  curl -s "${BASE}/api/search?q=$(python3 -c "import urllib.parse,sys; print(urllib.parse.quote(sys.argv[1]))" "$1")" | grep -o '"total":[0-9]*' | head -1 | cut -d: -f2
}

wait_indexed() { # $1=关键词 $2=期望total(1) $3=超时s
  local deadline=$(( $(date +%s) + $3 ))
  while [ "$(date +%s)" -lt "$deadline" ]; do
    local t
    t=$(search_total "$1")
    if [ "$t" = "$2" ]; then return 0; fi
    sleep 0.3
  done
  return 1
}

echo "===== 增量索引基准（indexer PID $INDEXER_PID） ====="

# 1. 单文件创建（UUID 唯一词，避免 typo 容错误命中）
UID_A=$(cat /proc/sys/kernel/random/uuid)
F="$AGENTS_ROOT/$TEST_DIR/bench-temp-a.md"
printf '# Bench A\n唯一标记词 %s\n' "$UID_A" > "$F"
B=$(jiffies "$INDEXER_PID"); S=$(date +%s%N)
if wait_indexed "$UID_A" 1 30; then
  E=$(date +%s%N); A=$(jiffies "$INDEXER_PID")
  echo "单文件创建→可搜索: $(( (E-S)/1000000 ))ms   indexer CPU: $(cpu_delta_ms "$B" "$A")ms"
else
  echo "单文件创建超时"; A=$(jiffies "$INDEXER_PID")
fi

# 2. 单文件修改
UID_B=$(cat /proc/sys/kernel/random/uuid)
printf '# Bench A v2\n修改标记词 %s\n' "$UID_B" > "$F"
B=$(jiffies "$INDEXER_PID"); S=$(date +%s%N)
if wait_indexed "$UID_B" 1 30; then
  E=$(date +%s%N); A=$(jiffies "$INDEXER_PID")
  echo "单文件修改→可搜索: $(( (E-S)/1000000 ))ms   indexer CPU: $(cpu_delta_ms "$B" "$A")ms"
else
  echo "单文件修改超时"; A=$(jiffies "$INDEXER_PID")
fi

# 3. 批量创建 10 文件（每文件唯一 UUID 词）
UID_LAST=""
B=$(jiffies "$INDEXER_PID"); S=$(date +%s%N)
for i in $(seq 2 11); do
  uid=$(cat /proc/sys/kernel/random/uuid)
  printf '# Bench %s\n批量标记 %s\n' "$i" "$uid" > "$AGENTS_ROOT/$TEST_DIR/bench-temp-$i.md"
  UID_LAST="$uid"
done
if wait_indexed "$UID_LAST" 1 60; then
  E=$(date +%s%N); A=$(jiffies "$INDEXER_PID")
  echo "批量创建 10 文件→全部可搜索: $(( (E-S)/1000000 ))ms   indexer CPU: $(cpu_delta_ms "$B" "$A")ms"
else
  echo "批量创建超时"; A=$(jiffies "$INDEXER_PID")
fi

# 4. 批量删除（含单文件）
B=$(jiffies "$INDEXER_PID"); S=$(date +%s%N)
rm -f "$AGENTS_ROOT/$TEST_DIR"/bench-temp-*.md
deadline=$(( $(date +%s) + 60 ))
while [ "$(date +%s)" -lt "$deadline" ]; do
  t=$(search_total "$UID_LAST")
  if [ -z "$t" ] || [ "$t" = "0" ]; then break; fi
  sleep 0.3
done
E=$(date +%s%N); A=$(jiffies "$INDEXER_PID")
echo "批量删除 11 文件→搜索失效: $(( (E-S)/1000000 ))ms   indexer CPU: $(cpu_delta_ms "$B" "$A")ms"

# 5. 手动 sync（幂等兜底成本）
B=$(jiffies "$INDEXER_PID"); S=$(date +%s%N)
curl -s -X POST http://127.0.0.1:8042/sync >/dev/null
E=$(date +%s%N); sleep 1; A=$(jiffies "$INDEXER_PID")
echo "手动 sync（无变化幂等）: $(( (E-S)/1000000 ))ms 请求   indexer CPU: $(cpu_delta_ms "$B" "$A")ms"

# 6. 兜底扫描模拟（全量 diff 无变化）
B=$(jiffies "$INDEXER_PID"); S=$(date +%s%N)
curl -s -X POST http://127.0.0.1:8042/sync >/dev/null
E=$(date +%s%N); sleep 1; A=$(jiffies "$INDEXER_PID")
echo "重复 sync（稳定性）: $(( (E-S)/1000000 ))ms   indexer CPU: $(cpu_delta_ms "$B" "$A")ms"

echo
echo "===== indexer 进程当前资源 ====="
ps -o pid,rss,%cpu,time -p "$INDEXER_PID" | tail -1
