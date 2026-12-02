# Radar v6.1 实施方案：AI 风控助手二期（异因分析 + 自然语言起草规则）

> 状态：**立项方案评审稿**（2026-12-02，依据 plan-v6.0 §8 展望与 roadmap P3-2/P3-3 既定切分细化）。
> 待拍板后实施；企业版边界（邮件日报 / 流量回放 / 归因修正闭环 / 用例回归闸门）本次继续不进开源。

## 1. 背景与定位

v6.0 已落地 AI 基座（OpenAI 兼容 BYOK + SSE + 未配置降级）与两个消费方（决策解释 / 健康巡检）。
v6.1 补齐 AI 助手二期的两个模块，延续四军规（AI 不碰生产 / 数值聚合引擎侧完成 / 巡检类零 Token /
全部按钮触发，未配置零成本）：

- **T4 异因分析（应用内版）**：决策指标异常波动时，给出"哪些规则变了"的结构化对比与 AI 归因叙事。
  与企业版差异：应用内交互式（无定时任务、无邮件日报）；
- **T5 自然语言起草规则（简化版）**：一句话业务描述 → LLM 结构化草稿 → 双闸门校验 →
  **填充现有 Rule 表单**人工编辑保存。与企业版差异：不做停用态落库、不做用例回归、不做流量回放——
  表单即终审，LLM 输出不存在任何绕过人工保存的落库路径。

## 2. 现状盘点（调研实证）

**有利**：`filterCounts`（v5.2.3 单请求多命名 filter 聚合）可直接支撑命中量双窗对比；
`ConditionOperator` 20 枚举封闭（ConditionEvaluator），草稿操作符白名单可机器判定；
字段/特征/名单字典服务现成（`FieldService.listField` / `FeatureService.listFeature` /
`DataListsService.listDataLists`）；SSE/脱敏/AiChatService 埋点 v6.0 全部复用。

**缺口**：
1. SearchEngineService **无 terms 聚合方法**——通过率分布（`strategies.<name>.risk` keyword 字段）
   需新增 `termsCounts`（terms agg → 桶名 → docCount），单测沿用 FilterCountsParsing 的
   真 SearchResponse 构造模式；
2. 决策分布的字段形态为 `strategies.<name>.risk`（每策略一个字段路径），**逐策略一次 terms 聚合**
   （策略数量 = 场景内 ACTIVE 策略数，量级可控）；
3. Rule.jsx 表单为既有人工编辑形态，AI 起草是"预填充"而非新编辑器（降低实现与回归面）。

## 3. 技术决策（待确认）

| 决策点 | 结论 | 理由 |
|--------|------|------|
| 版本节奏 | **v6.1 = T4 + T5 单版本**，各自独立可发布 | 延续 v6.0 单人带宽节奏；两模块共享 v6.0 基座无耦合 |
| 通过率口径 | **逐策略**决策分布（terms 聚合 `strategies.<name>.risk`）+ 场景汇总行 | 决策按策略产出，混算无业务意义；策略数少（≤ 数个）逐个聚合成本可控 |
| 异因触发 | **应用内按钮现算**（参数化双时间窗），不做定时任务 | 开源版刻意不引入调度基建（EE 边界）；与巡检同一交互范式 |
| 命中量对比 | 复用 `filterCounts` 双窗（近端窗 vs 基线窗），Top N 按降幅排序 | v5.2.3 基建直接复用，两次聚合请求 |
| NL 起草输出 | **一次性 JSON**（非流式，temperature 0.2 + max_tokens 适中）；LLM 输出包在固定标记内解析 | 结构化输出无流式价值；容错解析（剥离 markdown fence） |
| 草稿闸门 | **双闸门**：① 条件树结构校验（PDCT/SMPL 形态 + 操作符 ∈ 20 枚举白名单 + 操作数完备）② 字典校验（ENTATTR.column ∈ 字段∪特征字典；InList/NotInList 常量 ∈ 名单字典）；**任一失败即拒绝并逐条展示原因，绝不填充表单** | 机器可判定的确定性校验；宁缺毋滥——草稿不合格就让用户改描述重试 |
| 计分参数 | 草稿同时产出 label/initScore/baseNum/rate/operator/max，全部经表单人工确认 | 计分是业务决策，AI 只起草 |
| 落位 | `service/ai/`（AnomalyAnalysisService / RuleDraftService + RuleDraftValidator）+ AiApiController 扩展 | 延续 v6.0 落位；不动引擎主链路 |

## 4. T4：异因分析（应用内版）

### 4.1 后端

- `SearchEngineService.termsCounts(String index, String field, Query filter)`：
  terms 聚合 → `Map<String, Long>`（桶名 → docCount）；实现与 parseFilterCounts 同构（包内可见解析器 + 单测）；
- `AnomalyAnalysisService.compare(scenarioId, windowDays, recentDays)` → `AnomalyReport`：
  - **决策分布对比**：逐 ACTIVE 策略两窗 termsCounts → 通过率（pass 占比）、三档分布、
    Δ通过率（百分点，负值标注）；事件量基数为 0 的策略标"无数据"；
  - **规则命中量对比**：复用 getHitSorts 口径的命名 filter 双窗 filterCounts →
    按 `Δ = baseline − recent` 降序取 Top N（默认 10），含降幅与基线下限过滤（与巡检同参数语义）；
  - 报告结构化输出（零 Token），同时提供 `buildExplainMaterial(report)`（复用 v6.0
    ExplainMaterial：system 声明材料封闭 + 归因只基于对比数据，不下操作结论）；
