#!/usr/bin/env bash
# v7.1 策略回测沙箱专项验证（在测试服务器执行）——plan-v7.1 §4.4 验收：
#   RUN1 未改副本重放 → 与生产决策完全一致（一致性）
#   RUN2 副本阈值放宽（median=high=100000）→ 沙箱 reject 下降、生产分布不变（Δ 方向）
#   RUN3 自对比（source==target）→ notes 含 selfCompare
#   对账  ES terms 聚合 vs 报告 prod 分布（抽样策略逐一核对）
set -euo pipefail
BASE=${BASE:-http://localhost:6580}
TS=$(date +%s)
LOGIN="bt_$TS"; PASS="pass_$TS"; CAPTCHA="BTCAP$TS"
BT_BEGIN=$(((TS - 3600) * 1000)); BT_END=$(((TS + 600) * 1000))

step() { echo "==> [$1] $2"; }
assert_ok() { python3 -c "import json,sys;d=json.loads(sys.argv[1]);assert d.get('success'), sys.argv[1]" "$1"; }

# [1] 注册 + 登录
step 1 "注册并登录 $LOGIN"
docker exec radar-redis redis-cli -a radar123 -n 1 SET "log_captcha_${CAPTCHA}" "$CAPTCHA" EX 300 > /dev/null 2>&1
curl -s -X POST "$BASE/services/v1/user/regist" -d "loginName=$LOGIN" -d "passwd=$PASS" -d "verifyPasswd=$PASS" -d "captcha=$CAPTCHA" > /dev/null
R=$(curl -s -X POST "$BASE/services/v1/user/login" -d "loginName=$LOGIN" -d "passwd=$PASS" -d "captcha=$CAPTCHA")
assert_ok "$R"
TOKEN=$(echo "$R" | python3 -c "import json,sys;print(json.load(sys.stdin)['data']['x-auth-token'])")
AUTH="x-auth-token: $TOKEN"

# [2] copy 模板 103 → 事件源场景，build + enable
step 2 "copy 模板 103 → 事件源场景"
R=$(curl -s -X POST -H "$AUTH" -H 'Content-Type: application/json' \
    -d "{\"id\":103,\"scenarioName\":\"bt_src_$TS\",\"label\":\"BT_SRC_$TS\"}" \
    "$BASE/services/v1/scenario/copy")
assert_ok "$R"
R=$(curl -s -H "$AUTH" "$BASE/services/v1/scenario/list")
read -r SRC_ID SRC_GUID <<< "$(echo "$R" | python3 -c "
import json,sys
rows=json.load(sys.stdin)['data']['scenarioList']
m=[x for x in rows if x['label']=='BT_SRC_$TS']
assert m, 'scenario not found'
print(m[0]['id'], m[0]['guid'])")"
echo "    srcId=$SRC_ID guid=$SRC_GUID"
curl -s -X POST -H "$AUTH" "$BASE/services/v1/scenario/build/$SRC_ID" > /dev/null
curl -s -X POST -H "$AUTH" "$BASE/services/v1/scenario/enable/$SRC_ID" > /dev/null
echo "    build + enable 完成"

# [3] 上传 8 条事件（amount 阶梯 + 3 组 deviceId 制造混合决策与频次命中）
step 3 "上传 8 条事件"
for i in 1 2 3 4 5 6 7 8; do
  AMOUNT=$((i * 3000))
  REQID="bt_req_${TS}_$i"
  EVENT="{\"eventId\":\"$REQID\",\"mobile\":\"1851624990$i\",\"userId\":\"user_${TS}_$i\",\"eventTime\":${TS}000,\"userIP\":\"180.175.166.14$i\",\"deviceId\":\"BT-DEVICE-$((i % 3))\",\"os\":\"ios\",\"amount\":$AMOUNT.0,\"channel\":\"alipay\"}"
  R=$(curl -s -X POST "$BASE/services/v1/uploadInfo" -d "scenarioGuid=$SRC_GUID" -d "reqId=$REQID" --data-urlencode "jsonInfo=$EVENT")
  assert_ok "$R"
  echo "$R" | python3 -c "
import json,sys
d=json.load(sys.stdin)
st=d.get('strategies') or {}
print('    event#%s amount=%s -> %s' % (sys.argv[1], sys.argv[2], {k: v['risk'] for k, v in st.items()}))" "$i" "$AMOUNT"
done
sleep 3
# [4] copy 事件源 → 回测副本（不 build 不 enable，INIT 隔离）
step 4 "copy 事件源 → 回测副本（INIT）"
R=$(curl -s -X POST -H "$AUTH" -H 'Content-Type: application/json' \
    -d "{\"id\":$SRC_ID,\"scenarioName\":\"bt_tgt_$TS\",\"label\":\"BT_TGT_$TS\"}" \
    "$BASE/services/v1/scenario/copy")
assert_ok "$R"
TGT_ID=$(curl -s -H "$AUTH" "$BASE/services/v1/scenario/list" | python3 -c "
import json,sys
rows=json.load(sys.stdin)['data']['scenarioList']
print([x for x in rows if x['label']=='BT_TGT_$TS'][0]['id'])")
echo "    tgtId=$TGT_ID"

run_backtest() {
  curl -s -X POST -H "$AUTH" -H 'Content-Type: application/json' \
      -d "{\"sourceScenarioId\":$1,\"targetScenarioId\":$2,\"beginTime\":$BT_BEGIN,\"endTime\":$BT_END,\"limit\":1000}" \
      "$BASE/services/v1/backtest"
}

# [5] RUN1：未改副本 → 沙箱决策 == 生产决策（逐策略逐一断言）
step 5 "RUN1 未改副本重放（一致性断言）"
R=$(run_backtest "$SRC_ID" "$TGT_ID")
echo "$R" | python3 -c "
import json,sys
d=json.load(sys.stdin); assert d['success'], d
r=d['data']['report']
print('    sampled=%s total=%s truncated=%s elapsed=%sms notes=%s' % (r['sampled'], r['total'], r['truncated'], r['elapsedMs'], [n['code'] for n in r['notes']]))
assert r['sampled'] >= 8 and not r['truncated'], 'sampled=%s total=%s' % (r['sampled'], r['total'])
assert r['strategies'], 'no strategies replayed'
for s in r['strategies']:
    p, q = s['prod'], s['sand']
    print('    strategy=%s comparable=%s prod=(%d/%d/%d) sand=(%d/%d/%d) rules=%d' % (
        s['strategy'], s['comparable'], p['pass'],p['review'],p['reject'], q['pass'],q['review'],q['reject'], len(s['rules'])))
    assert s['comparable'], 'strategy %s should have prod counterpart' % s['strategy']
    assert (p['pass'],p['review'],p['reject'])==(q['pass'],q['review'],q['reject']), \
        'unmodified copy must reproduce prod exactly: %s' % s['strategy']
print('    RUN1 OK')"

# [6] 放宽副本阈值（median=high=100000 → 低分不再 reject）→ RUN2 Δ 方向断言
step 6 "放宽副本阈值 → RUN2（Δ 方向断言）"
STRAT_ID=$(curl -s -X POST -H "$AUTH" -H 'Content-Type: application/json' \
    -d "{\"scenarioId\":$TGT_ID,\"pageNo\":1,\"pageSize\":50}" \
    "$BASE/services/v1/strategy" | python3 -c "
import json,sys
d=json.load(sys.stdin)
rows=d['data']['page']['list']
assert rows, 'no strategy in copy'
print(rows[0]['id'])")
curl -s -H "$AUTH" "$BASE/services/v1/strategy/$STRAT_ID" | python3 -c "
import json,sys,urllib.request
vo=json.load(sys.stdin)['data']['strategy']
vo['median']=100000; vo['high']=100000
req=urllib.request.Request('$BASE/services/v1/strategy', data=json.dumps(vo).encode(), method='PUT',
    headers={'Content-Type':'application/json','x-auth-token':'$TOKEN'})
resp=json.load(urllib.request.urlopen(req))
assert resp.get('success'), resp
print('    strategy %s threshold -> median=100000 high=100000' % vo['id'])"
R=$(run_backtest "$SRC_ID" "$TGT_ID")
echo "$R" | python3 -c "
import json,sys
d=json.load(sys.stdin); assert d['success'], d
r=d['data']['report']
for s in r['strategies']:
    p, q = s['prod'], s['sand']
    print('    strategy=%s prod=(%d/%d/%d) sand=(%d/%d/%d)' % (s['strategy'], p['pass'],p['review'],p['reject'], q['pass'],q['review'],q['reject']))
    assert q['reject'] < p['reject'], \
        'loosened threshold must reduce reject: prod=%s sand=%s' % (p['reject'], q['reject'])
    print('    Δ: reject %d -> %d, pass %d -> %d' % (p['reject'], q['reject'], p['pass'], q['pass']))
print('    RUN2 OK: 放宽后沙箱 reject 显著下降（Δ 方向正确）')"

# [7] RUN3 自对比 → notes 含 selfCompare
step 7 "RUN3 自对比（notes 断言）"
R=$(run_backtest "$SRC_ID" "$SRC_ID")
echo "$R" | python3 -c "
import json,sys
d=json.load(sys.stdin); assert d['success'], d
codes=[n['code'] for n in d['data']['report']['notes']]
print('    notes=%s' % codes)
assert 'selfCompare' in codes, codes
print('    RUN3 OK')"

# [8] ES 对账：terms 聚合 vs 报告 prod 分布（逐策略）
step 8 "ES terms 聚合对账"
R=$(run_backtest "$SRC_ID" "$TGT_ID")
echo "$R" > /tmp/bt_report.json
INDEX=$(echo "$SRC_GUID" | tr '[:upper:]' '[:lower:]')
echo "$R" | python3 -c "
import json,sys,subprocess
d=json.load(sys.stdin); r=d['data']['report']
for s in r['strategies']:
    field='strategies.%s.risk' % s['strategy']
    q={'size':0,'query':{'range':{'fields.eventTime':{'gte':$BT_BEGIN,'lte':$BT_END}}},'aggs':{'d':{'terms':{'field':field,'size':10}}}}
    out=subprocess.run(['docker','exec','radar-es','curl','-s','localhost:9200/$INDEX/_search',
        '-H','Content-Type: application/json','-d',json.dumps(q)],capture_output=True,text=True)
    buckets={b['key']:b['doc_count'] for b in json.loads(out.stdout)['aggregations']['d']['buckets']}
    p=s['prod']
    for risk,key in [('pass','pass'),('review','review'),('reject','reject')]:
        es=buckets.get(key,0); rep=p[risk]
        assert es==rep, 'ES mismatch strategy=%s risk=%s es=%s report=%s' % (s['strategy'],key,es,rep)
    print('    strategy=%s ES 对账一致: %s' % (s['strategy'], buckets))
print('    对账 OK')"

echo
echo "===== v7.1 策略回测验证全部通过 ====="
