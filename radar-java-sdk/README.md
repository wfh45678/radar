# radar-sdk-java

[![CI](https://github.com/wfh45678/radar/actions/workflows/ci.yml/badge.svg)](https://github.com/wfh45678/radar/actions/workflows/ci.yml)
![Java](https://img.shields.io/badge/Java-17%2B-blue)
![License](https://img.shields.io/badge/License-MulanPSL--2.0-blue)

Radar 实时风控决策引擎官方 Java 客户端——**只覆盖决策调用侧**（单笔/批量/回查/状态与标签回流），
不含任何管理端 API。**零第三方依赖**（HTTP 走 `java.net.http`，JSON 用内置轻量解析器）。

## 安装

```xml
<dependency>
  <groupId>cn.riskengine</groupId>
  <artifactId>radar-sdk-java</artifactId>
  <version>1.1.0</version>
</dependency>
```

（发布到 Maven Central 后可用；源码随主仓 `radar-java-sdk/` 目录分发。）

## 快速开始

```java
try (RadarClient client = RadarClient.builder()
        .baseUrl("http://radar-host:6580")
        .build()) {
    DecisionResult decision = client.decide("<场景GUID>", "order-20261215-0001",
            "{\"userId\":\"u1001\",\"amount\":990,\"userIP\":\"203.0.113.24\"}");
    System.out.println(decision.getStrategies());   // 策略执行结果
    decision.hitRules().forEach(r ->
            System.out.println(r.getKey() + " " + r.getValue() + " " + r.getDesc()));  // 命中明细
    System.out.println(decision.getRespTimes());    // 各阶段耗时
}
```

## 标签回流（效果闭环）

```java
client.syncLabel("<场景GUID>", "order-20261215-0001",
        "FRAUD_CONFIRMED", "人工核实成立", "case-system");
```

## 批量

```java
List<Object> results = client.decideBatch(List.of(
        new RadarClient.DecisionRequest(guid, eventJson1),
        new RadarClient.DecisionRequest(guid, eventJson2)), 8);
// 与输入顺序对齐；失败项为 RadarException
```

## 防重放头（X-Timestamp / X-Nonce）

SDK 每个请求自动携带两个防重放头，无需任何配置：

- `X-Timestamp`：发送时刻 UTC epoch 秒
- `X-Nonce`：每次尝试新生成的 UUID（重试路径同样重新生成）

服务端仅在开启防重放开关（企业版 `radar.security.anti-replay.enabled`，默认关）时校验
这两个头（新鲜度 + 同窗口唯一性）；未开启时原样忽略，附加无害——开源引擎端点不受影响。

注意事项：

- 客户端时钟与服务器偏差需 ≤ 服务端窗口（`radar.security.anti-replay.window-seconds`，
  默认 300s）——NTP 环境下无感知；
- `headers` 中传入同名头会覆盖自动值（高级用法：nonce 撞车会被服务端拒，风险自负）。

## 异常处理（四分类，均继承 RadarException）

| 异常 | 语义 |
|---|---|
| `RadarConnectionException` | 网络/超时（连接失败已自动重试；**读超时不重试**——事件可能已到达落库，防重复） |
| `RadarAuthException` | 401/403（网关/反代鉴权配置） |
| `RadarApiException` | 引擎业务失败（msg 含原因，如「参数校验不通过」） |
| `RadarResponseException` | 响应不可解析（反代错误页） |

参数：`timeoutMs`（缺省 10000）、`retries`（连接失败重试，缺省 1）、`headers`（网关鉴权场景传
`{"X-API-KEY":"..."}`；开源引擎端点默认无鉴权）。

## 相关文档

- 引擎与决策 API：[使用手册](https://gitee.com/freshday/radar/wikis/manual)
- Python SDK：[radar-sdk-py](https://pypi.org/project/radar-sdk-py/)
- 主仓库：[wfh45678/radar](https://github.com/wfh45678/radar)
