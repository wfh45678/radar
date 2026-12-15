# 标签回流 lite（v7.4）——决策效果闭环

> 业务系统把**最终处置真值**推回 Radar，Radar 输出规则/策略的精准率、误杀率；
> 规则健康巡检随之升级出「低效规则」体检项。标签由外部系统推送（lite 口径），
> 产品内不做标注工作流（审核队列/处置动作/案件管理为企业版能力）。

## 一、API

### 1. 推送标签：`POST /services/v1/syncLabel`

引擎公开端点（建议生产环境开启 `sys.conf.service-token` 并携带 `X-Service-Token` 头，见 operations.md）。

```json
{
  "guid": "场景 GUID",
  "eventId": "事件唯一标识（场景 entryName 字段值）",
  "label": "FRAUD_CONFIRMED | FALSE_POSITIVE | INCONCLUSIVE",
  "note": "备注（可选）",
  "source": "标注来源（可选，业务系统标识）",
  "labelTime": "2026-12-14T10:00:00.000+00:00（可选，缺省取服务端写入时间）"
}
```

- 响应：`{"success":true,"data":{"id":1,"overwritten":false}}`；`overwritten=true` 表示覆盖了已有标签（latest wins）
- 查不到对应决策记录：`success=false` + 可读 msg（不落库）
- `label` 三值之外的取值会被参数校验拒绝（400）

**三种标签的判定建议**：

| 标签 | 语义 | 判定来源建议 |
|---|---|---|
| `FRAUD_CONFIRMED` | 欺诈确认 | 人工核实/受害者投诉成立/警方或风控委员会确认 |
| `FALSE_POSITIVE` | 误报误杀 | 人工复核放行且后续无风险表现 |
| `INCONCLUSIVE` | 无法确认 | 证据不足、未回访、无法定性——参与覆盖统计但不进精准率分母 |

### 2. 效果报表：`POST /services/v1/label/effect`（JWT）

请求 `{"scenarioId": 1, "windowDays": 30}`；返回三层：

- **model**（模型级，主策略决策档口径）：标注数、精准率、误杀率、标注覆盖率、拒绝/审核/通过分布
- **strategies**（策略级）：每策略 reject/review 档的精准率与误杀率
- **rules**（规则级）：每规则「命中且已标注」样本数、精准率、误杀率

### 3. 标注明细：`POST /services/v1/label/search`（JWT）

请求 `{"scenarioId":1, "label":"FALSE_POSITIVE", "page":1, "size":20}`（label/page/size 可选）。

## 二、指标口径

对规则 R（策略档同理）：

- **精准率** = (命中 R ∧ `FRAUD_CONFIRMED`) / (命中 R ∧ 已标注)
- **误杀率** = (命中 R ∧ `FALSE_POSITIVE`) / (命中 R ∧ 已标注)
- **召回率** = (命中 R ∧ `FRAUD_CONFIRMED`) / 全体 `FRAUD_CONFIRMED` 标注

**召回率的前提是放行侧也按比例抽样推送标签**（只标拦截件会系统性高估精准率）。
效果报表展示「标注覆盖率」（已标注 / 窗口内总决策），覆盖率 <10% 时页面给出
提示：覆盖不足时精准率参考价值有限，召回类结论不可靠。

**模型级口径**：主策略（快照 `strategies` 首个策略）的决策档作为该笔决策的结果。
注意：`strategies` JSON 键序为序列化顺序而非必然的执行顺序——多策略场景的
**权威口径看策略级表**（每策略独立统计精准率/误杀率，不受键序影响），模型级
数字仅作概览。实测示例（transaction-risk 模板）：评分卡 pass 但规则集 reject 的
事件，模型级计入 pass，而策略级 `transaction_exception` 的 reject 精准率正确统计。

## 三、数据与快照

- 落库表 `engine_decision_label`（MySQL），唯一键 `uk(scenario_guid, event_id)`，重复推送覆盖
- 写入时按 `fields.<entryName>` = eventId 在该场景 ES 决策日志中检索，取 `referenceDate` 最新一条，
  快照 `strategies`（含 risk 三态）/`hitsDetail`/`reqId`/`referenceDate` 进 `DECISION_SUMMARY` JSON
- **快照的意义**：效果报表基于快照计算（内存聚合，标注为人工低频数据），ES 决策日志被
  保留期任务（`sys.conf.es-retention-days`）清理后，标注数据仍完整可用
- 查不到决策（决策尚未发生/已被清理）→ 推送失败返回可读 msg；
  注意 ES 决策日志为**异步旁路写入**（默认刷新延迟约 1s + 异步队列）——决策后
  **立即**推标签可能偶发「未找到该事件的决策记录」，业务系统稍候重试即可

## 四、与 syncStatus 的关系（二者正交）

| 接口 | 语义 | 影响面 |
|---|---|---|
| `POST /services/v1/syncStatus` | 事件状态回写，status≠1 的事件**退出 AGGREGATE 统计口径** | 聚合特征计算口径 |
| `POST /services/v1/syncLabel` | 结果真值标注，**只进效果报表** | 精准率/误杀率/体检 |

本版不做自动联动（推标签不会改事件状态、改状态不会产生标签）；需要联动的场景
（确认欺诈自动退出聚合）由业务系统自行先后调用两个接口。

## 五、规则体检「低效规则」（第 4 类）

`POST /services/v1/ai/health-check/{scenarioId}` 在原三类（僵尸规则/命中骤降/新规则未命中）
基础上新增**低效规则**：命中量达标且**已标注样本 ≥ `minLabels`（缺省 5）** 且
**误杀率 ≥ `fpRatio`（缺省 0.5）**。suggestion 引导到「效果评估」页。

- 零标注数据时该类静默跳过，不影响存量三类
- 新参数均为可选：`fpRatio` / `minLabels`（请求参数缺省即上表值）
- 运营含义：命中量不低的规则持续误杀 → 调整阈值/口径/下线，是「规则健康」从
  流量语言到结果语言的升级

## 六、放行侧抽样建议

- 拦截件全量标注 + 放行件按固定比例（如 5%）抽样标注，覆盖率稳定在可解释区间
- 放行侧标签用于召回率与「漏放发现」，`FALSE_POSITIVE` 在放行侧语义为「正确放行」
  时**不要**推 `FALSE_POSITIVE`（它专指"被拦截但实为误杀"）；放行侧确认欺诈推
  `FRAUD_CONFIRMED`，无法定性推 `INCONCLUSIVE`
- 推送失败的样本（决策未落 ES/已被清理）记录到业务侧重试队列，避免标签静默丢失
