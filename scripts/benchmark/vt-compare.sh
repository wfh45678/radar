#!/usr/bin/env bash
# v7.2 VT 对照 + 聚合索引效果验证（干净基线；服务器执行）
#   阶段1：VT-on C64 × 2 轮（轮间清空集合，等量基线）
#   阶段2：VT-off C64 × 2 轮（同条件）——虚拟线程净收益对照
#   阶段3：VT-on 灌 ~15 万事件后 C64 一轮——大集合下聚合复合索引效果（对照修复前 6 QPS/11s）
set -euo pipefail
BASE=${BASE:-http://localhost:6580}
OUT=${OUT:-/tmp/radar-vt-compare}
HERE=$(cd "$(dirname "$0")" && pwd)
TS=$(date +%s)
COMPOSE_DIR=${COMPOSE_DIR:-/opt/radar}
mkdir -p "$OUT"

step() { echo "==> [$(date +%H:%M:%S)] $1"; }

mongo_clear() {
    docker exec radar-mongo mongo --quiet -u admin -p radar123 --authenticationDatabase admin radar \
        --eval "db.getCollection('$1').deleteMany({})" > /dev/null 2>&1
}

# 登录 + 场景
docker exec radar-redis redis-cli -a radar123 -n 1 SET "log_captcha_VT$TS" "VT$TS" EX 600 > /dev/null 2>&1
curl -s -X POST "$BASE/services/v1/user/regist" -d "loginName=vt_$TS" -d "passwd=pass_$TS" -d "verifyPasswd=pass_$TS" -d "captcha=VT$TS" > /dev/null
T=$(curl -s -X POST "$BASE/services/v1/user/login" -d "loginName=vt_$TS" -d "passwd=pass_$TS" -d "captcha=VT$TS" | python3 -c "import json,sys;print(json.load(sys.stdin)['data']['x-auth-token'])")
AUTH="x-auth-token: $T"
curl -s -X POST -H "$AUTH" -H 'Content-Type: application/json' \
    -d "{\"id\":103,\"scenarioName\":\"vt_scenario_$TS\",\"label\":\"VT_$TS\"}" \
    "$BASE/services/v1/scenario/copy" > /dev/null
read -r SID GUID <<< "$(curl -s -H "$AUTH" "$BASE/services/v1/scenario/list" | python3 -c "
import json,sys
rows=json.load(sys.stdin)['data']['scenarioList']
m=[x for x in rows if x['label']=='VT_$TS']
assert m, 'scenario not found'
print(m[0]['id'], m[0]['guid'])")"
curl -s -X POST -H "$AUTH" "$BASE/services/v1/scenario/build/$SID" > /dev/null
curl -s -X POST -H "$AUTH" "$BASE/services/v1/scenario/enable/$SID" > /dev/null
COLL="entity_$SID"
echo "    sid=$SID guid=$GUID coll=$COLL"
docker exec radar-mongo mongo --quiet -u admin -p radar123 --authenticationDatabase admin radar \
    --eval "print('indexes:', db.getCollection('$COLL').getIndexes().map(i=>JSON.stringify(i.key)).join(' '))" 2>/dev/null
echo "$SID $GUID" > "$OUT/scenario.txt"

run_round() {
    mongo_clear "$COLL"
    python3 "$HERE/bench.py" --guid "$GUID" --concurrency 64 --duration 120 --warmup 20 \
        --tag "$1" --output "$OUT/$1.json" > /dev/null
    python3 -c "
import json
r=json.load(open('$OUT/$1.json'))
n=r.get('warmup_n',0)
print('    %-12s qps=%-7s p50=%-8s p99=%-8s feat_p99=%-7s err=%s' % (
    r['tag'], r['qps'], r['wall_ms']['p50'], r['wall_ms']['p99'], r['engine_features_ms']['p99'], r['error_rate']))"
}

# 阶段1：VT-on（当前默认）
step "阶段1 VT-on C64 × 2 轮（轮间清空集合）"
run_round VT-ON-R1
run_round VT-ON-R2

# 阶段2：VT-off
step "阶段2 关闭虚拟线程重建 app"
cp "$COMPOSE_DIR/docker-compose.yml" "$OUT/compose.bak.yml"
python3 - "$COMPOSE_DIR/docker-compose.yml" <<'PYEOF'
import io, sys
p = sys.argv[1]
lines = io.open(p, encoding='utf-8').read().replace('\r\n', '\n').split('\n')
if not any('SPRING_THREADS_VIRTUAL_ENABLED' in l for l in lines):
    in_app = False
    for i, l in enumerate(lines):
        if l.startswith('  app:'):
            in_app = True
            continue
        if in_app and l.startswith('  ') and not l.startswith('    ') and l.rstrip().endswith(':'):
            raise SystemExit('no env in app')
        if in_app and l.strip() == 'environment:':
            lines.insert(i + 1, '      SPRING_THREADS_VIRTUAL_ENABLED: "false"')
            break
    io.open(p, 'w', encoding='utf-8', newline='\n').write('\n'.join(lines))
    print('    compose patched: VT off')
PYEOF
( cd "$COMPOSE_DIR" && docker compose up -d --no-deps --force-recreate app > /dev/null 2>&1 )
for i in $(seq 1 40); do sleep 5; curl -sf -m 5 -o /dev/null "$BASE/" && break; done
step "阶段2 VT-off C64 × 2 轮（轮间清空集合）"
run_round VT-OFF-R1
run_round VT-OFF-R2

step "恢复虚拟线程默认开启"
cp "$OUT/compose.bak.yml" "$COMPOSE_DIR/docker-compose.yml"
( cd "$COMPOSE_DIR" && docker compose up -d --no-deps --force-recreate app > /dev/null 2>&1 )
for i in $(seq 1 40); do sleep 5; curl -sf -m 5 -o /dev/null "$BASE/" && break; done

# 阶段3：大集合聚合索引效果（VT-on，先清空再灌 15 万+ 再压测）
step "阶段3 灌大集合（C64 × 480s ≈ 15 万事件）后压测一轮"
mongo_clear "$COLL"
python3 "$HERE/bench.py" --guid "$GUID" --concurrency 64 --duration 480 --warmup 20 \
    --tag BIGFILL --output "$OUT/BIGFILL.json" > /dev/null
docker exec radar-mongo mongo --quiet -u admin -p radar123 --authenticationDatabase admin radar \
    --eval "print('docs:', db.getCollection('$COLL').count())" 2>/dev/null
run_round BIG-C64

step "清理场景"
curl -s -X DELETE -H "$AUTH" -H 'Content-Type: application/json' -d "[$SID]" "$BASE/services/v1/scenario" > /dev/null
echo "===== VT 对照完成：$OUT ====="