- 接口：`POST /services/v1/ai/anomaly/{scenarioId}`（参数 windowDays/recentDays，零 Token）+
  `POST /services/v1/ai/anomaly/{scenarioId}/explain`（SSE，可选耗 Token）。

### 4.2 前端

- 报表区新增「异因分析」Tab：参数窗（观察窗/近端窗，默认 30/7 天）→「运行分析」→
  两块结果表（逐策略决策分布对比：近端/基线/Δ通过率；Top 变化规则：规则/近端/基线/降幅）
  +「AI 归因解读」按钮（未配置 AI 不渲染，SSE 流式弹窗复用 AiExplainModal）。

## 5. T5：自然语言起草规则（简化版）

### 5.1 后端

- `RuleDraftService.draft(scenarioId, description)`：
  1. **prompt 组装**：场景字典上下文（字段 label+name / 特征名 / 名单名 / 操作符 20 枚举与语义表 /
     计分参数说明 / 输出 JSON schema 示例）+ 用户描述；
  2. **LLM 一次调用**（非流式）：要求输出 `{"label":"...","comment":"...","initScore":20,
     "baseNum":1,"operator":"ADD","rate":100,"max":0,"featureName":"features.xxx","ruleDefinition":{条件树}}`；
  3. **容错解析**：剥离 ```json fence 后 Jackson 解析，失败即整体拒绝（violation: 输出不是合法 JSON）；
  4. **双闸门 `RuleDraftValidator.validate(scenarioId, draft)`**：
     - 结构闸门：条件树递归校验（PDCT{linking∈All/Any, conditions[]} / SMPL{operator ∈
       ConditionOperator 枚举, expressions 1~2, ENTATTR.column 非空 / CONST.value 非空}）；
     - 字典闸门：ENTATTR.column ∈ 字段字典 ∪ 特征字典（大小写敏感与现引擎一致）；
       InList/NotInList 的 CONST.value ∈ 名单字典（含系统黑/白名单）；
     - 产出 `violations[]`（逐条中文原因），任一非空 → `success=false` + 原因列表，**不返回可填充草稿**；
  5. 闸门全过 → 返回 `draft`（含 violations 空列表），**不落库**；
- 接口：`POST /services/v1/ai/draft-rule/{scenarioId}` body `{description}` → `{success, draft, violations}`。

### 5.2 前端

- 规则编辑器（Rule.jsx）新增「AI 起草」按钮（未配置 AI 不渲染）→ AiDraftModal：
  描述输入框（多行）→「生成」→ 成功：展示草稿摘要（label/条件树中文渲染/计分参数）+
  「填充表单」按钮（映射进现有表单字段，用户继续编辑后走**既有保存通路**）；
  失败：逐条展示 violations + 引导改写描述重新生成；
- 提示文案：草稿仅供参考，请核对条件与计分后保存。

## 6. 阶段与工作量

| 阶段 | 内容 | 估计 |
|------|------|------|
| S1 | T4 后端（termsCounts + AnomalyAnalysisService + 接口）+ 单测（terms 解析/对比纯函数边界） | 2 人日 |
| S2 | T5 后端（RuleDraftService + RuleDraftValidator + 接口）+ 单测（闸门：合法/操作符越界/未知字段/未知名单/坏 JSON/fence 容错） | 2 人日 |
| S3 | 前端（异因分析 Tab + AiDraftModal + Rule.jsx 接线）+ 构建产物同步 | 1.5 人日 |
| S4 | L3（AI 配置下异因分析现算 + 起草闸门拒绝与通过路径；桩复用 JDK HttpServer）+ E2E 扩面 + 文档收口（CHANGELOG/README/operations/roadmap P3-2、P3-3 状态） | 1.5 人日 |

合计约 7 人日。

## 7. 风险与对策

| 风险 | 对策 |
|------|------|
| LLM 草稿质量差/滥用字段 | 字典与操作符白名单全量进 prompt + 双闸门机器拒绝 + violations 可读（引导改写）+ 表单终审 |
| LLM 输出包裹 fence/解释文本 | 固定输出标记约定 + 容错剥离；解析失败整体拒绝（不猜） |
| 归因叙事过度断言 | system 声明"只描述对比事实与可能方向，不下操作结论"；数值全部来自报告，LLM 不算数 |
| 事件量基数为 0 的窗口误导 | 决策分布/命中量均标注"无数据"，不产出 Δ |
| 策略数量增长放大聚合请求 | 逐策略 terms 聚合上限 = ACTIVE 策略数（个位数量级）；命中量对比已合并为单请求双调 |
| 老版本升级 | 无新表、无新频道（复用 v6.0 基座）；未配置 AI 行为与 v6.0 一致 |

## 8. 验收标准

1. `mvn test` 全绿，新增单测：termsCounts 解析、AnomalyReport 对比纯函数边界（零基数/Δ排序/
   下限过滤）、RuleDraftValidator（合法/操作符越界/未知字段/未知名单/坏 JSON/fence 容错/
   条件树结构非法）；
2. L3（Testcontainers）：AI 配置指向 SSE/JSON 桩 → 起草合法描述返回可填充草稿、越界操作符返回
   violations 且无 draft → 异因分析接口返回双窗对比结构；未配置时两接口 409；
3. E2E：AI 未配置态（异因 Tab 无 AI 按钮、规则页无 AI 起草按钮）+ 配置后 NL 起草填充表单路径；
4. 文档收口：CHANGELOG、README 特性更新、operations「AI 配置」章节补异因/起草条目、
   roadmap P3-2/P3-3 状态与里程碑；
5. 红线：不改动引擎主链路；LLM 输出无绕过人工保存的落库路径。
