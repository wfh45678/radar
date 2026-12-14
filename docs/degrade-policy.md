# 决策降级与依赖超时（v7.4）

> 决策链路的中间件故障不再"整条挂"：场景级可配 FAIL_CLOSED / FAIL_OPEN，
> 缺省 FAIL_CLOSED 与历史行为完全一致（升级零感知）。

## 一、两种策略

| 策略 | 行为 | 适用场景 |
|---|---|---|
| **FAIL_CLOSED**（缺省） | 依赖故障 → 决策失败（HTTP 400 + 可读 msg） | 反欺诈/信贷风控等"漏放即损失"场景（建议缺省） |
| **FAIL_OPEN** | 依赖故障 → **放行兜底**：HTTP 200 + 顶层 `degraded=true` + `errCode="DEGRADE_FAIL_OPEN"` + 空 strategies/features | 用户体验优先场景（如营销活动准入）；**放行兜底 = 漏放风险，开启前必须理解** |

配置入口：场景新建/编辑表单「决策降级策略」radio；随场景缓存广播自动生效（改完保存即生效，无需重启）。

## 二、降级覆盖范围与标记

- **触发点**：事件落库（Mongo）、entry 特征/策略执行整体异常等请求级失败。
- **FAIL_OPEN 响应**：200，`degraded=true`、`errCode`、`msg` 说明原因；`strategies`/`features` 为空。
- **ES 标记**：降级决策照常异步写 ES，文档顶层带 `degraded=true` / `errCode`——
  降级率统计：`term fields: degraded=true` 笔数 / 总决策笔数。
- **结果缓存（Redis）**：写失败永远不失败请求（降为告警日志）——缓存是 `getScore`
  的优化路径；该笔 `reqId` 的 `getScore` 不可用属预期。
- **单特征粒度的失败隔离**（插件异常不炸整笔决策）是既有能力，与本降级互补：本降级
  管"整条链路挂了"的场景级兜底。

## 三、依赖超时

| 依赖 | 配置 | 缺省 |
|---|---|---|
| Redis | 框架超时 | 2000ms |
| Mongo（v7.4 显式化） | uri 参数 `connectTimeoutMS=3000&socketTimeoutMS=5000&serverSelectionTimeoutMS=5000` | 见 application-{local,dev}.yml |
| ES | 连接 5s / 请求 30s（异步旁路，不阻塞决策） | — |

## 四、监控建议

- 按 `degraded=true` 统计降级率，突增即中间件健康告警
- FAIL_OPEN 场景的降级笔数应接近日志中的依赖故障次数，显著偏多为配置误开
- 引擎指标：`engine_events_total{success}` 可对照观察 FAIL_CLOSED 场景的失败率
