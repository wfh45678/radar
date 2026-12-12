# Radar v7.1 实施方案：插件敏感参数加密（P2-10）+ 策略回测沙箱

> 状态：**评审稿**（待用户拍板后实施）
> 版本目标 v7.1.0；v7.0 起「月度 minor + 季度 major」节奏，v7.1 目标 2027-01 中旬。
> 关联 roadmap：P2-10（插件敏感参数加密，2026-12-09 立项）、v7.1 在册项「策略回测沙箱」。

## 1. 背景与定位

两项内容同一版本：

1. **插件敏感参数加密（P2-10）**：商业插件通道（v6.3 开启：连接器开源 + 供应商 API 按量收费）落地后，
   第三方 API Key 等敏感 args 目前随 `engine_feature.DEFINITION` **明文落库、明文回显管理端**——
   这是供应商入驻的信任基建，也是 roadmap 承诺「随下个功能版本实施」的欠账。
2. **策略回测沙箱**：风控策略上线前/调整后的效果评估目前只能「改了上线等真实流量」，缺少
   「用历史事件离线重放，看策略版本在存量流量上的命中/误杀表现」的能力。v7.0 收官时在册。

两项共同基调：不碰引擎决策主流程的行为语义（P1 只在存取边界加解密；P2 重放走旁路），
均无破坏性变更。

## 2. 现状盘点（调研实证）

### 2.1 插件敏感参数（P2-10）

**关键纠偏**（与 roadmap 立项原文的两处出入）：

- 插件 args 的宿主**不是插件表**：`engine_plugin_registry`（PluginRegistryPO）只有
  key/source/jar/version/provider/enabled，无 args 列。args 实际存放在
  **`engine_feature.DEFINITION` JSON 的 `args` 键**（`{"plugin":..., "args":{...}, "sourceFields":[...]}`，
  FeaturePO.java:64-70，mediumtext 明文）。
- `radar_channel_aiconfig` 是 **Redis pub/sub 频道名**（CacheServiceImpl.java:35），不是表；
  「复用该模式」实际指 `engine_ai_config` 的 AiCryptoUtil 加密体系。

**现状事实**：

| 事项 | 现状 |
|---|---|
| args 明文暴露面 | 落库明文；`GET /feature/{id}` 与分页 query 原样回显（FeatureServiceImpl.get/query，无任何脱敏） |
| 运行时取参 | PluginManager.executeV4（L156-176）读 `definition.path("args")` → parseArgs 按 paramSchema 类型化 → FeatureRequest.getArgs() |
| AES-GCM 范本 | AiCryptoUtil（AES-256-GCM，base64(iv+ct)，**无前缀标记**；密钥 `radar.ai.secret` @Value，环境变量 RADAR_AI_SECRET 松绑定，SHA-256 归一 32 字节） |
| 掩码范式 | AiConfigServiceImpl.maskKey：前3+****+后4（≤8 位 sk-****）；VO 双字段约定 apiKey 掩码只读返回 / plainApiKey 只写不回传；前端 Input.Password + placeholder 显示已存掩码 + 保存后清空明文输入 |
| paramSchema 敏感标记 | **不存在**：ParamType 仅 STRING/INTEGER/DOUBLE/BOOLEAN 四枚举；ParamDescriptor 无 sensitive 位；前端无 password 分支 |
| 商业插件实感 | samples/radar-plugin-commercial-demo MobileLocationProPlugin：paramSchema 声明 apiKey（STRING），args.get("apiKey") 拼进 URL——正是明文落库的目标场景 |
| SDK 版本 | radar-plugin-api 4.0.0（加字段属向后兼容 → 4.1.0） |
| 顺手 bug | FeatureModal.renderPluginParams（L258）：无 options 的 STRING 参数渲染成 InputNumber（schema 驱动表单自 v4.1 起就没法正常填字符串参数） |

### 2.2 回测相关引擎现状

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

## 3. 技术决策（评审稿，待拍板）

### 3.1 P2-10 决策

