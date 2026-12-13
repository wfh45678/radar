#!/usr/bin/env bash
# v7.3 统计范围过滤端到端验证（服务器执行）——plan-v7.3 §4.3：
#   三特征对照：SUM(amount) 无过滤 / channel=alipay / channel=wechat
#   事件：3 条 alipay(100/200/300) + 3 条 wechat(50/60/70) → 总 780 / alipay 600 / wechat 180
#   校验：保存校验拒绝非法字段；无过滤行为不变；三特征数值互验。
set -euo pipefail
BASE=${BASE:-http://localhost:6580}
TS=$(date +%s)
LOGIN="sc_$TS"; PASS="pass_$TS"; CAPTCHA="SC$TS"

step() { echo "==> [$1] $2"; }

docker exec radar-redis redis-cli -a radar123 -n 1 SET "log_captcha_${CAPTCHA}" "$CAPTCHA" EX 600 > /dev/null 2>&1
curl -s -X POST "$BASE/services/v1/user/regist" -d "loginName=$LOGIN" -d "passwd=$PASS" -d "verifyPasswd=$PASS" -d "captcha=$CAPTCHA" > /dev/null
T=$(curl -s -X POST "$BASE/services/v1/user/login" -d "loginName=$LOGIN" -d "passwd=$PASS" -d "captcha=$CAPTCHA" | python3 -c "import json,sys;print(json.load(sys.stdin)['data']['x-auth-token'])")
AUTH="x-auth-token: $T"

step 1 "copy 模板 103 → 验证场景"
curl -s -X POST -H "$AUTH" -H 'Content-Type: application/json' \
    -d "{\"id\":103,\"scenarioName\":\"sc_scope_$TS\",\"label\":\"SC_$TS\"}" \
    "$BASE/services/v1/scenario/copy" > /dev/null
read -r SID GUID <<< "$(curl -s -H "$AUTH" "$BASE/services/v1/scenario/list" | python3 -c "
import json,sys
rows=json.load(sys.stdin)['data']['scenarioList']
m=[x for x in rows if x['label']=='SC_$TS']
assert m, 'scenario not found'
print(m[0]['id'], m[0]['guid'])")"
curl -s -X POST -H "$AUTH" "$BASE/services/v1/scenario/build/$SID" > /dev/null
curl -s -X POST -H "$AUTH" "$BASE/services/v1/scenario/enable/$SID" > /dev/null
echo "    sid=$SID guid=$GUID"

step 2 "加三个 SUM(amount) 统计特征（无过滤 / alipay / wechat）"
TEMPLATE=$(curl -s -H "$AUTH" "$BASE/services/v1/feature/list/$SID" | python3 -c "
import json,sys
rows=json.load(sys.stdin)['data']['list']
agg=[f for f in rows if f.get('type')=='AGGREGATE']
assert agg, 'no aggregate feature as template'
print(json.dumps(agg[0]))")
for i in all alipay wechat; do
    echo "$TEMPLATE" | python3 -c "
import json,sys,urllib.request
vo=json.loads(sys.stdin.read())
vo['id']=None
vo['label']='scope_$i'
vo['featureName']='scope_sum_$i'
vo['status']=1
d=vo['definition']
d['aggregateType']='SUM'
d['searchField']='deviceId'
d['functionField']='amount'
d['searchIntervalType']=5
d['searchIntervalValue']=1
d['filter']=None
conds=[{'column':'channel','operator':'Equal','value':'$i'}] if '$i' in ('alipay','wechat') else None
d['conditions']=conds
req=urllib.request.Request('$BASE/services/v1/feature', data=json.dumps(vo).encode(), method='PUT',
    headers={'Content-Type':'application/json','x-auth-token':'$T'})
r=json.load(urllib.request.urlopen(req))
assert r.get('success'), r
print('    feature scope_$i saved')"
done
sleep 3

step 3 "保存校验：非法字段应被拒绝"
curl -s -H "$AUTH" "$BASE/services/v1/feature/list/$SID" | python3 -c "
import json,sys,urllib.request
rows=json.load(sys.stdin)['data']['list']
vo=[f for f in rows if f.get('label')=='scope_all'][0]
vo['label']='scope_bad'
vo['featureName']='scope_bad_field'
d=vo['definition']
d['conditions']=[{'column':'no_such_field','operator':'Equal','value':'x'}]
req=urllib.request.Request('$BASE/services/v1/feature', data=json.dumps(vo).encode(), method='PUT',
    headers={'Content-Type':'application/json','x-auth-token':'$T'})
r=json.load(urllib.request.urlopen(req))
assert not r.get('success'), 'invalid field must be rejected: %s' % r
print('    rejected:', r.get('msg'))"

step 4 "传 6 条事件（3 alipay + 3 wechat，同一 deviceId）"
for i in 1 2 3; do
  for CH in alipay wechat; do
    AMOUNT=$([ "$CH" = "alipay" ] && echo $((i * 100)) || echo $((i * 10 + 40)))
    EVENT="{\"eventId\":\"sc_${TS}_${CH}_$i\",\"mobile\":\"1850000000$i\",\"userId\":\"u_${TS}\",\"eventTime\":${TS}000,\"userIP\":\"180.0.0.$i\",\"deviceId\":\"SC-DEVICE\",\"os\":\"ios\",\"amount\":$AMOUNT.0,\"channel\":\"$CH\"}"
    curl -s -X POST "$BASE/services/v1/uploadInfo" -d "scenarioGuid=$GUID" -d "reqId=sc_${TS}_${CH}_$i" --data-urlencode "jsonInfo=$EVENT" > /dev/null
  done
done
sleep 3

step 5 "断言三特征数值（总 780 / alipay 600 / wechat 180）"
R=$(curl -s -X POST "$BASE/services/v1/uploadInfo" -d "scenarioGuid=$GUID" -d "reqId=sc_${TS}_final" --data-urlencode "jsonInfo={\"eventId\":\"sc_${TS}_final\",\"mobile\":\"18500000009\",\"userId\":\"u_${TS}\",\"eventTime\":${TS}000,\"userIP\":\"180.0.0.9\",\"deviceId\":\"SC-DEVICE\",\"os\":\"ios\",\"amount\":1.0,\"channel\":\"unionpay\"}")
echo "$R" | python3 -c "
import json,sys
f=json.load(sys.stdin).get('features') or {}
vals={k.split('.')[-1]: v for k, v in f.items() if 'scope_sum_' in k}
print('    features:', vals)
assert vals.get('scope_sum_all') == 781.0, 'all=%s (expect 780+1)' % vals.get('scope_sum_all')
assert vals.get('scope_sum_alipay') == 600.0, 'alipay=%s' % vals.get('scope_sum_alipay')
assert vals.get('scope_sum_wechat') == 180.0, 'wechat=%s' % vals.get('scope_sum_wechat')
print('    数值互验通过：过滤正确圈选、无过滤=全量（含当前事件 780+1）')"

step 6 "清理场景"
curl -s -X DELETE -H "$AUTH" -H 'Content-Type: application/json' -d "[$SID]" "$BASE/services/v1/scenario" > /dev/null
echo "===== v7.3 统计范围验证通过 ====="
