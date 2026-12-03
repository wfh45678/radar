# Radar v6.2 实施方案：特征分布监控（数据洞察，输入层上游预警）

> 状态：**立项方案评审稿**（2026-12-03，两处设计点已拍板：监控清单走方案 A 参数传入不落库；
> 落点命名「特征分布监控」）。待拍板后实施；企业版边界继续不进开源（无定时/无日报/无自动推送）。

## 1. 背景与定位

AI 助手前两期形成了三个观察视角中的两个：健康巡检看**规则**（结果层）、异因分析看**策略决策**
（决策层）。本期补齐第三个也是最早期的视角：**数据本身（输入层）**——字段/特征的值分布漂移
在规则命中与决策变化之前出现（如撞库攻击先表现为某 deviceId 占比从 2% 飙到 30%，之后才是
规则命中异动），是巡检/异因的上游预警信号。

四军规延续：数值聚合引擎侧现算（零 Token 的监控面 + 可选 AI 解读）、全部按钮触发、
未配置 AI 时监控面照常可用、不落任何 AI 输出存储。**无新表**（监控清单按方案 A 随请求传入）、
无新频道、无定时任务。

## 2. 现状盘点（调研实证）

**有利**：
- ES 文档结构现成：`fields.*` 按 engine_field.FIELD_TYPE 映射（STRING→keyword、
  LONG/DOUBLE→数值）、`features.*` 标量按 OUTPUT 声明映射（v5.2.2 已修复声明缺失问题）；
- 双窗对比范式 v6.1 刚建成（termsCounts/filterCounts + 窗口 rangeFilter + 基线下限 +
  零基数"无数据"标注），直接复用；
- SSE/脱敏/AiChatService 指标/降级约定全套现成。

**缺口**：
1. SearchEngineService **无数值型聚合**（stats/percentiles——均值与 P95 漂移需要），
   terms 聚合已有（termsCounts，size 固定 10）；
2. 多监控项 × 双窗如果逐项发请求会放大网络往返——需要**单 search 多 agg** 合并
   （每个监控项一个聚合名，双窗各一次请求，共 2 次）；
3. features 多列对象（ipLocationPre 等）与 DATE 类型字段不做（mapping 形态多样，v1 收敛）。

## 3. 技术决策（已拍板 + 实现口径）

| 决策点 | 结论 | 理由 |
|--------|------|------|
| 监控清单 | **方案 A：随请求传入不落库**（POST body 携带监控项数组），前端 localStorage 记忆上次勾选 | 零状态实现最薄；无新表无配置管理面；后续需要持久化再立项 |
| 落点命名 | **「特征分布监控」** | 与内容（字段+特征标量）一致 |
| v1 范围 | 事件字段（STRING/LONG/DOUBLE）+ 特征标量；多列对象特征与 DATE 字段不在列 | mapping 形态收敛，控制噪音与实现面 |
| 信号口径 | 枚举型（keyword）：① Top 值占比突变 ② 新增高频值；数值型：③ 均值漂移 ④ P95 漂移 | 四类信号全部双窗差分，引擎侧可单测 |
| 占比突变判定 | \|recent占比 − baseline占比\| ≥ shiftThreshold（默认 0.2）且 baseline 计数 ≥ minCount（默认 50） | 与巡检/异因同参数语义 |
| 新增高频值判定 | baseline 计数 = 0（基线窗口未出现）且 recent 计数 ≥ minCount | 高基数信号主形态：批量新设备号/新 IP 一出现即报 |
| 数值漂移判定 | \|recent − baseline\| / baseline ≥ shiftThreshold（avg 与 P95 各判一次，base=0 标无数据） | 相对变化率口径，绝对值无业务意义 |
| 聚合效率 | 单 search 挂多 agg（每监控项一个聚合名），双窗共 2 次请求 | 请求次数 = 2（与监控项数无关） |
| AI 解读 | 材料封闭（对比事实进 prompt），system 声明只描述事实与可能方向、不下操作结论；SSE 复用 v6.0 通道 | 与巡检/异因解读同构 |
| 落位 | `service/ai/DistributionWatchService` + SearchEngineService 扩 stats/percentiles 聚合方法 + AiApiController 扩两接口 | 延续 v6.0/v6.1 落位 |
| 接口 | `POST /ai/distribution/{scenarioId}`（零 Token 现算）+ `POST /ai/distribution/{scenarioId}/explain`（SSE 可选） | 降级约定同前两期 |

