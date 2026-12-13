#!/usr/bin/env bash
# 冷场景 wedge 复现脚本（v7.2 调试用）：copy 103 → build → enable → 立即并发压测
# 用法：bash repro-cold.sh [concurrency] [duration]
set -euo pipefail
BASE=${BASE:-http://localhost:6580}
C=${1:-8}
D=${2:-30}
TS=$(date +%s)
LOGIN="dbg_$TS"; PASS="pass_$TS"; CAPTCHA="COLD$TS"

docker exec radar-redis redis-cli -a radar123 -n 1 SET "log_captcha_${CAPTCHA}" "$CAPTCHA" EX 600 > /dev/null 2>&1
curl -s -X POST "$BASE/services/v1/user/regist" -d "loginName=$LOGIN" -d "passwd=$PASS" -d "verifyPasswd=$PASS" -d "captcha=$CAPTCHA" > /dev/null
T=$(curl -s -X POST "$BASE/services/v1/user/login" -d "loginName=$LOGIN" -d "passwd=$PASS" -d "captcha=$CAPTCHA" | python3 -c "import json,sys;print(json.load(sys.stdin)['data']['x-auth-token'])")
AUTH="x-auth-token: $T"

R=$(curl -s -X POST -H "$AUTH" -H 'Content-Type: application/json' \
    -d "{\"id\":103,\"scenarioName\":\"bm_cold_$TS\",\"label\":\"BM_COLD_$TS\"}" \
    "$BASE/services/v1/scenario/copy")
echo "$R" | python3 -c "import json,sys;d=json.loads(sys.argv[1]);assert d['success'],d" "$R"
read -r SID GUID <<< "$(curl -s -H "$AUTH" "$BASE/services/v1/scenario/list" | python3 -c "
import json,sys
rows=json.load(sys.stdin)['data']['scenarioList']
m=[x for x in rows if x['label']=='BM_COLD_$TS']
assert m, 'scenario not found'
print(m[0]['id'], m[0]['guid'])")"
curl -s -X POST -H "$AUTH" "$BASE/services/v1/scenario/build/$SID" > /dev/null
curl -s -X POST -H "$AUTH" "$BASE/services/v1/scenario/enable/$SID" > /dev/null
echo "cold scenario sid=$SID guid=$GUID  (concurrency=$C duration=$D)"
echo "$SID $GUID $T" > /tmp/cold-scenario.txt

cd /opt/radar/benchmark
timeout $((D + 60)) python3 bench.py --guid "$GUID" --concurrency "$C" --duration "$D" --warmup 5 \
    --tag "DBG-COLD-C$C" --output "/tmp/DBG-COLD-C$C.json" 2>/dev/null \
  | python3 -c "import json,sys; r=json.load(sys.stdin); print('qps=%s samples=%s err=%s wall_p50=%s' % (r['qps'], r['samples'], r['error_rate'], r['wall_ms']['p50']))" \
  || echo "BENCH-TIMEOUT-OR-HANG"

curl -sf -m 5 -o /dev/null -w 'app_alive=%{http_code}\n' "$BASE/" || echo "APP-DEAD"