| # | 决策点 | 建议 | 理由 |
|---|--------|------|------|
| D1 | 敏感标记位置 | **ParamDescriptor 加 `sensitive` 布尔位**（SDK 4.0.0→4.1.0，缺省 false 向后兼容；ParamType 枚举不动） | 敏感性是参数级属性，插件作者在声明参数时顺带声明；老插件零感知 |
| D2 | 密文宿主与格式 | **参数级原地替换**：`definition.args.<name>` 值 → `enc:v1:<base64(iv+ct)>`；**前缀判别**：无前缀=明文（存量兼容），有前缀=密文 | 不拆新表（definition 仍是唯一执行契约）；前缀使读路径可无状态判别明/密文，存量平滑；比 AiCryptoUtil 现行无前缀格式多一层自描述 |
| D3 | 密钥 | 新配置 `radar.plugin.secret` / 环境变量 **RADAR_PLUGIN_SECRET**（缺省回退默认值并 WARN），与 RADAR_AI_SECRET **独立**；AiCryptoUtil 泛化为通用 AesGcmSupport（构造传密钥），AI 路径行为不变 | 换 AI 钥匙不该让插件参数全灭；两把钥匙职责不同（AI 是平台侧 BYOK，插件是供应商凭证托管） |
| D4 | 回显口径 | 管理端**一律掩码**（前3+****+后4，复用 AI 范式）；保存时空值或掩码原样值 = **保留库中密文** | 与 AiSetting 交互完全同构，用户已习惯；列表 query 同样掩码（列表也吐 definition） |
| D5 | 策略包导出 | 导出时敏感参数值脱敏为 `"__SENSITIVE__"` 占位；导入校验报告提示「N 个敏感参数需重填」 | 导出密文跨环境无意义（钥匙不同），导出明文即泄露——占位+重填是唯一安全形态 |
| D6 | 存量迁移 | **v1 不做自动迁移**（存量插件无 sensitive 声明，无判别依据）；文档写明「插件升级声明 sensitive 后，重新保存特征即入密」 | 自动扫描按参数名猜（如名叫 apiKey 就加密）误伤面不可控 |
| D7 | 解密时机 | PluginManager.executeV4 在 parseArgs 前按前缀解密，密文不进日志；解密失败按缺参处理（WARN 日志，不抛错阻断引擎） | 解密点唯一贴近消费点；单特征故障不应拖垮整次决策 |

### 3.2 回测沙箱决策

| # | 决策点 | 建议 | 理由 |
|---|--------|------|------|
| D8 | 回测层级 | **v1 = 策略层回测**：复用 ES 物化 `features`，只重放策略执行（五类执行器：规则/评分卡/决策树/决策表/名单匹配）；特征定义变更不在回测范围 | 跨场景聚合不可复用 + 插件外呼两个硬约束一次绕开；零写入零外呼全确定性；特征层重算待真实需求再立项 |
| D9 | 被测配置来源 | **副本场景即沙箱**：`copyScenario` 造副本 → 在副本上改规则/策略/阈值 → 回测时「事件源=生产场景、配置源=副本」 | 复用现成 copy 机制零新状态机；副本 INIT 不 build 不生效，天然隔离生产 |
| D10 | 事件源与规模 | ES 生产索引 `range(fields.<refDate>)` + **search_after 分页**读 `fields`+`features`；单次默认上限 10k、硬上限 50k（可配） | 原始报文与物化特征同文档一次取齐；现有 offset/limit 深分页不可用；上限保护防误选全量 |
| D11 | 执行形态 | **同步纯 CPU 计算**（配置一次性装载，逐事件重放内存累计），无异步任务/轮询框架 | 50k 事件 × 纯内存求值秒级；月度 minor 节奏不引入 job 基建 |
| D12 | 对照口径 | **对照同源**：生产决策直接读同一 ES 文档的 `strategies`，按策略名对齐；逐策略 pass/review/reject 分布对比 + 逐规则命中量对比 + Δ | 对照零额外查询零重算；副本中改名/新增策略标「无对照」，删除策略标「未回放」 |
| D13 | 名单口径 | 按当前名单内容回放（无历史名单快照），报告页显式标注 | 名单历史形态不可回溯是既有限制，标注而非掩盖 |
| D14 | 结果存储 | v1 报告即抛不落库（前端展示 + 手动导出） | 与 v6.2「监控清单不落库」同哲学：最薄实现，持久化待需求 |

**回测四军规**（延续 AI 军规风格）：零写入（不碰 Mongo/Redis/ES/MySQL）、零外呼（不执行任何
插件）、对照同源（生产决策不重算）、结果即抛。

## 4. P1：插件敏感参数加密

### 4.1 SDK（radar-plugin-api 4.1.0）

- `ParamDescriptor` 新增 `boolean sensitive`（缺省 false）；PLUGIN_REGISTRY 投稿模板与
  plugin-dev-guide.md 同步补示例（商业连接器 apiKey 声明范式）。

### 4.2 后端

- **AesGcmSupport 泛化**：AiCryptoUtil 抽公共基件（密钥可注入），AI 现有行为/密文格式零变化；
  新增插件侧实例（RADAR_PLUGIN_SECRET）。密文格式带 `enc:v1:` 前缀（仅插件路径）。
- **PluginArgsCryptoService**（新建，落 `service/impl/engine/plugin/`）：
  - `encryptOnSave(definition, pluginKey)`：查 PluginManager 的 paramSchema，sensitive 键 →
    明文加密 / 掩码或已带前缀 → 保留；
  - `maskOnRead(definition, pluginKey)`：sensitive 键 → 掩码串（无 schema/无 sensitive 原样返回）；
  - `decryptArgs(rawArgs, pluginKey)`：按前缀解密（executeV4 调用）。
- **FeatureServiceImpl**：save() 落库前 encryptOnSave；get()/query() 返回前 maskOnRead。
- **PluginManager.executeV4**：args 节点交给 decryptArgs 再 parseArgs（引擎路径唯一解密点）。
- **ScenarioPackageService**：导出脱敏（D5）；导入校验报告加提示项。

### 4.3 前端（FeatureModal）

