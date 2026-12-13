#!/usr/bin/env bash
# v7.2 性能基准编排（在测试服务器 /opt/radar 执行，bench.py 同目录）——
#   环境采集 → 场景准备（copy 103 三种特征配置）→ 矩阵压测（S1/S2/S3 × 并发 1/8/32/64 × 3 轮）
#   → 虚拟线程对照（关虚拟线程重建 app，S1@64×3）→ 汇总 markdown → 清理场景 + verify-chain 回归
# 用法：bash run.sh   （结果目录默认 /tmp/radar-benchmark，可 OUT=... 覆盖）
set -euo pipefail
BASE=${BASE:-http://localhost:6580}
OUT=${OUT:-/tmp/radar-benchmark}
HERE=$(cd "$(dirname "$0")" && pwd)
TS=$(date +%s)
LOGIN="bm_$TS"; PASS="pass_$TS"; CAPTCHA="BMCAP$TS"
GRADS=${GRADS:-"1 8 32 64"}
ROUNDS=${ROUNDS:-3}
DURATION=${DURATION:-120}
WARMUP=${WARMUP:-20}
COMPOSE_DIR=${COMPOSE_DIR:-/opt/radar}

mkdir -p "$OUT"

step() { echo "==> [$(date +%H:%M:%S)] $1"; }

# ---------- 1. 环境采集 ----------
step "环境采集"
{
  echo "date: $(date -Is)"
  echo "host: $(hostname)"
  echo "cpu:  $(lscpu | grep 'Model name' | sed 's/Model name:\s*//') x $(nproc) vCPU"
  echo "mem:  $(free -h | awk '/Mem:/{print $2}')"
  echo "os:   $(lsb_release -ds 2>/dev/null || cat /etc/os-release | head -1)"
  echo "jdk:  $(docker exec radar-app java -version 2>&1 | head -1)"
  echo "image_created: $(docker inspect -f '{{.Created}}' radar-app)"
  echo "containers: $(docker ps --format '{{.Names}}={{.Image}}({{.Status}})' | tr '\n' ' ')"
} | tee "$OUT/env.txt"

# ---------- 2. 登录 + 场景准备 ----------
step "注册/登录 $LOGIN"
docker exec radar-redis redis-cli -a radar123 -n 1 SET "log_captcha_${CAPTCHA}" "$CAPTCHA" EX 600 > /dev/null 2>&1
curl -s -X POST "$BASE/services/v1/user/regist" -d "loginName=$LOGIN" -d "passwd=$PASS" -d "verifyPasswd=$PASS" -d "captcha=$CAPTCHA" > /dev/null
R=$(curl -s -X POST "$BASE/services/v1/user/login" -d "loginName=$LOGIN" -d "passwd=$PASS" -d "captcha=$CAPTCHA")
TOKEN=$(echo "$R" | python3 -c "import json,sys;print(json.load(sys.stdin)['data']['x-auth-token'])")
AUTH="x-auth-token: $TOKEN"

step "copy 模板 103 → 压测场景"
R=$(curl -s -X POST -H "$AUTH" -H 'Content-Type: application/json' \
    -d "{\"id\":103,\"scenarioName\":\"bm_scenario_$TS\",\"label\":\"BM_$TS\"}" \
    "$BASE/services/v1/scenario/copy")
echo "$R" | python3 -c "import json,sys;d=json.loads(sys.argv[1]);assert d['success'],d" "$R"
read -r SID GUID <<< "$(curl -s -H "$AUTH" "$BASE/services/v1/scenario/list" | python3 -c "
import json,sys
rows=json.load(sys.stdin)['data']['scenarioList']
m=[x for x in rows if x['label']=='BM_$TS']
assert m, 'scenario not found'
print(m[0]['id'], m[0]['guid'])")"
echo "    sid=$SID guid=$GUID"
curl -s -X POST -H "$AUTH" "$BASE/services/v1/scenario/build/$SID" > /dev/null
curl -s -X POST -H "$AUTH" "$BASE/services/v1/scenario/enable/$SID" > /dev/null
echo "$SID $GUID" > "$OUT/scenario.txt"

# ---------- 3. 特征开关辅助（S2=禁 AGGREGATE，S3=禁全部）----------
feat_set_status() {  # $1=类型过滤（ALL 或具体类型），$2=目标 status
  curl -s -H "$AUTH" "$BASE/services/v1/feature/list/$SID" | python3 -c "
import json,sys
rows=json.load(sys.stdin)['data']['list']
sel=[f for f in rows if '$1'=='ALL' or f.get('type')=='$1']
print('\n'.join(str(f['id']) for f in sel))" | while read -r FID; do
    [ -z "$FID" ] && continue
    curl -s -H "$AUTH" "$BASE/services/v1/feature/$FID" | python3 -c "
import json,sys,urllib.request
vo=json.load(sys.stdin)['data']['feature']
vo['status']=$2
req=urllib.request.Request('$BASE/services/v1/feature', data=json.dumps(vo).encode(), method='PUT',
    headers={'Content-Type':'application/json','x-auth-token':'$TOKEN'})
r=json.load(urllib.request.urlopen(req))
assert r.get('success'), r
print('    feature %s -> status %s' % (vo.get('featureName'), $2))"
  done
  sleep 3  # 缓存失效广播生效
}

# ---------- 4. 矩阵压测 ----------
run_round() {  # $1=tag $2=concurrency
  python3 "$HERE/bench.py" --guid "$GUID" --concurrency "$2" \
      --duration "$DURATION" --warmup "$WARMUP" --tag "$1" \
      --output "$OUT/$1.json" > /dev/null || echo "    [WARN] $1 非零退出（见 $OUT/$1.json err_msgs）"
  python3 -c "
import json
r=json.load(open('$OUT/$1.json'))
print('    %-14s qps=%-7s wall p50/95/99=%s/%s/%s ms  engine feat/strat p99=%s/%s ms  err=%s' % (
    r['tag'], r['qps'], r['wall_ms']['p50'], r['wall_ms']['p95'], r['wall_ms']['p99'],
    r['engine_features_ms']['p99'], r['engine_strategies_ms']['p99'], r['error_rate']))"
}

for SC in S1 S2 S3; do
  case $SC in
    S2) step "S2 禁用 AGGREGATE 特征"; feat_set_status AGGREGATE 2;;
    S3) step "S3 禁用全部特征";        feat_set_status ALL 2;;
  esac
  step "矩阵 $SC（梯度 $GRADS × $ROUNDS 轮 × ${DURATION}s）"
  for C in $GRADS; do
    for R in $(seq 1 "$ROUNDS"); do
      run_round "${SC}-C${C}-R${R}" "$C"
    done
    docker stats --no-stream --format 'table {{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}' \
        | tee -a "$OUT/docker-stats.txt" | sed 's/^/    /'
    sleep 10
  done
