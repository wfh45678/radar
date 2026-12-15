#!/usr/bin/env bash
# Radar 5-minute demo (v7.4): compose up -> import official template -> send
# sample events -> print decisions -> push one label -> query effect report.
#
# Requirements: docker + docker compose + curl. Windows: use demo.bat instead.
# All comments in English for cross-platform portability.
set -euo pipefail
cd "$(dirname "$0")/../.."

BASE_URL=${BASE_URL:-http://localhost:6580}
USER=${USER_NAME:-admin}
PASS=${USER_PASS:-123456}
LABEL="demo-effect"

echo "==> [1/6] Start compose stack (captcha disabled for demo) + wait for app"
export SYSCONF_CAPTCHAENABLED=false
docker compose up -d --build --profile app
echo "Waiting for admin UI (6x10s)..."
for i in 1 2 3 4 5 6; do
  sleep 10
  curl -sf -m 10 -o /dev/null "$BASE_URL/" && echo "admin UI ready" && break
  [ "$i" = 6 ] && { echo "app not ready, abort"; exit 1; }
  echo "  retry $i..."
done

echo "==> [2/6] Login (JWT)"
LOGIN=$(curl -sf -X POST "$BASE_URL/services/v1/user/login" \
  -F "userName=$USER" -F "password=$PASS" -F "verification=0000")
TOKEN=$(echo "$LOGIN" | sed -n 's/.*"x-auth-token":"\([^"]*\)".*/\1/p')
[ -n "$TOKEN" ] || { echo "login failed: $LOGIN"; exit 1; }
AUTH="x-auth-token: $TOKEN"

echo "==> [3/6] Import official template transaction-risk (one-click create)"
IMPORT=$(curl -sf -X POST -H "$AUTH" \
  "$BASE_URL/services/v1/scenario/templates/transaction-risk/import?label=$LABEL")
SCENARIO_ID=$(echo "$IMPORT" | sed -n 's/.*"id":\([0-9]*\).*/\1/p')
[ -n "$SCENARIO_ID" ] || { echo "template import failed: $IMPORT"; exit 1; }
echo "scenario id = $SCENARIO_ID"

DETAIL=$(curl -sf -H "$AUTH" "$BASE_URL/services/v1/scenario/$SCENARIO_ID")
SCENARIO_GUID=$(echo "$DETAIL" | sed -n 's/.*"guid":"\([^"]*\)".*/\1/p')
[ -n "$SCENARIO_GUID" ] || { echo "cannot read scenario guid: $DETAIL"; exit 1; }
echo "scenario guid = $SCENARIO_GUID"

curl -sf -X POST -H "$AUTH" "$BASE_URL/services/v1/scenario/build/$SCENARIO_ID" > /dev/null
curl -sf -X POST -H "$AUTH" "$BASE_URL/services/v1/scenario/enable/$SCENARIO_ID" > /dev/null
echo "built and enabled"

echo "==> [4/6] Send 5 sample events (same IP/device -> aggregate accumulates -> rules fire on later events)"
NOW_MS=$(( $(date +%s) * 1000 ))
for i in 1 2 3 4 5; do
  REQ_ID="demo-$NOW_MS-$i"
  RESP=$(curl -sf -X POST "$BASE_URL/services/v1/upload" -H "Content-Type: application/json" -d "{
    \"guid\": \"$SCENARIO_GUID\",
    \"reqId\": \"$REQ_ID\",
    \"jsonInfo\": {\"eventId\":\"$REQ_ID\",\"eventTime\":$NOW_MS,\"userId\":\"demo-$i\",
      \"amount\":300,\"userIP\":\"223.104.3.66\",\"deviceId\":\"demo-device\",\"mobile\":\"13800138000\"}
  }")
  RISK=$(echo "$RESP" | grep -o '"risk":"[a-z]*"' | head -1)
  echo "  sent $REQ_ID: ${RISK:-}"
done

echo "  waiting 6s for ES async refresh..."
sleep 6
echo "==> [5/6] Push one label (FRAUD_CONFIRMED on the high-amount event)"
curl -sf -X POST "$BASE_URL/services/v1/syncLabel" -H "Content-Type: application/json" -d "{
  \"guid\": \"$SCENARIO_GUID\",
  \"eventId\": \"demo-$NOW_MS-3\",
  \"label\": \"FRAUD_CONFIRMED\",
  \"source\": \"demo-script\",
  \"note\": \"demo: high-amount + foreign IP confirmed\"
}" && echo "label pushed"

echo "==> [6/6] Effect report (precision / false-positive rate / coverage)"
curl -sf -X POST -H "$AUTH" "$BASE_URL/services/v1/label/effect" \
  -H "Content-Type: application/json" -d "{\"scenarioId\":$SCENARIO_ID,\"windowDays\":30}"
echo ""
echo "Demo complete. Open $BASE_URL -> Report -> 效果评估 for the full view."
