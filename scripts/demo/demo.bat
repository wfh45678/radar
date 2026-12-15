@echo off
REM Radar 5-minute demo (v7.4) for Windows: compose up -> template import ->
REM sample events -> one label -> effect report. Requires docker + curl.
setlocal enabledelayedexpansion

set BASE_URL=http://localhost:6580
set USER_NAME=admin
set USER_PASS=123456
set LABEL=demo-effect

echo ==^> [1/6] Start compose stack (captcha disabled) + wait for app
set SYSCONF_CAPTCHAENABLED=false
docker compose up -d --build --profile app
set /a tries=0
:waitloop
timeout /t 10 /nobreak >nul
curl -sf -m 10 -o nul %BASE_URL%/ && goto ready
set /a tries+=1
if %tries% geq 6 ( echo app not ready, abort & exit /b 1 )
echo   retry %tries%...
goto waitloop
:ready
echo admin UI ready

echo ==^> [2/6] Login (JWT)
curl -sf -X POST %BASE_URL%/services/v1/user/login -F "userName=%USER_NAME%" -F "password=%USER_PASS%" -F "verification=0000" -o login.json
for /f "delims=" %%t in ('powershell -NoProfile -Command "(Get-Content login.json | ConvertFrom-Json).data.'x-auth-token'"') do set TOKEN=%%t
if "%TOKEN%"=="" ( echo login failed & type login.json & exit /b 1 )
echo token acquired

echo ==^> [3/6] Import official template transaction-risk
curl -sf -X POST -H "x-auth-token: %TOKEN%" "%BASE_URL%/services/v1/scenario/templates/transaction-risk/import?label=%LABEL%" -o import.json
for /f "delims=" %%i in ('powershell -NoProfile -Command "(Get-Content import.json | ConvertFrom-Json).data.id"') do set SCENARIO_ID=%%i
if "%SCENARIO_ID%"=="" ( echo template import failed & type import.json & exit /b 1 )
echo scenario id = %SCENARIO_ID%

curl -sf -H "x-auth-token: %TOKEN%" "%BASE_URL%/services/v1/scenario/%SCENARIO_ID%" -o detail.json
for /f "delims=" %%g in ('powershell -NoProfile -Command "(Get-Content detail.json | ConvertFrom-Json).data.guid"') do set SCENARIO_GUID=%%g
echo scenario guid = %SCENARIO_GUID%

curl -sf -X POST -H "x-auth-token: %TOKEN%" %BASE_URL%/services/v1/scenario/build/%SCENARIO_ID% >nul
curl -sf -X POST -H "x-auth-token: %TOKEN%" %BASE_URL%/services/v1/scenario/enable/%SCENARIO_ID% >nul
echo built and enabled

echo ==^> [4/6] Send sample events (2 normal + 1 high-amount)
set /a NOW_MS=(%random%+%random%)*1000
for %%i in (1 2 3) do (
  set AMOUNT=200
  set IP=223.104.3.66
  if %%i==3 ( set AMOUNT=5000 & set IP=45.12.33.7 )
  set REQ_ID=demo-%%i-%NOW_MS%
  curl -sf -X POST %BASE_URL%/services/v1/upload -H "Content-Type: application/json" -d "{\"guid\":\"%SCENARIO_GUID%\",\"reqId\":\"!REQ_ID!\",\"jsonInfo\":{\"eventId\":\"!REQ_ID!\",\"eventTime\":%NOW_MS%,\"userId\":\"demo-%%i\",\"amount\":!AMOUNT!,\"userIP\":\"!IP!\",\"deviceId\":\"demo-device\",\"mobile\":\"13800138000\"}}" -o resp.json
  echo   sent !REQ_ID!
)

echo ==^> [5/6] Push one label (FRAUD_CONFIRMED on the high-amount event)
set HIGH_REQ=demo-3-%NOW_MS%
curl -sf -X POST %BASE_URL%/services/v1/syncLabel -H "Content-Type: application/json" -d "{\"guid\":\"%SCENARIO_GUID%\",\"eventId\":\"%HIGH_REQ%\",\"label\":\"FRAUD_CONFIRMED\",\"source\":\"demo-script\",\"note\":\"demo confirmed\"}" && echo label pushed

echo ==^> [6/6] Effect report
curl -sf -X POST -H "x-auth-token: %TOKEN%" %BASE_URL%/services/v1/label/effect -H "Content-Type: application/json" -d "{\"scenarioId\":%SCENARIO_ID%,\"windowDays\":30}"
echo.
echo Demo complete. Open %BASE_URL% -^> Report -^> 效果评估 for the full view.
endlocal
