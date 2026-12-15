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

## 异常处理

`ConnectionError`（网络/超时——连接失败已自动重试，读超时不重试防重复）/
`AuthError`（401/403）/ `APIError`（引擎业务失败）/ `ResponseError`（响应不可解析）。
