# Radar v7.1 实施方案：策略回测沙箱

> 状态：**已实施完成**（2026-12-13，待随 v7.1.0 发布）。本文档为方案存档。
> 版本目标 v7.1.0；v7.0 起「月度 minor + 季度 major」节奏。
> 关联 roadmap：v7.1 在册项「策略回测沙箱」。
> 2026-12-13 范围调整：P2-10 插件敏感参数加密**移出本期**（用户拍板：方案未定，想好后再排）；
> 其评审内容存于本文件前一版（commit 0d1c5be），重启时可直接取用。
> 2026-12-13 拍板：D1~D7 全部通过开工；实施后两处口径细化见 §3 注。

## 1. 背景与定位

策略上线前/调整后的效果评估目前只能「改了上线等真实流量」，缺少「用历史事件离线重放，
看策略版本在存量流量上的命中/误杀表现」的能力——改阈值是放宽还是收紧、新规则会误杀多少
存量好客户，今天都没有出手前的验证手段。v7.0 收官时在册 v7.1 立项本项。

基调：不碰引擎决策主流程的行为语义，回测走**只读旁路**；无新表、无破坏性变更、无定时任务。

## 2. 现状盘点（调研实证）

**有利（原料与对照同在 ES）**：

- ES 一场景一索引（index=guid 小写，`_id=reqId`），事件文档三段式：`fields`=**原始事件 JSON
  未加工**、`features`=物化特征值（多列嵌套）、`strategies`+`hitsDetail`=决策产物——重放原料与
  生产决策对照在**同一文档**；
- 时间锚点 `fields.<referenceDate>`（毫秒 long）+ range 查询范式现成（报表全家桶同款）；
- 名单在决策过程**只读**（预加载内存 map），无名单写回、无业务计数器——重放无状态污染面。

**关键约束（决定 v1 范围）**：

- 决策六阶段副作用：事件先落 Mongo（stage3）→ AGGREGATE 从 **Mongo `entity_<scenarioId>`**
  聚合（窗口以当前事件 refDate 回溯、**含自身**——先落库再聚合）；Redis 决策缓存；ES 异步写。
  **跨场景聚合不可复用**：副本场景的 `entity_<新id>` 为空，聚合特征恒零——「复制场景+复制事件
  流水做全管线沙箱」成本高且受 Mongo TTL 约束；
- ENRICH/MODEL 插件可**外呼 HTTP**（HTTP_UTIL / 评分插件）——全管线重放会重复外呼，费用与
  结果不确定性双输；
- Mongo 事件流水有 TTL（eventExpireDays），ES 无 TTL 但场景 build 先删后建；
- 全仓**无任何 backtest/replay 实现代码**（仅 roadmap 一处提及）；策略/规则 history 快照表
  纯审计，无按版本装配通路。

**现成基建**：

- `copyScenario`/策略包导入 → 副本场景 status=INIT，不 build 不 enable 即不生效——
  「副本即沙箱」零新状态机；
- 五类策略执行器（RuleSet/ScoreCard/DecisionTree/DecisionTable/ListMatch）为独立类，
  策略配置 + 特征上下文驱动，可复用；
- 报表 Tab 新增范式成熟（health/anomaly/watch 三期同款：组件 + 路由 + Menu + locales + controller）。

## 3. 技术决策（2026-12-13 用户拍板通过）

| # | 决策点 | 结论 | 理由 |
|---|--------|------|------|
| D1 | 回测层级 | **v1 = 策略层回测**：复用 ES 物化 `features`，只重放策略执行（五类执行器：规则/评分卡/决策树/决策表/名单匹配）；特征定义变更不在回测范围 | 跨场景聚合不可复用 + 插件外呼两个硬约束一次绕开；零写入零外呼全确定性；特征层重算待真实需求再立项 |
| D2 | 被测配置来源 | **副本场景即沙箱**：`copyScenario` 造副本 → 在副本上改规则/策略/阈值 → 回测时「事件源=生产场景、配置源=副本」 | 复用现成 copy 机制零新状态机；副本 INIT 不 build 不生效，天然隔离生产 |
| D3 | 事件源与规模 | ES 生产索引 `range(fields.<refDate>)` + **search_after 分页**读 `fields`+`features`；单次默认上限 10k、硬上限 50k（可配） | 原始报文与物化特征同文档一次取齐；现有 offset/limit 深分页不可用；上限保护防误选全量 |
| D4 | 执行形态 | **同步纯 CPU 计算**（配置一次性装载，逐事件重放内存累计），无异步任务/轮询框架 | 50k 事件 × 纯内存求值秒级；月度 minor 节奏不引入 job 基建 |
| D5 | 对照口径 | **对照同源**：生产决策直接读同一 ES 文档的 `strategies`，按策略名对齐；逐策略 pass/review/reject 分布对比 + 逐规则命中量对比 + Δ | 对照零额外查询零重算；副本中改名/新增策略标「无对照」，删除策略标「未回放」 |
| D6 | 名单口径 | 按当前名单内容回放（无历史名单快照），报告页显式标注 | 名单历史形态不可回溯是既有限制，标注而非掩盖 |
| D7 | 结果存储 | v1 报告即抛不落库（前端展示 + 手动导出） | 与 v6.2「监控清单不落库」同哲学：最薄实现，持久化待需求 |