## 4. 监控项与报告结构

- **监控项**（请求 body）：`{kind: "FIELD"|"FEATURE", name}`——FIELD 按字段类型分流
  信号（STRING→枚举信号、LONG/DOUBLE→数值信号），FEATURE 一律数值信号；
- **报告**（`WatchReport`）：
  - `items[]`：`{kind, name, signal(占比突变/新增高频值/均值漂移/P95漂移), recent, baseline,
    recentRate, baselineRate, suggestion}`——无漂移的监控项不出现在 items（只在统计里体现总数）；
  - `checked`：监控项总数；`unavailable[]`：不可聚合项（无 mapping/类型不支持）及其原因；
  - 窗口参数回显。

## 5. 前端

- 报表区新增「特征分布监控」Tab：
  - **监控项选择器**：字段（按类型分组：枚举/数值）+ 特征多选，选择持久化到
    localStorage（按 scenarioId 记忆），并提示"高基数字段（如 userId）建议仅关注新增高频值信号"；
  - 参数窗：观察窗/近端窗/突变阈值/最小计数（默认 30/7/0.2/50）；
  - 「运行监控」→ 结果表（类型/名称/信号 Tag/近端/基线/建议）+ 统计行（检查 N 项、
    发现 M 项、不可聚合 K 项）；
  - 「AI 解读」按钮（未配置 AI 不渲染，SSE 流式复用 AiExplainModal）。

## 6. 阶段与工作量

| 阶段 | 内容 | 估计 |
|------|------|------|
| S1 | 后端：SearchEngineService 扩 stats/percentiles（含解析器）+ DistributionWatchService（单请求多 agg 双窗 + 四类信号判定纯函数抽取）+ 两接口 | 2 人日 |
| S2 | 前端：监控项选择器（分组多选 + localStorage）+ 结果表 + AI 解读接线 | 1.5 人日 |
| S3 | 测试：stats/percentiles 解析真 SearchResponse 构造、四类信号判定边界（占比突变/新增值/小基数防护/零基数/数值漂移率）、L3 扩步（桩分流 + 监控接口结构断言）、E2E 未配置降级扩断言 | 1 人日 |
| S4 | 文档收口（CHANGELOG/README/operations AI 章节条目/architecture 三视角/roadmap P3-4 立项与完成/plan-v6.2 状态） | 0.5 人日 |

合计约 5 人日。

## 7. 风险与对策

| 风险 | 对策 |
|------|------|
| 高基数字段 Top 占比无意义 | 前端选择器按字段类型提示；信号侧"新增高频值"对高基数有效 |
| mapping 缺失/类型不支持（features 无 OUTPUT 声明等） | 逐项容错：unavailable[] 标注原因，不阻断整体报告 |
| 聚合开销随监控项数增长 | 单 search 多 agg（请求次数恒为 2）；terms size 固定 10 |
| 零基数窗口误导 | 双窗任一基数为 0 → 该项标"无数据"不产出信号 |
| mapping 字段类型与实际数据不符 | 聚合失败按项容错进 unavailable[] |
| 老版本升级 | 无新表/无新频道/无 DDL；未配置 AI 时监控面照常可用（行为与 v6.1 一致） |

## 8. 验收标准

1. `mvn test` 全绿，新增单测：stats/percentiles 解析（真 SearchResponse 构造）、四类信号
   判定边界（占比突变达/不达阈值、新增高频值、小基数防护、零基数、数值漂移率、P95）、
   监控项解析容错（unavailable 分类）；
2. L3（Testcontainers）：AI 配置指向桩 → 监控接口返回双窗结构（字段+特征混合清单，
   含不可聚合项容错）→ explain 流出桩内容；未配置时 explain 409；
3. E2E：未配置默认态（特征分布监控 Tab 可用、AI 解读按钮不渲染）+ 运行监控出结果结构；
4. 文档收口：CHANGELOG、README 特性、operations「AI 配置」章节条目、architecture
   三视角补齐、roadmap P3 状态（追加 P3-4 并标记完成）、plan-v6.2 状态；
5. 红线：不改动引擎主链路；无新表/无新频道/无定时任务；未配置 AI 时监控面行为与 v6.1 一致。