- renderPluginParams：`d.sensitive` → antd `Input.Password`；**STRING 无 options → Input（修
  InputNumber 存量 bug）**；INTEGER/DOUBLE 保持 InputNumber。
- 回显：掩码值直接进表单；保存：值为空或含 `*` 掩码形态 → 不改库中密文（后端 D4 语义兜底）。
- i18n：新增 key 双语（占位文案「已保存（{mask}），留空保留」）。

### 4.4 测试与验收

- L1：前缀判别/加解密往返/掩码/空值保留语义/解密失败降级；executeV4 密文→明文→插件收到
  类型化参数（PluginManager 侧）；策略包导出占位与导入提示。
- 测试服务器：商业 demo 插件声明 sensitive apiKey → 保存特征 → 库里 DEFINITION 为密文 →
  管理端回显掩码 → 引擎执行拿到明文 → 导出策略包含 `__SENSITIVE__` 占位。

## 5. P2：策略回测沙箱

### 5.1 回测模型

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

### 5.2 后端落位

- `service/impl/engine/backtest/BacktestServiceImpl`：校验 → 装载 → 分页取事件 → 重放 → 汇总；
- 策略执行器复用：直接调用 `service/impl/engine/strategy/` 五执行器；执行器依赖的规则/名单
  经副本场景 id 走现成缓存 Service（BaseLocalCacheService 通路）；
- `SearchEngineService` 新增 `searchAfter` 分页查询（现有 offset/limit 深分页不可用）；
- `controller/admin/BacktestApiController`：`POST /services/v1/backtest` 同步返回报告；
- 报告 VO `BacktestReport`：`{window, sampled(实际回放条数/截断标记), strategies[]{name,
  comparable, prod{pass,review,reject}, sand{...}, delta, rules[]{name, prodHits, sandHits,
  delta}}, notes[]}`——notes 承载名单当前口径/无对照策略/字段差异/截断提示。

### 5.3 前端

- 报表新 Tab「策略回测」（范式照 health：组件 + `index.jsx` 路由 + `Report.jsx` Menu +
  `report.zh|en.json` 的 `layout.menu.backtest`）；
- 表单：事件源场景（下拉）/ 配置源场景（下拉，提示选副本）/ 时间窗范围 / 上限；
- 结果：逐策略卡片（生产 vs 回测分布 + Δ 着色）+ 逐规则命中对比表 + notes 警示条 +
  报告导出（复用事件导出的 Excel 通路或前端直出，实施时取简）。

### 5.4 测试与验收

- L1：执行器重放确定性（固定 features → 固定决策）；同名策略对照对齐与「无对照」标注；
  名单口径标注；上限截断；字段类型不匹配降级进 notes；
- 测试服务器：生产场景攒真实流量 → copy 副本改阈值 → 回测报告与手工 ES 聚合对账
  （抽 3 个策略核 pass/review/reject 计数）。

## 6. 阶段与工作量

| 阶段 | 内容 | 估计 |
|------|------|------|
| P1 | 插件敏感参数加密（SDK 4.1.0 + 后端 + 前端 + 测试） | 2~3 人日 |
| P2 | 策略回测沙箱（search_after + BacktestService + Tab + 测试） | 4~5 人日 |
| 收口 | CHANGELOG/README/roadmap/plugin-dev-guide/vendor-guide + 测试服务器部署验证 | 1 人日 |

合计约 7~9 人日，月度 minor 节奏内可容纳；两项无耦合可并行。

## 7. 风险与对策

| 风险 | 对策 |
|------|------|
| 换 RADAR_PLUGIN_SECRET 后历史密文不可解（同 AI 钥匙语义） | operations.md 写明；解密失败降级缺参 + WARN，不阻断决策 |
| definition 加密后旧版本读取（降级场景） | 前缀自描述，旧版当明文透传给插件（插件侧收到密文串按缺参/报错处理，可接受） |
| schema 驱动表单回归风险（v4.1 起 STRING 参数实际不可用，改动波及面未知） | renderPluginParams 改动后 E2E 特征编辑路径冒烟；本就坏的 InputNumber 行为修复属纠偏 |
| 回测报告被误读为「特征变更效果」 | 报告页与 docs 显式标注回测范围=策略层（features 为历史物化值，特征定义变更不在列） |
| 大窗口重放耗时/内存 | 上限保护 + search_after 流式逐事件累计，不整窗加载 |
| 副本与事件源字段 schema 漂移 | 校验阶段比对字段字典，差异进 notes 警示（策略层重放对未知字段按缺失处理） |

## 8. 验收标准

1. `mvn test` 全绿（含新增用例）；前端 `npm run build` 零报错。
2. P2-10：敏感 args 库中密文、管理端掩码、引擎明文、策略包占位四态齐备（见 4.4）。
3. 回测：副本改阈值后回测报告 Δ 与预期方向一致；无对照策略/名单口径/截断/字段差异四类
   标注齐备；对账抽样 3 策略通过（见 5.4）。
4. 测试服务器部署冒烟通过（两项功能各走一遍主路径）。
