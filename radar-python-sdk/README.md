# radar-sdk-py

[![CI](https://github.com/wfh45678/radar/actions/workflows/ci.yml/badge.svg)](https://github.com/wfh45678/radar/actions/workflows/ci.yml)
![Python](https://img.shields.io/badge/Python-3.9%2B-blue)
![License](https://img.shields.io/badge/License-MulanPSL--2.0-blue)

Radar 实时风控决策引擎官方 Python 客户端。风控 / 数据分析团队用 Python 把事件送进 Radar
拿实时决策结果——**只覆盖决策调用侧**（单笔 / 批量 / 回查），不含任何管理端 API。

## 安装

```bash
pip install radar-sdk-py
```

依赖仅 `requests>=2.25`，Python 3.9+。

## 快速开始

```python
from radar_sdk import RadarClient

client = RadarClient(base_url="http://radar-host:6580")   # 引擎地址
decision = client.decide(
    guid="<场景GUID>",                # 管理端场景详情可见
    event={                           # 事件字段平铺（与场景字段定义一致）
        "userId": "u1001",
        "amount": 990.0,
        "userIP": "203.0.113.24",
        "deviceId": "d-8f2c",
    },
    req_id="order-20261211-0001",    # 幂等键，缺省自动生成 UUID
)
print(decision.strategies)   # 策略执行结果（最终得分/处置）
print(decision.resp_times)   # 各阶段耗时（毫秒）
```

## 命中规则明细（trace 透出）

决策结果带完整命中明细，方便解释性与回流分析：

```python
for strategy_key, rules in (decision.hits_detail or {}).items():
    for rule in rules:
        print(strategy_key, rule.key, rule.value, rule.desc)
# 或扁平化：
for rule in decision.hit_rules():
    print(rule.key, rule.value, rule.desc)

# 原始响应全量字段永远可用（引擎新增字段无需升级 SDK）：
extra = decision.raw.get("features")
```

## 批量与简单压测

```python
from radar_sdk import BatchItem, decide_batch, benchmark

items = [BatchItem(guid="<场景GUID>", event=ev) for ev in events]
batch = decide_batch(client, items, max_workers=8)
for idx, err in batch.errors():
    print(f"第 {idx} 笔失败: {err}")     # 单笔失败不影响其他，结果与输入顺序对齐

report = benchmark(client, guid="<场景GUID>", event=sample_event, total=200, max_workers=8)
print(report.summary())   # total/ok/errors/qps/p50/p95/p99
```

## 防重放头（X-Timestamp / X-Nonce）

SDK 每个请求自动携带两个防重放头，无需任何配置：

- `X-Timestamp`：发送时刻 UTC epoch 秒
- `X-Nonce`：每次尝试新生成的 UUID hex（重试路径同样重新生成）

服务端仅在开启防重放开关（企业版 `radar.security.anti-replay.enabled`，默认关）时校验
这两个头（新鲜度 + 同窗口唯一性）；未开启时原样忽略，附加无害——开源引擎端点不受影响。

注意事项：

- 客户端时钟与服务器偏差需 ≤ 服务端窗口（`radar.security.anti-replay.window-seconds`，
  默认 300s）——NTP 环境下无感知；
- `headers` 中传入同名键会覆盖自动值（高级用法：nonce 撞车会被服务端拒，风险自负）。

## 异常处理

按可处置性分四类，全部继承 `radar_sdk.RadarError`：

```python
from radar_sdk import RadarConnectionError, RadarAuthError, RadarApiError, RadarResponseError

try:
    decision = client.decide(guid=guid, event=event)
except RadarConnectionError as e:
    ...  # 网络/超时——检查引擎地址与网络（连接失败已自动重试；读超时不重试防重复事件）
except RadarAuthError as e:
    ...  # 401/403——网关/反代鉴权配置问题
except RadarApiError as e:
    ...  # 引擎业务失败：e.msg 为原因（如「参数校验不通过」），e.payload["data"] 为校验明细
except RadarResponseError as e:
    ...  # 响应不可解析——检查是否命中反代错误页
```

## 参数说明

| 参数 | 默认 | 说明 |
|---|---|---|
| `base_url` | 必填 | 引擎地址，如 `http://radar-host:6580` |
| `timeout` | 10.0 | 单请求超时（秒）；实时决策线上口径通常百毫秒级 |
| `retries` | 1 | **连接阶段**失败重试次数（连接未建立=服务端必然未收到，重试安全）；**读超时不重试**（请求可能已到达并落库，防止重复事件） |
| `headers` | None | 附加请求头。开源引擎端点默认无鉴权；引擎前置网关/反代鉴权时传 `{"X-API-KEY": "..."}` 即可。同名 `X-Timestamp`/`X-Nonce` 键覆盖自动防重放头（见上文） |

## 相关文档

- 引擎与决策 API：[使用手册](https://gitee.com/freshday/radar/wikis/manual)
- Java 插件 SDK（Maven Central）：`radar-plugin-api`
- 主仓库：[wfh45678/radar](https://github.com/wfh45678/radar)