**回测四军规**（延续 AI 军规风格）：零写入（不碰 Mongo/Redis/ES/MySQL）、零外呼（不执行任何
插件）、对照同源（生产决策不重算）、结果即抛。

实施口径细化（相对评审稿两处收敛，均不改语义）：

1. **逐规则对比 join 键 = 策略名 + 规则 label**（评审稿未明确）——副本规则 id 经 copyScenario
   整图重映射，id 不可跨侧对齐；label 由命中明细 desc 透出（规则集执行器写入），对侧缺失以
   null 单侧展示。决策树/评分卡等非规则集命中键（node_*/feature_*）不入规则对比表（与规则
   体检 Tab 同口径）。
2. **不修改引擎编排层**——回测服务自持逐策略循环（装载一次、逐事件分发执行器，异常隔离同
   引擎语义），复用 `StrategyExecutorRegistry` 与五执行器原样；执行器内部 `EngineMetrics`
   计数器会随回测累加（运维指标非业务数据，已知且接受，不为回测改引擎）。

## 4. 实施内容

### 4.1 回测模型

```
回测请求 {sourceScenarioId(事件源=生产), targetScenarioId(配置源=副本), begin, end}
   │
   ├─ 1. 校验：副本须 INIT/未启用；字段字典差异比对（改名/删字段 → notes 警示）
   ├─ 2. 配置装载（一次性）：副本的字段/规则/策略/名单（现成 Service 缓存通路）
   ├─ 3. 事件流：ES sourceScenario 索引 range(fields.<refDate>) + search_after 分页
   │        每文档取 {fields, features, strategies(生产决策对照)}，至上限截断
   ├─ 4. 逐事件重放：五类策略执行器 × 副本配置，入参 = 该事件 features+fields → 内存累计
   └─ 5. 汇总报告：逐策略 sandbox vs production 分布 + 逐规则命中对比 + Δ
```

### 4.2 后端落位

- `service/impl/engine/backtest/BacktestServiceImpl`：校验 → 装载 → 分页取事件 → 重放 → 汇总；
- 策略执行器复用：直接调用 `service/impl/engine/strategy/` 五执行器；执行器依赖的规则/名单
  经副本场景 id 走现成缓存 Service（BaseLocalCacheService 通路）；
- `SearchEngineService` 新增 `searchAfter` 分页查询（现有 offset/limit 深分页不可用）；
- `controller/admin/BacktestApiController`：`POST /services/v1/backtest` 同步返回报告；
- 报告 VO `BacktestReport`：`{window, sampled(实际回放条数/截断标记), strategies[]{name,
  comparable, prod{pass,review,reject}, sand{...}, delta, rules[]{name, prodHits, sandHits,
  delta}}, notes[]}`——notes 承载名单当前口径/无对照策略/字段差异/截断提示。

### 4.3 前端

- 报表新 Tab「策略回测」（范式照 health：组件 + `index.jsx` 路由 + `Report.jsx` Menu +
  `report.zh|en.json` 的 `layout.menu.backtest`）；
- 表单：事件源场景（下拉）/ 配置源场景（下拉，提示选副本）/ 时间窗范围 / 上限；
- 结果：逐策略卡片（生产 vs 回测分布 + Δ 着色）+ 逐规则命中对比表 + notes 警示条 +
  报告导出（复用事件导出的 Excel 通路或前端直出，实施时取简）。

### 4.4 测试与验收

- L1：执行器重放确定性（固定 features → 固定决策）；同名策略对照对齐与「无对照」标注；
  名单口径标注；上限截断；字段类型不匹配降级进 notes；
- 测试服务器：生产场景攒真实流量 → copy 副本改阈值 → 回测报告与手工 ES 聚合对账
  （抽 3 个策略核 pass/review/reject 计数）。

## 5. 阶段与工作量

| 阶段 | 内容 | 估计 |
|------|------|------|
| 实现 | search_after 分页 + BacktestService(Impl) + controller + 报表 Tab + L1 测试 | 4~5 人日 |
| 收口 | CHANGELOG/README/roadmap/文档 + 测试服务器部署验证 | 1 人日 |

合计约 5~6 人日，月度 minor 节奏内从容。

## 6. 风险与对策

| 风险 | 对策 |
|------|------|
| 回测报告被误读为「特征变更效果」 | 报告页与 docs 显式标注回测范围=策略层（features 为历史物化值，特征定义变更不在列） |
| 大窗口重放耗时/内存 | 上限保护 + search_after 流式逐事件累计，不整窗加载 |
| 副本与事件源字段 schema 漂移 | 校验阶段比对字段字典，差异进 notes 警示（策略层重放对未知字段按缺失处理） |
| 五类执行器耦合主流程上下文（预估外依赖） | **已验证不耦合**（策略配置 + 求值上下文驱动，规则/名单经缓存装载）；执行器内部 metrics 计数器随回测累加为已知接受项（不为回测改引擎） |

## 7. 验收标准

1. `mvn test` 全绿（含新增用例）；前端 `npm run build` 零报错。
2. 回测：副本改阈值后回测报告 Δ 与预期方向一致；无对照策略/名单口径/截断/字段差异四类
   标注齐备；对账抽样 3 策略通过（见 4.4）。
3. 测试服务器部署冒烟通过（回测主路径走一遍）。