done

step "恢复全部特征启用"
feat_set_status ALL 1

# ---------- 5. 虚拟线程对照（B 组：关虚拟线程）----------
step "虚拟线程对照：关闭 SPRING_THREADS_VIRTUAL_ENABLED 重建 app"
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
            raise SystemExit('app service has no environment section')
        if in_app and l.strip() == 'environment:':
            lines.insert(i + 1, '      SPRING_THREADS_VIRTUAL_ENABLED: "false"')
            break
    else:
        raise SystemExit('app service not found')
    io.open(p, 'w', encoding='utf-8', newline='\n').write('\n'.join(lines))
    print('    compose patched (app service): virtual threads disabled')
PYEOF
( cd "$COMPOSE_DIR" && docker compose up -d --no-deps --force-recreate app > /dev/null 2>&1 )
for i in $(seq 1 30); do sleep 5; curl -sf -m 5 -o /dev/null "$BASE/" && break; done
echo "    app ready (virtual=false)"

step "VT-B 组：S1 @ 64 × $ROUNDS 轮"
feat_set_status ALL 1  # 确保全特征（S3 后已恢复，双保险）
for R in $(seq 1 "$ROUNDS"); do
  run_round "VTB-C64-R${R}" 64
done

step "恢复 compose 与虚拟线程默认开启"
cp "$OUT/compose.bak.yml" "$COMPOSE_DIR/docker-compose.yml"
( cd "$COMPOSE_DIR" && docker compose up -d --no-deps --force-recreate app > /dev/null 2>&1 )
for i in $(seq 1 30); do sleep 5; curl -sf -m 5 -o /dev/null "$BASE/" && break; done
echo "    app ready (virtual=true default)"

# ---------- 6. 汇总 ----------
step "汇总 markdown → $OUT/summary.md"
python3 - "$OUT" <<'PYEOF'
import glob, io, json, statistics, sys
out_dir = sys.argv[1]
rows = {}
for f in glob.glob(out_dir + '/*.json'):
    r = json.load(open(f, encoding='utf-8'))
    tag = r['tag']
    key = tag.rsplit('-R', 1)[0]
    rows.setdefault(key, []).append(r)

def median(rs, path):
    vals = []
    for r in rs:
        v = r
        for k in path.split('.'):
            v = v[k]
        vals.append(v)
    return statistics.median(vals)

lines = ['# Radar v7.2 性能基准原始数据（汇总）', '',
         '| 组 | QPS | 墙钟 p50 | p95 | p99 | 引擎 features p99 | 引擎 strategies p99 | 错误率 |',
         '|----|-----|---------|-----|-----|------------------|---------------------|--------|']
for key in sorted(rows):
    rs = rows[key]
    lines.append('| %s | %.1f | %.1f | %.1f | %.1f | %.1f | %.1f | %.3f%% |' % (
        key, median(rs, 'qps'), median(rs, 'wall_ms.p50'), median(rs, 'wall_ms.p95'),
        median(rs, 'wall_ms.p99'), median(rs, 'engine_features_ms.p99'),
        median(rs, 'engine_strategies_ms.p99'), median(rs, 'error_rate') * 100))
io.open(out_dir + '/summary.md', 'w', encoding='utf-8', newline='\n').write('\n'.join(lines) + '\n')
print('\n'.join(lines))
PYEOF

# ---------- 7. 清理与回归 ----------
step "删除压测场景"
curl -s -X DELETE -H "$AUTH" -H 'Content-Type: application/json' -d "[$SID]" \
    "$BASE/services/v1/scenario" | python3 -c "import json,sys;d=json.load(sys.stdin);print('    delete:', d.get('success'), d.get('msg',''))"

step "verify-chain 回归"
bash /opt/radar/verify-chain.sh > "$OUT/verify-chain.log" 2>&1 && echo "    回归通过" || { echo "    [WARN] 回归失败，见 $OUT/verify-chain.log"; }

echo
echo "===== 基准跑测完成：$OUT ====="
