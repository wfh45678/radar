# radar-sdk-go

Radar 实时风控决策引擎官方 Go 客户端——只覆盖决策调用侧（单笔/批量/回查/状态与标签回流），
不含任何管理端 API。**标准库 only**（net/http + encoding/json），Go 1.21+。

## 安装

```bash
go get gitee.com/freshday/radar-sdk-go
```

## 快速开始

```go
client, _ := radarsdk.New("http://radar-host:6580")
decision, err := client.Decide("<场景GUID>", map[string]any{
    "userId": "u1001", "amount": 990.0, "userIP": "203.0.113.24",
}, "order-20261215-0001")
if err != nil { panic(err) }
for _, rule := range decision.HitRules() {
    fmt.Println(rule.Key, rule.Value, rule.Desc)
}
```

## 标签回流

```go
data, err := client.SyncLabel("<场景GUID>", "order-0001", radarsdk.LabelFraudConfirmed, "人工核实", "case-system")
```

## 方法命名

计划口径的驼峰方法（`client.Decide/GetScore/SyncLabel/SyncStatus/DecideBatch`）由同目录
`aliases.go` 提供（Go 导出方法规范大写；小写为内部实现）。

## 防重放头（X-Timestamp / X-Nonce）

SDK 每个请求自动携带两个防重放头，无需任何配置：

- `X-Timestamp`：发送时刻 UTC epoch 秒
- `X-Nonce`：每次尝试新生成的随机 hex（crypto/rand，重试路径同样重新生成）

服务端仅在开启防重放开关（企业版 `radar.security.anti-replay.enabled`，默认关）时校验
这两个头（新鲜度 + 同窗口唯一性）；未开启时原样忽略，附加无害——开源引擎端点不受影响。

注意事项：

- 客户端时钟与服务器偏差需 ≤ 服务端窗口（`radar.security.anti-replay.window-seconds`，
  默认 300s）——NTP 环境下无感知；
- `WithHeaders` 传入同名头会覆盖自动值（高级用法：nonce 撞车会被服务端拒，风险自负）。

## 异常处理

`ConnectionError`（网络/超时——连接失败已自动重试，读超时不重试防重复）/
`AuthError`（401/403）/ `APIError`（引擎业务失败）/ `ResponseError`（响应不可解析）。
