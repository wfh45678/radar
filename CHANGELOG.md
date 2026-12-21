# Changelog

本项目所有重要变更记录于此，格式基于 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循 [semver](https://semver.org/lang/zh-CN/)。

## [8.0.1] - 2026-12-21

> **防重放版**：三 SDK（Java/Go/Python）自动携带防重放头——服务端开启防重放开关后
> SDK 调用方零改造可用。引擎服务端零改动，功能与 API 零变更。

### Added（功能）

- **三 SDK 防重放头自动携带（X-Timestamp / X-Nonce）**：radar-java-sdk 1.1.0 /
  radar-python-sdk 0.2.0 / radar-go-sdk——每个请求自动携带防重放头 `X-Timestamp`
  （发送时刻 UTC epoch 秒）与 `X-Nonce`（每次尝试新生成，重试路径同样重新生成）；
  服务端仅在开启防重放开关（企业版 `radar.security.anti-replay.enabled`，默认关）时
  校验，未开启时原样忽略附加无害——服务端开启开关后 SDK 调用方零改造可用；
  用户 `headers`/`WithHeaders` 传入同名键覆盖自动值（高级用法，nonce 撞车会被服务端拒）；
  三 SDK README 新增「防重放头」节；纯客户端改动，引擎服务端零改动。

## [8.0.0] - 2026-12-15

> **视觉升级版**：管理端全面品牌视觉焕新——5 主题系统（跨标签同步/跟随系统明暗）、
> 登录页重设计、场景列表与新建场景对话框重设计。UI 大改版，功能与 API 零变更。

### Added（功能）

- **主题系统**：极光蓝/松石绿/鸢尾紫/深空黑/跟随系统（明暗）5 主题，顶栏一键切换——
  data-theme 属性驱动、跨标签同步、响应系统明暗切换、切换保留表单值；Brand/RadarArt
  品牌视觉组件
- **登录页重设计**：欢迎语/副标题/验证码刷新与重试提示、RadarArt 雷达视觉主视觉
- **场景列表增强**：状态筛选（全部/已启用/已停用/待构建）与名称搜索、空态文案
- **新建场景对话框重设计**：「创建场景」/「从模板创建」入口、决策降级策略 radio 提示
  直白化（「依赖服务异常时，拒绝本次请求」）
- **e2e**：appearance.spec.ts 主题切换测试（直连 Vite 无需账号，覆盖主题保留表单值/
  跨标签同步/系统明暗响应）

### Fixed（缺陷）

- 新建场景弹窗 footer 改数组形式——antd footer 函数签名的 {CancelBtn,OkBtn} 解构
  在运行时得 undefined（React #130），改全版本稳定的数组+手写按钮

## [7.4.0] - 2026-12-15

> **What's new**: The first open-source risk engine to turn "are these rules
> actually right?" into a product — push disposition labels via `syncLabel`,
> get precision / false-positive-rate per strategy and rule, and let rule
> health-check surface inefficient rules. Plus scene-level decision fail-open /
> fail-closed, security hardening (service token / no weak default key / ES
> retention), Java & Go decision SDKs, and relation-feature recipes.

### Added（功能）

### Added（功能）

- **方向三 安全卫生三件套**（全部默认关闭/等价现状，升级零感知）：引擎公开端点可选服务令牌
  （`sys.conf.service-token` 非空时校验 X-Service-Token，结构化 401，覆盖 upload/uploadInfo/
  getScore/syncStatus/syncLabel）；AI 弱默认密钥收口（**breaking**：未配置 RADAR_AI_SECRET 启动
  即失败，迁移开关 RADAR_AI_ALLOW_DEFAULT_KEY=true 过渡）；ES 决策日志保留期任务
  （`sys.conf.es-retention-days` 缺省 0 关闭，按场景索引分批 deleteByQuery 幂等）
- **方向一 标签回流 lite（旗舰）**：`POST /services/v1/syncLabel`（FRAUD_CONFIRMED/
  FALSE_POSITIVE/INCONCLUSIVE，latest wins 覆盖）+ 决策快照落库（ES strategies/hitsDetail
  进 engine_decision_label.DECISION_SUMMARY，决策日志清理后报表仍可算）+ 效果报表三层
  （模型/策略/规则精准率与误杀率 + 标注覆盖率）+ 报表新「效果评估」Tab + 规则体检第 4 类
  「低效规则」（误杀率 ≥ fpRatio 缺省 0.5 且已标注 ≥ minLabels 缺省 5，零标注静默跳过）；
  docs/label-feedback.md（口径/与 syncStatus 正交/放行侧抽样建议）
- **方向二 决策降级**：场景级 DEGRADE_POLICY（FAIL_CLOSED 缺省/FAIL_OPEN）——FAIL_OPEN
  时中间件故障返回 200 + 顶层 degraded=true/errCode + 空 strategies/features，降级决策照常
  异步落 ES（degraded 标记供降级率统计）；结果缓存写（Redis）挪进受控范围失败不失败请求；
  Mongo 超时显式化（connect 3s/socket 5s/serverSelection 5s）；场景表单降级策略 radio
  （FAIL_OPEN 漏放风险明示）；docs/degrade-policy.md
- **方向四 Java/Go 决策 SDK + 5 分钟 demo**：radar-java-sdk（cn.riskengine:radar-sdk-java，
  独立工程零第三方依赖——java.net.http + 内置 MiniJson 有限子集解析器；decide/getScore/
  syncLabel/syncStatus + decideBatch + 异常四分类 + 连接失败安全重试；L1 8/8；Central
  发布四件套随 pom，release.yml 增发布段 repo1 幂等）；radar-go-sdk（gitee.com/freshday/
  radar-sdk-go，标准库 only，能力同上，httptest 桩单测）；ci.yml 新增 sdk-java/sdk-go 两 job；
  scripts/demo/demo.sh+demo.bat：compose 起服务→模板导入→发样本→打印决策→推标签→
  效果报表出数（验证码经环境变量免检，无 jq 依赖）
- **方向五 关联特征配方**：docs/features/relation-recipes.md——4 个统计聚合配方
  （同设备关联账号/同卡关联 IP/同 IP 关联设备/同收货手机关联账号），表单字段级步骤 +
  阈值参考 + 性能提示，零引擎代码

### Fixed（缺陷）

- Flyway 引入（v7.4 前置）：MySQL schema 增量版本化（db/migration/，baseline 7.3.1）；
  flyway-mysql 需 performance_schema 读权限（Testcontainers initdb 授权 + operations.md
  受限账号授权说明）；修正 operations.md 指向 v5.0 已删除 upgrade 脚本的过时升级指引

## [7.3.1] - 2026-12-14

### Changed（变更）

- **种子场景移除（行为变化，全新安装空场景）**：radar-init.sql 移除 2016 年起的 system 种子场景
  （9 条 INSERT），保留 admin 账号种子——开箱场景统一走模板库一键创建（内置 3 官方模板 + 在线源 9 场景），
  维护两份场景数据（种子 SQL + 模板 JSON）的重复负担消除；存量库不受影响（种子已在库）。
  配套清理：新建场景对话框移除「从模板复制」选项（引导模板库）、`GET /scenario/list/template` 端点
  与 `listTemplateScenario` 服务方法删除、AddScenario 模板相关 i18n 键清零；
  **用户复制已有场景功能（`POST /scenario/copy`）不受影响**；e2e smoke step4 与策略包 L3
  改为模板导入链路（InfraSmoke 断言改新装语义：admin 在 / 场景空表）

## [7.3.1] - 2026-12-14

界面文案与配置体验优化（无功能变更、无破坏）。

### Fixed（界面/文档）

- **统计聚合特征表单四概念文案对齐引擎语义**：「过滤条件」→「计算条件」（对当前事件求值，不命中返回 -1 不执行聚合；原 label 与统计范围说明里的「计算条件」引用互相打架）；「搜索字段」→「统计主体字段」（圈定同一主体的用户视角）；新增计算条件/时间窗口两处 extra；统计范围说明精简为单句切片语义；时间窗口 label 防截断（独立列宽）
- **评分卡页面补三分数关系说明**：初始分 hint 带总分公式（总分 = 初始分 + Σ(特征首个命中分箱分值 × 权重)）；默认分加 Tooltip（无命中分箱时兜底，设 0 = 不兜底）；中英同步

## [7.3.0] - 2026-12-13

统计特征事件过滤版（plan-v7.3，用户实测反馈驱动）：AGGREGATE 统计特征支持「统计范围」条件。

### Added（功能）

- **统计范围条件（AGGREGATE Filter）**：definition 新增 `conditions` 扁平列表（字段+操作符+值，AND 连接），聚合查询追加在 searchField+status+时间窗基础口径之后——"近 1 天该设备**指定渠道**金额总和"、"近 7 天该用户**大额**笔数"这类维度切片可直接配置；与既有 `filter`（条件树，特征是否计算的开关，不命中输出 -1）语义互补：filter 决定"算不算"，conditions 决定"算哪些"
- 操作符 14 个常量比较类（Equal/NotEqual/比较四则/InList/NotInList/Contains/StartsWith/Not* 系列/IsNull/IsNotNull，复用 ConditionOperator 白名单）；数值字段（INTEGER/LONG/DOUBLE）按类型转型比较，字符串按字面（正则元字符转义）
- 特征编辑器「统计范围」动态行（字段 Cascader + 操作符下拉 + 值输入，IsNull 类隐藏值框），i18n 双语；extra 文案显式区分「计算条件」避免混淆
- 保存白名单硬校验（字段在场景字典 + 操作符在 14 枚举 + 非 IsNull 类必值，非法整体拒绝，MessageSource 双语）；引擎求值端宽容（未知操作符/字段忽略并 WARN，双保险）
- **兼容红线**：无 conditions 键行为与 v7.2 完全一致；策略包导出导入自动兼容；v7.2 聚合复合索引 `(searchField,status,refDate)` 前缀保留（条件追加在索引扫描后过滤）；回测（策略层）不受影响

### Tests

- AggregateConditionMapperTest 6 例（等值/比较的数值与字符串语义、列表拆分、正则转义、空值类、忽略规则、AND 组合）——顺带抓出并修复排序类操作符字符串字段被强制数值化的缺陷；全量 176 例绿
- `scripts/verify-aggregate-scope.sh` 端到端：三特征对照（无过滤 781 / alipay 600 / wechat 180）数值互验 + 非法字段保存拒绝；测试服务器实测通过

## [7.2.0] - 2026-12-13

性能基准 v2 版（plan-v7.2）：正式基准数据（2C4G 同环境对照/回归基线）+ 基准过程抓出并修复两个重量级性能缺陷。

### Added（功能）

- **性能基准套件**（`scripts/benchmark/`）：bench.py（stdlib 零依赖压测客户端，事件键全随机消除聚合累积、双口径延迟=墙钟+引擎分阶段）、run.sh（场景矩阵编排：S1 全特征/S2 禁聚合/S3 纯策略 × 并发 1/8/32/64 × 3 轮中位 + VT 对照 + 跑后回归）、repro-cold.sh（冷缓存并发死锁复现）、vt-compare.sh（等量基线 VT 对照）
- **[docs/benchmark.md](docs/benchmark.md) v7 基准报告**（取代 v2.2 存档，顺带修复文档站 /benchmark 断链）：环境声明与结论定位（同环境对照/回归基线）、双口径方法论、全矩阵数据、VT 对照结论、两发现与修复；README「100ms 响应」卖点改实测口径

### Fixed（缺陷）

- **冷缓存并发 + 虚拟线程整机死锁（生产可触发）**：BaseLocalCacheService（Caffeine）同 key 冷加载的等待经 CHM.computeIfAbsent bucket synchronized，JDK21 虚拟线程 monitor 等待 pin carrier——等待并发 > carrier 数（=CPU 核）时加载线程永无 carrier，整机 wedge（实测 2C 冷场景 8 并发 100% 卡死，shutdown/JFR 均无法执行）。修复：FutureTask 等待通道（等待方 Future.get park 不 pin），全部配置缓存子类受益；实测冷 C8/C32 从全挂到 QPS 30+/33 零错误
- **AGGREGATE 聚合查询无索引随数据量雪崩**：聚合按 (searchField, status, refDate范围) 查 entity 集合，但 build 仅给 field.indexed 建单字段索引——聚合维度字段全表扫描（实测百万级文档 C64 并发 p50 达 10.9s）。修复：build 时为 AGGREGATE 特征 searchField 自动建复合索引（ESR 精确匹配）；实测 4.9 万文档 C64 稳态 QPS 110/p50 569ms，不再随数据量恶化。**存量场景需重新 build 生效**（全新安装策略，v5.0 起）

### 性能结论（详见报告）

- 引擎策略层（ENRICH+策略求值）2C 单机 ~350-385 QPS、p99<400ms；AGGREGATE 为数量级级成本放大器
- 虚拟线程 2C 同机 IO 密集下净收益 ≈0（±2%）且无害，保持默认开启（v2.2 决策位收口）
- 已知边界（JDK 21 固有，JEP 491 至 JDK 24 根治）：应用重启后首个冷场景遇 64 并发瞬时涌入仍可触发驱动层（Druid/同步驱动）pin wedge——规避：发布后小流量预热再放量

### Tests

- BaseCacheConcurrencyTest 3 例（同 key 并发单次加载/invalidate 重载/异常传播）；全量 170 例绿
- 测试服务器实测链：全矩阵（12 组 × 3 轮）+ VT 对照（等量基线）+ 索引效果验证 + 冷场景复现（修复前后）+ 跑后 verify-chain 回归通过

## [7.1.0] - 2026-12-13

策略回测沙箱版（plan-v7.1）：策略上线前/调整后的效果评估——以历史事件离线重放被测配置（副本即沙箱），与生产决策同源对比（逐策略 pass/review/reject 分布 + 逐规则命中 Δ）。

### Added（功能）

- **策略回测（报表新 Tab「策略回测」，`POST /services/v1/backtest`）**：事件源=生产场景（读其 ES 事件文档），配置源=被测副本（copyScenario 造副本改配置，INIT 不 build 不生效天然隔离生产）；回测四军规：**零写入**（不碰 Mongo/Redis/ES/MySQL）、**零外呼**（不执行任何插件）、**对照同源**（生产决策读同一 ES 文档 strategies/hitsDetail，不重算）、**结果即抛**（报告不落库）
- **v1 范围=策略层回测**：features 取事件文档物化值（ENRICH/AGGREGATE/MODEL 不重算），只重放五类策略执行器（规则集/评分卡/决策树/决策表/名单匹配）；名单按当前内容回放（历史形态不可回溯，报告标注）；逐规则命中对比 join 键=策略名+规则 label（副本规则 id 经 copy 重映射不可跨侧对齐，label 由命中明细 desc 透出）；报告 notes 结构化提示（前端 i18n 双语）：自对比/配置源启用中/字段字典差异（缺失+类型漂移）/截断/无对照策略/生产策略未回放/求值异常跳过
- **search_after 游标分页**：SearchEngineService 新增（`_doc` 升序稳定翻页），规避 from/size 深分页性能塌陷；单次回放默认 1 万、硬上限 5 万（可配），截断在报告标注；同步纯 CPU（测试服务器实测 8 事件 ~25-60ms），配置一次性装载（策略/名单/规则走 Caffeine 缓存，循环零 DB）
- 报告形态：逐策略分布对比卡（生产 vs 回测 + Δ 着色）+ 逐规则命中对比表（单侧标「单侧」）+ 窗口统计/耗时；中英双语全量

### Fixed（缺陷）

- **报表框架无场景账号 400 错误弹窗**（存量）：场景列表为空且 URL 未指定 id 时，Report.jsx 不再以空 id 请求 `/feature/columns`、`/event/datacolumns`、`/strategy/rule/columns` 三接口（曾 400 → 全局系统错误弹窗 + 遗留 loading toast）；保持「请选择场景！」设计空态，列表非空/URL 指定路径行为不变
- **报表后四 Tab 菜单高亮丢失**（存量，v6.0 起）：Report.jsx 路径 switch 缺 health/anomaly/watch/backtest 四个 case，进入这些页面后菜单高亮恒空
- 回测报告统计行冒号全角改半角（英文模式 i18n 协调，浏览器英文冒烟实测发现）

### Tests

- BacktestServiceTest 6 例（L1：沙箱重放/生产对照累计、规则 label 单侧展示、上限截断、无对照+未回放标注、字段字典差异提示、执行器异常隔离、参数校验）；本地全量 167 例绿
- `scripts/verify-backtest.sh` 部署后四组断言：未改副本重放一致性（sand==prod 逐策略）/ 副本阈值放宽 Δ 方向（reject 8→0、pass 0→8）/ 自对比 notes（selfCompare+targetActive）/ ES terms 聚合对账（与报告 prod 分布逐一核对）——测试服务器实测通过
- 浏览器中英双语冒烟：报告渲染、Δ 着色、i18n 全量、无场景账号空态

## [7.0.0] - 2026-12-11

> **License change**: Starting with this release, Radar adopts the **Radar Open Source License (Radar-OSL-1.0)** — MulanPSL-2.0 based, source-available, **free forever for internal business use**. Only two uses are restricted: operating a competing SaaS/hosted service, and reselling Radar (including modified versions) as your own product. Previous releases (v6.x and earlier) remain under MulanPSL-2.0. See [LICENSE](LICENSE) and the [FAQ](docs/license-faq.md). Commercial licenses: wfh45678@163.com

### Added（功能）

- **AI 全面本地化（v7.0 旗舰）**：四大 AI 单点（决策解释/规则健康巡检/异因分析/NL 起草）全部可运行于纯内网——「获取模型列表」从端点 `GET /models` 拉取候选下拉（Ollama/vLLM/LM Studio 同构，新端点 `POST /ai/config/models`，apiKey 为空不带鉴权头适配本地无鉴权形态）；连接测试失败原因可读化（AiErrorTranslator 分类：连不上/超时/鉴权 401-403/端点或模型 404/其他，走 MessageSource 中英双语）；NL 起草 JSON 解析失败自动加强提示词重试 1 次、仍失败给「建议更换更大模型」引导（不再裸报错）；每次 LLM 出访打 `ai outbound ->` DEBUG 日志供网络隔离验证（docs/operations.md 6.1 节含断网验证步骤）；AI 设置页模型输入改 AutoComplete + 获取按钮（i18n 双语 key 同步）
- **radar-python-sdk（PyPI 包名 radar-sdk-py，独立目录 radar-python-sdk/）**：官方 Python 决策调用客户端——`RadarClient.decide/get_score`（OpenAI 兼容无关；对接 `POST /services/v1/upload`，结果对象化含 hitsDetail 命中明细透出与 raw 原始响应）、异常四分类（RadarConnectionError/RadarAuthError/RadarApiError/RadarResponseError）、连接失败安全重试（读超时不重试防重复事件）、并发批量 decide_batch（顺序对齐+错误隔离）与 benchmark 压测助手；单测 17 例（stdlib http.server 桩零外部服务）；主仓 CI 新增 sdk-python job；只覆盖决策调用侧，不暴露任何管理端 API

### Changed（变更）

- **许可证变更（随 v7.0.0 生效，v6.x 及更早版本不追溯）**：采用《Radar 开源许可证》（Radar-OSL-1.0）——以木兰宽松许可证（MulanPSL-2.0）为基础，源码开放、内部商用永久免费（含金融机构自建风控系统），新增两条附加限制：① 禁止竞争性用途（以 SaaS/托管/多租户向第三方提供风控决策能力、换牌或作为自有产品转售）；② 前端品牌保留（可付费解除）；并内嵌贡献者再许可条款（提交贡献即同意，无需单独签名）。插件与生态接口（radar-plugin-api / radar-plugin-testkit / samples / radar-python-sdk）保持 MulanPSL-2.0 原文（各目录独立 LICENSE）。版权主体：长沙组控信息技术有限责任公司；商业许可联系 wfh45678@163.com。详见 [LICENSE](LICENSE) 与 [许可证 FAQ](docs/license-faq.md)。
- **官方模板库扩至 9 个行业场景（分发渠道变更）**：新增 6 个行业场景模板（消费贷反欺诈 loan-antifraud / 支付实时风控 payment-guard / 营销活动反作弊 campaign-abuse / 账户安全防护 account-protection / 电商交易风控 ecommerce-risk / 信用卡交易反欺诈 credit-card-fraud）——与存量模板差异化细分（营销=活动参与环节 vs 注册准入；账户=敏感操作 vs 登录；支付=单笔行为 vs 通用交易基线），全部内置插件/聚合特征零外部依赖开箱即用，每模板附设计解说（docs/templates/，含阈值依据、误杀权衡、demo 事件）与 docs 站侧边栏接线。**v7.0 起 jar 内置基线保持 3 个**（account-takeover/promo-abuse/transaction-risk，保底+测试基线），6 个新模板经官网在线源（www.riskengine.cn/radar/templates/）分发——模板内容运营归官网侧，不随 jar 发版

## [6.4.0] - 2026-12-10

多语言支持（i18n）版（plan-v6.4，P2-11）：管理端 UI 英文支持——顶栏/登录页一键切换中英，默认中文与 6.3.0 零视觉差异，key 缺失回落中文支持渐进补译。

### Added（功能）
- **前端 i18n 基建**：react-i18next（i18next 仅增此两依赖），`src/locales/{module}.zh|en.json` 九模块 namespace（common/report/strategy/feature/field/scenario/datalist/plugin/ai），全量打包；语言状态 localStorage `radar-lang`（默认中文、不跟随浏览器）；antd ConfigProvider + dayjs.locale 随语言联动；顶栏与登录页各一处切换入口（共用 LangSwitch 组件：地球图标+目标语言胶囊徽章，中文界面显 EN/英文界面显 CN，点击即切）
- **前端文案全量迁移**：56 个组件约 880 key（zh 逐字保留原文，en 按术语表 v1 对照）；类组件范式统一 withTranslation 包最内层；静态常量（操作符 20 项/特征类型/策略类型）改渲染点取 t，语言切换即时生效；动态拼接改插值（{{n}} 等）
- **后端 MessageSource**：`X-Lang` 请求头显式传语言（不走 Accept-Language，缺省/非法值恒中文，HeaderLocaleResolver）+ messages.properties（中文基底）/messages_en.properties 约 55 key；迁移会冒泡到管理端 UI 的消息约 50 处（登录/改密/注册/导入/场景/字段/特征/规则/插件管理含带参占位符）；前端 FetchUtil/Login/Register 统一附带 X-Lang
- **语言切换红线**：默认中文零视觉/零行为变化；注释与日志文案按拍板明确排除；引擎侧消息（API 商户调用方）、内置插件元数据 desc、AI 内容渲染器不在本期（遗留记 roadmap）

### Fixed（缺陷）
- **登录页白屏**：register.jsx RegisterInner 漏包 withTranslation（注释声称已包实际未包），登录页首帧调 t() 即 ReferenceError（测试环境实测抓到，产物 index-D4L3perK）；全站扫描同类形态仅此一处（LangSwitch/ImportResultContent/入口均为函数组件 useTranslation 合法形态）
- **ScenarioList 操作列 render 形参 `t` 遮蔽翻译函数**：英文模式 antd Cell 渲染 TypeError 白屏（构建期不报错，浏览器冒烟实测抓到）；全站同类形态复查清零（其余 8 处体内仅用 t 作值）
- **报表 signal 分类值英文显示**：后端返回中文枚举（占比突变/僵尸规则等）协议零变化，前端加映射表 t() 显示 + 未知值兜底原文

### Tests
- I18nMessageSourceTest 6 用例（双语装载/55 key zh≠en/占位符/缺 key 抛错防笔误/X-Lang 解析四态）；UserChangePasswordTest 适配 MessageSource 注入；全量 150 例绿

## [6.3.0] - 2026-12-10

管理端体验与安全增强版：新增修改密码与 token 滑动续期（活跃用户不再被 2h 固定寿命打断），AI 起草入口前置并修复填充白屏，事件导出去 session 化（全仓 HTTP session 使用归零），数据看板引导与中文标准术语表 v1（i18n 英文翻译前置）。

### Added（功能）
- **修改密码**：右上角账号下拉整合（修改密码/退出登录），新增 `POST /user/changePassword`——原密码 sha 加盐校验 → 更新 → 拉黑当前 token 强制重登（复用登出黑名单机制）；L1 5 用例
- **token 滑动续期**：校验通过后剩余寿命 < 30 分钟时按原 claims 重签（有效期重新计算），新 token 经响应头下发、前端 FetchUtil 静默替换——活跃用户永不断线，停用照常过期，安全窗口不变；L1 3 用例
- **AI 起草入口前置**：规则列表工具栏直达（填充后自动追加新规则、灌入草稿并展开面板），填充归一化逻辑抽 `ruleDraftUtil` 双入口共用；表单内入口保留并移至「保存」前
- **数据看板**：Tab 移至末位；未配置报表从告警弹窗改为引导卡片（Kibana + ES 四步配置说明）+ 报表链接就地提交（新增 `POST /scenario/dashboard/{id}` 仅局部更新 dashboardUrl，保存后就地渲染 iframe）
- **事件导出单接口直出**：`POST /event/export` 直接返回 Excel 文件流（前端 blob 下载），替代 a.click 跳转

### Fixed（缺陷）
- **登录页白屏**：register.jsx RegisterInner 漏包 withTranslation（注释声称已包实际未包），登录页首帧调 t() 即 ReferenceError（测试环境实测抓到，产物 index-D4L3perK）；全站扫描同类形态仅此一处（LangSwitch/ImportResultContent/入口均为函数组件 useTranslation 合法形态）
- **AI 起草填充白屏**：LLM 草稿的 ENTATTR 操作数无 type 字段（prompt 不要求输出），前端操作符下拉按 `operatorMap[type]` 渲染崩、整路由白屏——填充时按字段树反查补齐 type（`ruleDraftUtil`，全路径+叶子名双重匹配）+ 条件渲染字典防御（SimpleCondition/ComplexCondition 空值兜底）
- **报表页白屏**：updateDashboardUrl 类属性误插进 getItems 方法体（编辑锚点失误），ESM 严格模式运行时 ReferenceError——归位类顶层
- **导出弹窗**：未选字段时校验失败未 return（继续导出）+ 无 loading 态
- **部署脚本两处可靠性**：构建步骤内置前端构建（pom 不集成前端构建，漏跑打出旧前端）；健康检查改静态页轮询 6×10s（actuator/health 聚合组件检查会卡挂、compose Started 后单次探活过早，均实测）

### Changed（变更）
- **事件导出去 session 化**：原 search/export 存 session + download 读 session 的三段式 → 单接口请求体携带查询条件，**全仓 HTTP session 使用归零**（多实例部署安全）；语义变化：导出按点击导出时的表单条件（原为最后一次点查询的条件）
- **中文标准术语表 v1**（i18n 英文翻译前置）：报表 Tab「调用查询」→「事件查询」；「统计报表/报表查询」统一为「统计报表」；名单实体称呼统一（「列表名」→「名单名称」、「黑/白名单管理」→「名单管理」，预留灰名单）；模板统计「抽象」→「特征」（v4.1 合并后残留）；MODEL 特征类型「模型评分」→「算法模型」
- deploy-test.sh 参数化：SERVER_HOST/SERVER_USER/SSH_PORT/REMOTE_DIR/SKIP_BUILD/SKIP_FRONTEND

### Removed
- RandomValidateCode（session 版验证码图片生成，全仓零调用方；现行验证码走 Redis 通路 CaptchaUtil + cacheService.validateCaptcha）

### BREAKING
- 无（/event/export 接口形态变化仅内部前端使用方同步改造；/scenario/dashboard/{id} 为新增）

### Verification
- 本地 144 测试全绿（新增 UserChangePasswordTest 5 例 + TokenSlidingRenewTest 3 例）；vite build 全部通过
- 测试环境（124.221.202.39:6580）部署实测：修改密码 / token 滑动续期 / AI 起草双入口 / 事件导出 / 数据看板引导五项通过

## [6.2.1] - 2026-12-07

## [6.2.1] - 2026-12-07

AI 助手实测修复版：v6.0.0 起三个 tag 均带红 CI 发布（实施时只跑了本地 L1/L2），本版收口
CI 六连红并修复真实环境实测暴露的四个产品缺陷。本版起新增 L3 服务器验证环节。

### Fixed（产品缺陷）
- **决策解释对默认模板必炸（400 "Name is null"）**：AiSanitizer 对 VALIDATE_TYPE 为 NULL 的字段
  （默认模板 99/101/103 的 deviceId/os/channel 等）执行 `Enum.valueOf(null)` 抛 NPE，
  被全局异常处理器映射为 400 纯文本——补判空守卫（与 ValidateServiceImpl 同款）+ 未知枚举跳过
- **异因分析聚合必炸 / 规则巡检静默恒零（ES 动态映射缺陷）**：决策文档的 strategies/hitsDetail
  不在预建 mapping 内，动态 string 映成 text——terms 聚合 `strategies.<名>.risk` 抛 fielddata
  异常、hitsDetail 键 term 查询静默无命中。建索引新增索引级 `dynamic_templates`（动态 string
  一律 keyword；本仓全链 term/range 精确语义无全文需求）。**存量场景需 rebuild（重建索引）后
  异因分析/规则巡检才可用**
- **规则巡检不传可选参数即 NPE**：`recentDays` 判空默认后仍以 Integer 直接拆箱（修复前仅显式
  传参可用）
- **特征分布监控空窗必炸**：ES 对空窗无法计算的分位返回 JSON null（非 "NaN" 字符串），
  `Double.parseDouble(null)` NPE 穿透守卫——null 值先跳过
- **Docs Site 工作流自 v3.3 建流起从未成功**：上传路径指向不存在的 `docs-site/`（工程根为
  `docs/`），一直被 markdown 构建失败掩盖（roadmap/upgrade-guide 两处裸尖括号文本被 Vue 编译器
  当未闭合标签）——本版 Docs Site 首次全绿

### Fixed（测试与工具链）
- L3 `AiAssistantIntegrationTest` 三处自 bug：事件检索断言错键（PageResult 序列化为 `rowCount`
  无 `total`）、SSE 帧边界断言（连续文本拆帧后 contains 完整标记永假，剥帧结构后断言）、
  LLM 桩非流式 JSON 括号闭合序（usage 被塞进 choices 数组）
- L3 断言补强：巡检默认参数路径、分布监控「合法监控项不得进 unavailable」（此前聚合静默失败
  CI 照绿）；两处聚合降级 catch 补堆栈日志
- `SeedRuleDefinitionTest` 在 Windows CRLF 检出下假失败（语句边界 `;\n` 失配导致扫描越界），
  读入统一 LF

### BREAKING
- 无（新增 DDL 无；ES mapping 变更仅影响新建索引，存量场景 rebuild 后生效）

### Verification
- CI 全绿（CI/E2E Smoke/CodeQL/Docs Site 四 workflow，7c7e334）；L3 经测试服务器（Testcontainers
  四件套）7/7 实跑验证
- 测试环境（真实数据）实测：异因分析双窗分布出桶 / 规则巡检默认+显式参数双形态 9 规则体检 /
  分布监控 unavailable 清零 / 十步全链路绿（命中 reject/120）

## [6.2.0] - 2026-12-03

特征分布监控（roadmap P3-4，[plan-v6.2](docs/plan-v6.2.md)）：AI 助手第三视角——输入层上游预警。
巡检看规则（结果层）、异因看决策（决策层）、本期看数据（输入层）：值分布漂移先于规则命中与
决策变化出现。零 Token 监控面 + 可选 AI 解读，复用 v6.0 基座（无新表/无新频道/无定时任务）。

### Added
- **特征分布监控**（报表新增 Tab）：监控清单随请求传入不落库（方案 A，勾选按场景记忆
  在本机）——四类信号双窗漂移检测引擎侧现算：枚举型（STRING 字段）Top 占比突变 +
  新增高频值（高基数主形态：批量新设备号/IP 出现即报）；数值型（INTEGER/LONG/DOUBLE
  字段与特征标量）均值漂移 + P95 漂移；零基数/小基数防护（minCount）
- SearchEngineService 新增 `multiAgg`（单 search 多聚合合并：TERMS/AVG/P95，
  percentiles TDigest keyed 解析，Infinity/NaN 哨兵跳过；请求次数与监控项数无关）
- 组合聚合请求失败自动降级逐项，失败项（如 features 无 OUTPUT 声明未建映射）
  进 `unavailable[]` 容错标注，不阻断整体报告

### BREAKING
- 无（无新表/无新频道/无 DDL；监控面不依赖 AI 配置，行为与 v6.1 一致）

### Verification
- 本地 131 例全绿（+13：multiAgg 三形态解析（真 SearchResponse 构造）、四类信号判定边界
  7 例（阈值/小基数防护/新增值/零基数/非tie取最大偏移））
- L3 AiAssistantIntegrationTest 扩步：混合监控清单（含不存在字段）→ unavailable 容错
  断言 + explain SSE 桩流出（CI 执行）
- E2E ai-admin.spec.ts 扩步：未配置默认态特征分布监控 Tab 可用且 AI 解读按钮不渲染

## [6.1.0] - 2026-12-03

AI 风控助手二期（roadmap P3-2/P3-3，[plan-v6.1](docs/plan-v6.1.md)）：异因分析（应用内版）+
NL 起草规则（简化版）。复用 v6.0 基座（无新表/无新频道），四军规不变，未配置 AI 行为与 v6.0 一致。

### Added
- **异因分析**（报表新增「异因分析」Tab，零 Token）：双时间窗对比——逐 ACTIVE 策略决策分布
  （terms 聚合 `strategies.<name>.risk`，通过率/Δ通过率，事件量零基数标无数据）+ Top 变化规则
  命中量（filterCounts 双窗，delta 降序 Top 10，基线 ≥50 防小基数误报）；观察窗/近端窗可调；
  「AI 归因解读」可选耗 Token（材料封闭，只描述对比事实不下操作结论）
- **NL 起草规则**（规则编辑器「AI 起草」按钮）：一句话业务描述 → LLM 结构化规则 JSON
  （非流式，markdown fence 容错解析，字典上下文全量进 prompt）→ **双闸门校验**：
  条件树递归结构（PDCT/SMPL、操作符 ∈ ConditionOperator 20 枚举白名单、操作数完备）
  + 字典校验（ENTATTR ∈ 字段∪特征、InList 常量 ∈ 名单）——任一失败整体拒绝并逐条展示原因；
  通过则填充现有 Rule 表单（label/计分参数/条件树），人工核对后走既有保存通路——
  LLM 输出无绕过人工保存的落库路径
- SearchEngineService 新增 `termsCounts`（keyword terms 聚合）；AiChatService 新增非流式
  `chat` 入口（指标同口径 feature=draft_rule）

### BREAKING
- 无（无新表/无新频道；功能未配置时按钮不渲染，行为与 v6.0 一致）

### Verification
- 本地 118 例全绿（+13：terms 解析真 SearchResponse 构造、通过率/Δ边界、双闸门全套
  8 边界含 fence 容错）
- L3 AiAssistantIntegrationTest 扩步：桩按请求体分流 SSE/JSON → 异因双窗结构断言 →
  NL 起草 fence JSON 双闸门通过路径 → 停用降级回归（CI 执行）
- E2E ai-admin.spec.ts（CI）：未配置默认态——AI 设置页渲染、异因 Tab 可用且 AI 按钮不渲染、
  规则编辑器 AI 起草按钮不渲染

## [6.0.0] - 2026-12-01

AI 风控助手一期（roadmap P3-1，[plan-v6.0](docs/plan-v6.0.md)）：AI 基座 + 决策解释 + 规则健康巡检。
四军规：AI 不碰生产 / 数值聚合引擎侧完成 / 巡检引擎侧现算零 Token / 全部调用按钮触发
（**未配置 AI 时零成本、行为与 v5.x 完全一致**）。

### Added
- **AI 基座**：LLM 接入仅 OpenAI 兼容协议 BYOK（baseUrl/apiKey/model 自定义——覆盖
  OpenAI/DeepSeek/Qwen/GLM/自托管 Ollama/vLLM，Spring RestClient 手写 SSE 解析零新依赖）；
  API Key AES-256-GCM 密文落库（加密密钥 `RADAR_AI_SECRET` 环境变量优先）、接口掩码返回；
  新表 `engine_ai_config`（单行）+ Redis 频道 `radar_channel_aiconfig` 多副本热生效；
  连接测试（1-token 探活，失败重试一次）；指标 `radar_ai_requests_total{feature,outcome}` /
  `radar_ai_duration_seconds{feature}`；AiSanitizer 按字段校验类型脱敏（手机/身份证前 3 后 4、
  银行卡后 4、邮箱留首字符与域名，MASK_SENSITIVE 默认开）
- **决策解释**：调用查询/规则查询风险详情一键「AI 解释」SSE 流式解读——材料：ES 决策上下文
  （脱敏）+ 命中规则条件树中文渲染（上下文裁剪只送命中规则）+ 策略阈值与计分公式；
  材料封闭 system prompt（数据非指令的注入防护声明）；流式渲染 + 复制
- **规则健康巡检**：报表新增「规则体检」Tab（零 Token）——三类体检项引擎侧现算：
  僵尸规则（观察窗零命中）/ 命中骤降（近端 vs 基线 ≥ 阈值且基线 ≥ 下限防小基数误报）/
  新规则未命中；观察窗/近端窗/骤降阈值/基线下限可调；「AI 解读」为可选耗 Token 按钮
- 前端：SseUtil（fetch 手解 SSE，可携带 x-auth-token）+ 顶栏「AI 设置」页（BYOK 表单/
  连接测试/隐私说明）；`/ai/config/status` 降级约定——未配置时全部 AI 按钮不渲染

### BREAKING
- 无（默认关闭；全新安装随基线建 `engine_ai_config` 表，存量库升级 SQL 见 operations.md「AI 配置」章节）

### Verification
- 本地 105 例全绿（+19：client SSE 解析/错误映射/探活重试（JDK HttpServer 桩零新 test 依赖）、
  脱敏四类、条件树中文渲染、巡检三类边界）
- L3 AiAssistantIntegrationTest（CI/Testcontainers）：未配置降级（status=false + 409
  AI_NOT_CONFIGURED）→ 配置指向嵌入式 SSE 桩 → 事件上传命中 → 决策解释流出完整内容 →
  探活 → 停用降级回归
- 测试服务器部署实测；文档收口：README/operations（AI 配置章节含 nginx SSE 注记与升级 SQL）/
  architecture（AI 旁路小节）/ roadmap P3-1 完成标记

## [5.5.1] - 2026-12-01

### Fixed
- **条件树前端校验 ReferenceError（v5.3.0 起潜伏，v5.5.0 发布后用户实测暴露）**：
  v5.3 退役 Groovy 生成器时 validateRule 的操作符分支残留对已删除 getExpression 的
  调用 → 保存含操作符的条件即抛 `getExpression is not defined`（决策树节点条件 /
  规则编辑器条件 / 聚合特征过滤三个保存路径全中）。构建期不检查未定义标识符 +
  E2E 未覆盖保存路径，故连续四个版本未暴露
- 复原为纯完整性判定：ENTATTR 需已选列、CONST 需已填值，其余返回 null
  （与退役前 getExpression 的真值语义对齐并收紧空操作数）

### Verification
- 测试服务器部署实测：决策树保存通过（用户确认）
- 同类残留扫描（generateScript/processRule/processRules/getIndent）零引用

## [5.5.0] - 2026-12-01

管理端体验升级：决策树编辑器可视化画布（前端单点改造，零新增依赖，definition 契约不变、后端零改动）。

### Added
- **TreeCanvas 画布**：二叉树自动布局（叶节点中序槽位、条件节点取子节点中点、按深度分层），
  是/否分支贝塞尔连线带中点标注，决策着色节点卡片 + 根徽标，游离节点独立行橙色虚线标识
- 视口交互：滚轮缩放（以光标为中心）+ 空白拖拽平移 + 适配视图（加载与结构变化后自动 fit）
- 点击节点卡片联动右侧编辑面板；节点增删改/保存逻辑零改动（纯展示升级）

### Verification
- 测试服务器部署实测，用户验收通过
- CI/E2E 回归（strategy-types step3 卡片标题/文案选择器保命设计）；零新增 npm 依赖

## [5.4.1] - 2026-12-01

v5.4.0 发布后测试环境部署实测暴露的修复收口（CI/E2E 自 v5.3.0 起全红的根因在此）。

### Fixed
- **init.sql engine_rule 双括号（v5.3.0 起阻断全新安装）**：f53 列退役脚本重写位置式
  INSERT 时未剥离元组外层括号 → `VALUES ((85,...))` → MySQL 8 导入 ERROR 1136 →
  Testcontainers MySQL 初始化失败 → CI 全量集成测试毫秒级报错、E2E compose 起不来
  （本地 L1/L2 无导库路径未暴露）。修复 + SeedRuleDefinitionTest 增 ID/UPDATE_TIME
  形态守卫断言；服务器 scratch 库真实导入验证（13 表 + 35 规则零错误）
- **插件 args 对象形态静默清空（v4.1 起潜伏）**：executeV4 以 asText 读 definition.args，
  JSON 对象节点得空串 → schema 类型化参数被跳过 → 插件 legacy 兜底失败
  （FeatureModal 保存的 schema 插件参数一直受影响）。容器节点统一序列化后进 parseArgs
  （字符串/legacy 自由文本行为不变）；PluginTest 增 SUBSTRING 双形态回归
- EngineFullChainTest step4 MODEL 特征 sourceFields 改裸字段名（fields map 裸键契约）

### Verification
- 测试服务器 124.221.202.39 部署实测：十步冒烟全绿 + MODEL 特征端到端
  （features.model_score=18，SUBSTRING 顶替评分插件验证委托链）
- 本地 86 例全绿；CI/E2E 随本系列提交恢复

## [5.4.0] - 2026-12-01

架构收口：第五类特征 **MODEL（模型评分）** 落地 + ML 遗留栈整体退役
（roadmap P1-5 轻量级路线：模型评分 = 一种特征类型，经插件委托承载，零 core 侵入）。

### Added
- **FeatureType.MODEL（模型评分）**：definition `{plugin, args, sourceFields}`（与 ENRICH 同构），
  经 PluginManager 委托模型评分插件（ONNX Runtime 推理插件/远程推理服务插件均可承载），
  分数落 `features.<featureName>`，五类策略经 `features.<name>` 统一引用；归属 ANALYSIS 阶段
  （落库后执行，模型输入为聚合特征）
- `AbstractPluginExecutor`：插件委托型特征执行器基类（自 EnrichExecutor 抽出骨架，
  Enrich/Model 共用隔离语义与指标埋点）
- 前端特征工程：MODEL 类型徽标与编辑表单（插件选择/动态参数/来源字段，与 ENRICH 同构）

### BREAKING（ML 遗留栈退役）
- **响应/ES 文档顶层 `adaptations` 键消失**（v2.x 休眠通路：Estimator 零实现期间恒为空对象，
  删除无数据影响）；模型评分改经 `features.<name>` 承载
- engine_model_conf / engine_model_conf_param 两表退役（init.sql 基线移除）；
  `/services/v1/scenarioConfig(+Param)` 管理 API 与 `sys.conf.machine-learning` 开关删除
- 引擎阶段指标 `radar_engine_stage_seconds{stage="adaptations"}` 不再产出
- 顺手同步 v5.3 遗留文档过期表述（architecture/scenario-package 中 Groovy 脚本引用 → 条件树 JSON）

### Verification
- ModelExecutorTest 5 例（委托产出/缺失隔离/异常隔离/strict/注册表分发）；
  EngineFullChainTest step4 增 MODEL 特征端到端（SUBSTRING 顶替评分插件，
  验证 ANALYSIS 编排 → features.model_score 落点）
- 全量 86 例全绿（81 存量 + 5 新增）；前端构建通过；
  grep 零残留（Estimator/ModelConf/machine-learning/adaptation）

## [5.2.2] - 2026-11-30

### Fixed
- **ENRICH 特征 OUTPUT 声明缺失（自 v1 源码首提交起潜伏）**：种子与三内置场景模板的
  ENRICH 多列特征（ipLocationPre/mobileLocationPre）OUTPUT 均为 NULL → ES 索引映射退化
  keyword，多列对象文档写入触发 `document_parsing_exception` → **事件检索自 v4.1 起静默
  空结果**。修复：种子数据 + 内置模板补全 OUTPUT 声明（country/province/city）
- `DataListsServiceImpl` 双防护：`getDataListMap` 缓存缺失返回空 Map（原 null，规则脚本与
  名单匹配执行器 NPE）；datalist 频道 onMessage 空消息守卫

### Changed
- `engine_strategy_history.MERCHANT_CODE` → `OPERATOR`（该列实存操作人用户名，语义正名；
  全新安装基线生效，不影响存量数据）
- init.sql 化妆品残留清理（列注释/索引名对齐 scenario 口径）

### Verification
- 测试服务器真实升级演练：v5.1.1 → v5.2.1 + ES 7.17→8.18.8（旧数据卷原地升级）→
  十步链路绿 + 事件检索命中完整多列特征对象 + document_parsing = 0 + 配置推送崩溃 = 0

## [5.2.1] - 2026-11-28

性能优化：统计聚合特征（AGGREGATE）三种内存敏感聚合不再全量拉内存——
服务端聚合取代 JVM 内存计算（[backlog 出自 plan-v4.1](docs/plan-v4.1.md)）。

### Changed
- **MEDIAN**：服务端 `$sort` + `$skip/$limit` 只取中间 1~2 行算中位数（精确语义不变，
  奇取中、偶取两行均值；网络/内存 O(1)，不再随命中事件数线性增长）
- **VARIANCE/SD**：`$group $stdDevPop` 服务端聚合（Mongo 3.2+，总体口径与原实现一致）；
  SD 改为全精度标准差直接舍入（不再经两位舍入方差开方，精度略提升）
- 行为改善：统计字段含非数值的事件行，从"整特征报错隔离"变为"被 Mongo 忽略、按数值行计算"

### Verification
- L1：MedianVarianceSdPipelineTest 8 例（pipeline 断言：$skip/$limit、$stdDevPop、
  奇/偶/空集语义、不再 find 全量）+ 全量 84 例全绿

## [5.3.0] - 2026-12-01

架构收口：规则集条件求值迁移到后端（ConditionEvaluator），**Groovy 通路整体退役**
（全仓最后一个 Groovy 消费者消失，[plan-v5.3](docs/plan-v5.3.md)）。

### Changed
- **BREAKING｜规则条件唯一载体**：engine_rule.RULE_DEFINITION（条件树 JSON），
  SCRIPTS 列随基线退役（Groovy 脚本不再存储/编译/执行）；规则执行改经
  ConditionEvaluator 后端求值（20 操作符语义对齐，12 例单测基线）
- **BREAKING｜pom**：groovy-all 依赖移除（依赖瘦身）；radar_groovy_compiles_total /
  radar_groovy_compile_seconds 指标退役
- 策略包：读端忽略旧包 scripts 键（FAIL_ON_UNKNOWN 已禁用）；写端不再输出 scripts；
  formatVersion 不变
- 导入校验：Groovy 预编译告警 → 规则条件 JSON 可解析校验

### Fixed
- **规则集打分取值 bug（自 v4.1 特征迁移起潜伏）**：得分被操作数只认 fields./abstractions.
  前缀，features. 引用（v4.1 迁移后的种子口径）比例分静默归零——统一走 resolveColumn
  （fields/features/preItems alias/裸名全兼容）

### 已知语义差异（升级指南对照表）
- 名单缺失：NotInList 行为翻转（旧：异常→规则不命中；新：视为"不在名单"→可命中）
- 数值/字符串混合比较：走数值强转（超集行为）
- 子条件异常：从"整规则 false"变为"逐条件独立求值"

### Verification
- SeedRuleDefinitionTest 3 例接管（条件树 JSON 解析 + ConditionEvaluator 合成数据求值）
- 全量 81 例全绿；pom 零 groovy 依赖；grep 零残留
- L3 Testcontainers + Playwright CI 回归；规则命中排行 N+1 优化已随 v5.2.2 落地

## [5.2.3] - 2026-11-28

性能优化：规则命中排行（getHitSorts）从逐规则 count（N 次网络往返）改为单次 ES filter 聚合
（1 次往返，ES8 升级时发现的 N+1 问题收口）。

### Changed
- SearchEngineService 新增 `filterCounts(index, namedFilters, postFilter)`：单次 search size=0
  内 N 个命名 filter 聚合，一次带回全部规则的 docCount
- RuleServiceImpl.getHitSorts：全部策略×规则的计数合并为 1 次请求；响应结构（hits TreeSet）
  与前端零改动

### Verification
- FilterCountsParsingTest：真实 SearchResponse 解析（含非 filter 聚合忽略）
- 全量 86 例全绿（响应契约由 L3 EngineFullChainTest step3 CI 回归）

## [5.2.0] - 2026-11-28

基础设施升级：Elasticsearch 7.17 → **8.18.8**（roadmap P1-3 收口，[升级指南](docs/upgrade-guide.md)）。

### Changed
- **BREAKING｜ES 服务端**：7.17.15 → 8.18.8（docker-compose/Testcontainers 同步；8.x 默认开启
  xpack 安全，compose/Test 显式 `xpack.security.enabled=false`，生产安全场景走 username/password 配置）
- **BREAKING｜ES 客户端**：RestHighLevelClient（7.17 末版，已停止演进）→ co.elastic.clients
  **ElasticsearchClient**（elasticsearch-java 8.18.8，版本随 Spring Boot 3.5 BOM）；
  SearchEngineService 接口去 ES 类型泄漏（新 SearchResult 模型，JSON 字符串回传，
  下游 fastjson2 解析链路不变）；pom 移除 org.elasticsearch:elasticsearch server 核心 jar
- EsConfig 补连接/请求超时（连接 5s / 请求 30s，原缺失）

### Fixed
- 事件检索数据升级路径明确：数据源为 Mongo 可全量重建（operations.md 既有结论），
  升级指南给出 reindex-from-remote / 快照 / Mongo 重建三条路径

### 不变（兼容承诺）
- 检索语义：term/range/wrapper 查询、post filter、分页、count（search size=0 保留过滤语义）不变
- Mongo 事件流水 flatten 结构不变（聚合查询不受影响）；事件检索数据可重建
- HTTP 出访管控/插件/策略执行链路不变

### Verification
- L1/L2：76 例全绿；7 个 Testcontainers 集成测试（ES 8.18.8 容器）CI 执行覆盖
  写入→hitsSort count→event query→场景建索引重建全链路
- RestHighLevelClient/es.version/7.17 零残留（javadoc 历史说明除外）

## [5.1.1] - 2026-11-28

### Changed
- `engine_rule_history.MERCHANT_CODE` → `USER_CODE`：该列实际存储**保存规则的修改人用户名**
  （历史回看展示"用户XXX修改"），正名后与 strategy_history.OPERATOR（操作人）、
  engine_rule.OPERATOR（规则运算符快照）三列语义各自清晰；仅全新安装基线（radar-init.sql）
  生效，不影响存量数据语义

## [5.1.0] - 2026-11-28

策略类型补全（[plan-v5.1.md](docs/plan-v5.1.md)）：**策略类型达五种**（规则集/评分卡/决策树/决策表/名单匹配），
同时完成 v4 收口（死代码清理）与工程配套（JSX 扫描进 CI、测试补位）。

### Added
- **决策表策略（DECISION_TABLE）**：`DecisionTableExecutor`——条件矩阵行优先首中直出决策
  （行内条件 AND，复用 ConditionEvaluator；无行命中走缺省决策），命中明细 row_*；
  `DecisionTableEditor` 网格编辑器（行/条件增删改、决策/得分/理由行内编辑）
- **名单匹配策略（LIST_MATCH）**：`ListMatchExecutor`——事件字段值比对预加载数据名单
  （与规则条件 InList 同源缓存语义），命中直出决策、未命中/名单缺失降级放行，命中明细 list_*；
  `ListMatchEditor` 表单编辑器（名单下拉 + 变量树匹配字段 + 命中决策/得分/理由）
- 新类型进策略类型常量/详情分发路由/类型徽标（strategyTypes + StrategyDetail）

### Fixed（引擎级验证捕获）
- **配置推送订阅端崩溃（自 v2.0 fastjson2 迁移起潜伏）**：`radar_channel_*` 五个频道的
  订阅端反序列化与发布端不对称——发布用 fastjson2（Date 为格式化字符串/JsonNode 为对象），
  订阅端 StrategyVO/FeatureVO/RuleVO 含 JsonNode 字段 fastjson2 无法实例化、日期字符串裸
  Jackson 不识别 → 每次配置保存的 lettuce 连接被打断、缓存失效推送静默失效。
  修复：JsonUtils 共享 mapper 增加日期格式（与 fastjson2 对称）；strategy/feature/rule 三个
  onMessage 改为只解析失效所需的 id 并增加异常防护
- **ListMatchExecutor 空指针**：编排层在场景无名单时传 null lists，命中比对 NPE 被
  策略隔离吞掉导致无决策输出（补空防护，走未命中降级）
- **JSX 引用静态扫描进 CI**（scripts/scan-jsx.js，构建前执行——esbuild 不查未定义标识符，
  v4.1 连环 ReferenceError 的预防针）
- L1 单测：DecisionTableExecutorTest / ListMatchExecutorTest（首中/顺序/缺省/降级/异常全口径）

### Removed
- 前端死代码：component/preItem/ 全目录、abstraction/{Abstraction,AbstractionList}.jsx
  （v4.1 起无路由引用，构建已 tree-shake）；ComplexCondition/SimpleCondition 迁
  component/common/（活组件名实归位）

### Fixed
- 场景列表分页查询漏改旧路径 `/services/v1/model` → `/scenario`（无尾斜杠形态未被批量
  更名覆盖，用户验收暴露）
- L3 copy 路径已在 v4.1.5 后由 verify-chain 覆盖；本期补齐两新类型 L1 用例
  （EngineFullChainTest 的 copy 断言在 v4.x 已存在）

## [5.0.0] - 2026-11-28

破坏性大版本：**场景化更名**——"模型"更名为"场景（scenario）"，"模型"一词自 v5.0 起专指算法模型
（休眠配置 `engine_model_conf` 保留原名即为此用途）。按用户决策彻底断历史包袱：**无数据迁移脚本、
无 API 兼容双读、无旧格式包导入，升级路径唯一 = 重新安装 + 按术语对照表重建配置**
（对照表见 [upgrade-guide.md](docs/upgrade-guide.md)）。

### Changed（BREAKING）
- **DB**：engine_model → engine_scenario；八张子表 MODEL_ID 列 → SCENARIO_ID
- **引擎接口**：`/uploadInfo`、`/getScore` 参数 `modelGuid` → `scenarioGuid`（对接代码一行改动）
- **管理端 API**：`/services/v1/model/**` → `/services/v1/scenario/**`；JSON 键
  modelName/modelId/modelList → scenarioName/scenarioId/scenarioList
- **Redis 频道**：radar_channel_model → radar_channel_scenario
- **前端路由**：`#/model/**` → `#/scenario/**`（无旧 hash 兼容跳转）
- **策略包格式 3.0**：信封 `model` → `scenario`、`modelName` → `scenarioName`；
  rules[].`activationId` → `strategyId`、`abstractionName` → `featureName`；
  strategies[].`activationName` → `strategyName`；1.0/2.0 格式不再导入
- **升级脚本移除**：sql/ 仅保留 radar-init.sql（历史 upgrade-*.sql 可从 git 史获取）

### Removed
- PluginManager **Plugin v3 legacy 桥**（兑现 v4.1 预告）——插件必须 FeatureProcessor 契约
  （radar-plugin-api 4.x）；v3 契约插件不再装载
- PackageV1Converter（随旧格式导入支持一并移除）

### Added
- JSX 引用静态扫描进 CI（esbuild 不查未定义标识符，v4.1 连环 ReferenceError 的预防针）

### Fixed
- 新增策略无法选择类型（Radio.Group onChange 事件对象兼容，用户验收发现）
- 决策树编辑器误报「存在从根不可达的节点」（校验走查只跟"是"分支，改递归双分支遍历）
- AuthInterceptor 对非控制器处理器（静态资源）强转 HandlerMethod 崩溃（instanceof 防护）
- MyBatis-Plus 大写方法名漏改（getModelId/setModelId 等与已改字段名不一致导致 lambda 缓存查不到）

### Changed
- 内置官方模板重导出 formatVersion 3.0（在线源 minRadarVersion 5.0.0）
- 文档全量术语对齐：README/文档站/架构图/场景策略包/升级指南（含术语对照表）

## [4.1.5] - 2026-11-28

### Fixed
- **新增策略无法选择类型**：AddStrategy 的 `Radio.Group` onChange 传事件对象而
  `handleSelect` 直接 setState，受控值永不匹配选项（handleSelect 增加事件对象兼容，
  InputNumber/Select 直接传值调用不受影响；全库扫描 RadioGroup 仅此一处如此使用）
- **决策树误报「存在从根不可达的节点」**：编辑器可达性校验的走查只跟"是"分支且遇叶即停
  （挂"否"分支的节点被误判不可达），改为递归双分支遍历 + 环路/重复挂接显式检测
  （树展示区原本就是正确的递归实现，两套逻辑合并为一套）

### Verification
- 测试环境全新安装库验收：类型选择三类型可选、决策树双叶分支保存通过、
  build/enable + 事件执行决策输出正常（用户验收）

## [4.1.4] - 2026-11-28

### Fixed
- 策略配置页（strategyDetail → Rule.jsx）变量树分组仍按 v3 三组取 `abstractions`，
  v4.1 树为 `fields + features` 两组 → 取组 undefined，路由级
  `TypeError: reading 'children'`（改为 features 分组优先、v3 abstractions 兼容回退、缺省空数组）
- 事件检索详情（ListEvent/ListRule）特征列仍读 ES 文档 v3 键 `preItems`，
  v4.1 文档键为 `features` → 特征列静默消失（改为 features 优先、老文档 preItems 兼容回退，
  列头由变量树驱动不受影响）
- 前端全库 JSX 引用/旧键/旧端点静态扫描清零（preItem/abstraction 旧组件目录为无路由死代码，
  构建时 tree-shake）

## [4.1.3] - 2026-11-28

### Fixed
- 策略管理「配置」页（strategyDetail → Rule.jsx）使用 `<Option>` 未解构，渲染即报
  `ReferenceError: Option is not defined`（补 `const { Option } = Select`）。
  全库 JSX 引用静态扫描复扫干净（feature/strategy 全部页面引用可解析）

## [4.1.2] - 2026-11-28

### Fixed
- 特征工程「编辑特征」弹窗缺 `Tag` 组件 import，打开即报 `ReferenceError: Tag is not defined`
  （FeatureModal.jsx；esbuild 构建期不校验未定义标识符，运行时才暴露）

## [4.1.1] - 2026-11-28

补丁版本：v4.0/v4.1 重构的回归收口（真实迁移演练 + 模板/策略包导入链路端到端审查捕获），**首个 v4 tag**。

### Fixed
- **导入链路（v4.1 回归）**：`PackageV1Converter` 三处补齐——① `activations` → `strategies` 键名
  转换（漏改导致策略整组丢弃，规则 STRATEGY_ID 重映射为 null 触发 NOT NULL 违例）；② v1 包内
  `ruleDefinition` 为 JSON 字符串形态，原 object-only 判定丢过滤条件（导入模型聚合特征恒 -1），
  解析回对象并同步改写列前缀；③ 规则脚本/规则名前缀改写（`data.preItems.`/`data.abstractions.` →
  `data.features.`，与 upgrade-4.1.0.sql 对存量行的口径一致）
- **AggregateExecutor filter 缺省语义**：无 filter = 无过滤全量统计（原 `evaluate(null)=false`
  使无过滤特征的聚合恒 -1）
- **ModelServiceImpl.featureMapper 漏注入注解**（v4.1 新增字段）：copy/delete 模型路径 NPE
- **upgrade-4.1.0.sql**：`engine_model_conf_param` 列名 `EXPRESSION` → `expressions`（真实迁移演练捕获）
- **verify-chain.sh**：决策断言对齐 v4.1 `strategies` 契约

### Removed
- `StrategyApiController` 两个 @Deprecated 变量树端点（`/strategy/feature/columns`、
  `/strategy/abstraction/columns`）——前端已切换 `/feature/columns`

### Changed
- **内置官方模板包重导出为 formatVersion 2.0**（features/strategies 信封，脚本前缀已改写），
  catalog stats 键 `abstractions` → `features`、minRadarVersion 4.1.0——模板示范样本与新格式一致
- docs/architecture.md 对齐 v4.1 两阶段特征管线；指标描述/注释去旧术语（指标名不变）

### Verification
- 测试服务器真实迁移演练：备份 → upgrade-4.0.0 + 4.1.0 → 十步全链路绿（ENRICH 46/AGGREGATE 189 搬迁）
- 模板「导入 → build/enable → 事件频控递增 → 导出 v2.0 → 再导入」round-trip 全通
- 全库扫描确认无其他漏注入的 Mapper/Service 字段；L1/L2 回归绿

## [4.1.0] - 2026-11-28

破坏性版本：特征工程重构（[plan-v4.1](docs/plan-v4.1.md)、[升级指南](docs/upgrade-guide.md)）。
预处理（PreItem）与抽象（Abstraction）统一为**特征（Feature）**体系，首批四类型 + SDK 4.0。

### Added
- **特征执行器 SPI**：FeatureExecutor + FeatureExecutorRegistry（对齐 v4.0 策略范式），
  两阶段管线（ENTRY=ENRICH/DERIVED 落库前；ANALYSIS=AGGREGATE/RATIO 落库后），单特征异常隔离
- **插件加工 ENRICH**（原 PreItem）：支持链式（sourceFields 可引用前序特征，按 ORDER_NO 顺序）
- **统计聚合 AGGREGATE**（原 Abstraction）：AggregateFunction SPI 注册表（10 种迁移），
  过滤条件树经 ConditionEvaluator 后端解释（Groovy 脚本退役）；UI 放开全部 10 种聚合
- **衍生表达式 DERIVED**（新）：DerivedFunction SPI + 13 内置函数（算术/字符串/正则提取/映射表/空值兜底）
- **组合比率 RATIO**（新）：两特征组合运算（比率/差额），除零策略 ZERO/NULL
- **radar-plugin-api 4.0.0**：FeatureProcessor/@FeatureMeta/FeatureRequest（新增 features 链式视图）/
  FeatureContext/FeatureResponse；PluginManager 双契约加载（v4 主 + v3 legacy 告警桥，v5 移除）；
  testkit 4.0.0；内置 8 插件与两示例工程全部迁移
- 特征定义变更走 engine_feature 保存即生效（radar_channel_feature 频道）
- L3 EngineFullChainTest 契约断言迁移 + e2e feature-crud.spec

### Changed
- **BREAKING｜特征统一**：engine_pre_item + engine_abstraction → engine_feature
  （TYPE/ORDER_NO/DEFINITION/OUTPUT），存量数据自动搬迁；管理端 API /preitem + /abstraction → /feature；
  Redis 频道合并 radar_channel_feature；Model.jsx Tab 5→4（特征工程）
- **BREAKING｜上下文键**：preItems + abstractions → **features**（引擎响应/ES 文档/Mongo 落库；
  Mongo 仍为 flatten 裸名）；列前缀 preItems./abstractions. → **features.**（升级 SQL 搬迁 +
  ConditionEvaluator alias 兼容）
- **BREAKING｜修复历史失配**：引擎响应/ES 决策键 activations → **strategies**
  （v4.0 写 activations 与报表/导出读 strategies 失配，本次统一为 strategies）
- 统计口径统一：全部聚合过滤 status='1'（v3.x 仅 COUNT）；AVERAGE/VARIANCE 空数据集不再异常（返回 0）

### 不变（兼容承诺）
- 策略包：formatVersion 升 2.0（features 统一信封），导入端**兼容 v4.0 包**（preItems/abstractions
  自动转换 + 策略 DEFINITION 旧列前缀 alias）；v4.1 导出的包不含 v4.0 兼容键（单向升级）
- 条件求值语义：ConditionEvaluator 对 v4.0 列前缀 alias 透明兼容
- 插件出访管控/失败隔离（__plugin_error__ 标记）、HTTP 工具、缓存契约不变

### Verification
- L1/L2：68 例全绿（新增 Feature SPI/求值器/比率/聚合注册表测试；种子脚本 Groovy4 兼容回归）
- 前端 npm run build 通过；testkit/samples 构建测试全过；L3 与 e2e CI 执行

## [4.0.0] - 2026-11-27

破坏性大版本：策略板块重构（[plan-v4.0](docs/plan-v4.0.md)、[升级指南](docs/upgrade-guide.md)）。
"激活器（Activation）"更名"策略（Strategy）"并类型化——README/docs 宣示的多策略类型自此落地实现。

### Added
- **策略类型执行器 SPI**（v4.0 核心）：`StrategyExecutor` + `StrategyExecutorRegistry`
  （范式对齐 PluginManager），引擎编排层按 `engine_strategy.TYPE` 分发、单策略异常隔离、
  扩展新类型零改动编排层
- **评分卡（SCORECARD）**：特征分箱加权求和（首个命中分箱生效 × 权重 + 初始分），阈值出决策；
  `ScoreCardExecutor` 后端解释执行，命中明细逐特征输出（feature_*）
- **决策树（DECISION_TREE）**：条件节点路径走查、叶节点直出决策（pass/review/reject + 分数 + 理由），
  命中明细记录访问路径（node_*）；环防护（步数上限）与脏数据校验（重复 id/悬空分支/非法叶决策）
- **后端条件求值器 `ConditionEvaluator`**：直接解释 ruleDefinition 同构 JSON（PDCT/SMPL +
  20 个操作符，语义与前端 Groovy 编译器逐条对齐），不再依赖前端生成脚本；为后续规则集后端化解析铺路
- **策略定义变更历史**：`engine_strategy_history` 评分卡/决策树保存快照（操作人/类型/定义），
  `GET /strategy/history/{id}` 查询 + 编辑器「变更历史」弹窗
- **transaction-risk 官方模板升级**：新增交易风险评分卡（3 特征 9 分箱）与交易准入决策树（7 节点），
  三种策略类型同模板可验
- 策略级指标 `radar_strategy_executions_total{type,result}`（原有 `radar_rule_hits_total`/
  `radar_strategy_decision_total` 不变）
- L3 全链路 IT：模板导入 → 三种策略类型决策断言（`EngineFullChainTest.step4`）；
  e2e 新增 `strategy-types.spec.ts`（列表类型徽标/评分卡编辑保存/决策树渲染）

### Changed
- **BREAKING｜概念更名**：`engine_activation` → `engine_strategy`（列 `ACTIVATION_NAME` →
  `STRATEGY_NAME`）、`engine_rule.ACTIVATION_ID` → `STRATEGY_ID`，Java 类
  `Activation*` → `Strategy*`，管理端 API `/services/v1/activation` → `/services/v1/strategy`，
  前端路由/组件随迁——升级需执行 `sql/upgrade-4.0.0.sql` 并同步更换前端
- **BREAKING｜策略新增字段**：`engine_strategy` 新增 `TYPE`（存量默认 RULE_SET，行为不变）与
  `DEFINITION`（评分卡/决策树 JSON）
- 新增策略弹窗支持类型选择（默认规则集）；策略列表新增类型徽标；详情路由
  `#/strategyDetail/:modelId/:strategyId` 按类型分发（规则集界面不变）

### 不变（兼容承诺）
- **引擎决策接口响应结构不变**：`activations`/`hitsDetail`/`abstractions`/`respTimes` 键名保持
  （Java 内部更名经 `@JsonProperty` 锚定），调用方与 ES 报表零改造
- **策略包 JSON 格式不变**：信封键 `activations`、条目键 `activationName`/`activationId` 保持
  （`@JsonProperty` 锚定），v3.x 导出的包可直接导入；新包新增条目字段 `type`/`definition`
  （旧引擎不识别，建议先升级引擎再互导），`formatVersion` 保持 `1.0`
- Redis pub/sub 通道、决策三段阈值语义、规则集执行逻辑（原样抽取为 `RuleSetExecutor`）不变

### Verification
- L1/L2：`mvn test` 60 测试全绿（新增 ConditionEvaluatorTest 11 例 + ScoreCardExecutorTest 6 例 +
  DecisionTreeExecutorTest 6 例；92 种子脚本 Groovy4 兼容回归）
- 前端 `npm run build` 通过；e2e 与 L3 需容器环境（CI 执行）
- 存量兼容：模板库/策略包/种子数据回归测试全绿（transaction-risk 模板含三种类型可解析导入）

## [3.5.1] - 2026-11-27

补丁版本：在线模板源首次真实点亮后回归发现的两个修复（官方托管文件已就绪于
`www.riskengine.cn/radar/templates/`）。

### Fixed
- **在线模板源默认地址改用 `www.riskengine.cn`**：裸域 `riskengine.cn` 未配置 DNS 解析
  无法直连（2026-11-27 实测确认，官方托管文件位于 www 站点）；`sys.conf.template-source-url`
  覆盖行为不变，置空禁用行为不变
- **远程模板条目 stats 恒空**：`statsOfRemote` 为空桩且在合并时覆盖 catalog 声明值，
  改为由 `parseCatalog` 解析 catalog stats、`toInfo` 携带——在线源连接后模板库卡片的
  规则/抽象/字段统计恢复正常

### Verification
- 官方托管四文件实测 HTTP 200 且字节数与仓库一致（UTF-8 无损）
- 测试服务器模板库 API：`sourceStatus=CONNECTED`，三模板 REMOTE 覆盖、stats 与 catalog 一致
  （5/13/9、6/8/9、9/14/9）；十步全链路 verify-chain 绿；health UP、启动日志零 ERROR

## [3.5.0] - 2026-11-23

生态内容补强版本（roadmap P2-9，[plan-v3.5](docs/plan-v3.5.md)）：官方种子插件三件套（纯内容，
零引擎改动、SDK 不发版）+ Playwright E2E 覆盖追平 v3.1~v3.4 功能面。

### Added
- **官方种子插件三件套**（samples/radar-plugin-demo 扩展，示例定位不进内置，零外呼零依赖）：
  `ID_CARD_VALIDATE` 身份证校验（GB 11643-1999 校验位 + 生日/性别/省份多列，15 位老号宽松/严格
  模式 options 下拉）、`USER_AGENT_PARSE` UA 解析（设备/OS/浏览器大类 + 微信·支付宝内嵌，
  零依赖自实现）、`BANK_CARD_CHECK` 银行卡校验（Luhn + 卡种粗判 + 主流银行前缀表）——
  三种实现姿势范本（纯算法/正则规则表/前缀映射表）
- 每插件 testkit 单测（正常/边界/严格模式抛异常/多列输出断言），测试数据全部为 GB 标准样例号
- **E2E 扩面**（e2e/tests/）：公共登录 helper（helpers.ts）+ 三个独立 spec——
  `plugin-admin`（插件管理页渲染/启停切换/复位持久化）、`model-package`（导出下载断言/导入弹窗）、
  `template-library`（模板库浏览/一键创建/列表 +1）——CI e2e.yml 零改动自动纳入

### Changed
- PLUGIN_REGISTRY 官方示例表按插件拆行 + 新增「插件开发到上架五分钟」指引；
  plugin-dev-guide 示例工程提及三件套

### Verification
- radar-plugin-demo 20/20 单测绿（新增 16：身份证校验位/严格模式/15 位老号、UA 三形态、
  Luhn/卡种/银行前缀/空格剥离）
- E2E spec 编译解析 9/9（4 文件）；全量 L1/L2 回归绿
- L3 红线/E2E 真环境随 CI 执行

## [3.4.0] - 2026-11-23

官方模板库版本（roadmap P2-7 拉伸项转正，[plan-v3.4](docs/plan-v3.4.md)）：官方场景策略包模板
随 jar 内置分发 + 在线模板源（riskengine.cn，可覆盖/禁用），管理端一键浏览、一键创建——
新用户装好即有完整可跑的场景策略，"十分钟可体验"断层闭环。

### Added
- **官方模板三件套**（resources/models/，账户盗用防护 / 营销反作弊 / 交易风控，
  规则 5/6/9 条、全部内置插件、零真实数据，名单仅结构种子）
- **模板库 API**：`GET /services/v1/model/templates`（内置+在线合并卡片列表，含来源徽标与
  在线源状态）、`POST /services/v1/model/templates/{key}/import`（按 key 加载 → validate →
  importPackage，复用普通导入校验链与整图事务）
- **在线模板源**：默认官方地址 riskengine.cn，`sys.conf.template-source-url` 可覆盖、置空禁用；
  3s 超时 + 60s 负缓存 + 失败降级仅内置，永不阻塞启动与事件链路；远程同名 key 覆盖内置（官方可在线修订）
- **管理端模板库**：模型列表页「模板库」弹窗——卡片（名称/场景/描述/规则·抽象·字段统计/来源徽标）、
  在线源状态、一键创建（label 预填）+ 告警回显（结果展示抽公共组件 ImportResultContent）
- L3 模板质量红线用例（TemplateRedLineTest）：逐模板 HTTP 黑盒——导入零告警 → 构建通过 →
  启用 → 造事件引擎出分，随 CI 常驻

### Verification
- L1 TemplateLibraryTest 5/5（内置 catalog 解析统计 / 在线源 mock 合并+远程覆盖 / 失败降级+负缓存 /
  置空禁用 / 坏包 parse 拒绝）；全量 L1/L2 回归绿
- L3 TemplateRedLineTest（Testcontainers 真库 HTTP 黑盒）随 CI 执行
- 前端 vite build 通过，产物内嵌 jar

## [3.3.0] - 2026-11-21

开源基建版本（roadmap P2-8，源自 2026-11-21 开源健康度盘点"三件事"）：依赖与安全自动扫描、文档站与
架构图、前端 E2E 冒烟。零业务代码改动（唯一后端触碰为登录验证码开关，默认行为不变）。
规划详见 [docs/plan-v3.3.md](docs/plan-v3.3.md)。

### Added
- **Dependabot**：maven / npm / github-actions 三生态周检，升级以 PR 提交
- **CodeQL**：Java 静态安全扫描（push master / PR / 每周复扫；首轮 report-only）
- **文档站**（VitePress，工程根即 docs/，仓库文档零拷贝上站）：GitHub Pages 自动部署（.github/workflows/docs.yml，
  首次启用需仓库 Settings→Pages 选 GitHub Actions）；新增 [docs/architecture.md](docs/architecture.md)
  （事件处理流/部署形态两张 mermaid 架构图）、[docs/operations.md](docs/operations.md)（运维手册首版：
  部署形态/升级/备份/监控/FAQ）、docs/index.md 文档导航
- **E2E 冒烟**（e2e/，Playwright）：五步链路（登录→新建模型→进入工作区→事件发布→报表可见），
  .github/workflows/e2e.yml（push master：构建 jar → compose 全套环境 → Playwright），
  失败自动上传 trace/截图——防 Cascader 白屏类回归
- 登录验证码开关 `sys.conf.captcha-enabled`（默认 true 不变；E2E/演示环境经
  `SYSCONF_CAPTCHAENABLED=false` 关闭，compose 已透传）

### Verification
- 文档站本地构建通过（VitePress + mermaid 渲染）
- 主工程 compile 通过；L1/L2 全量回归绿
- E2E 五步链路随 CI（GitHub 镜像仓）在真实 compose 环境执行

## [3.2.0] - 2026-11-21

策略包版本（roadmap P2-7）：模型配置全图文件化——一个 JSON 策略包带走字段/preItems/数据名单/抽象/激活/规则，
跨实例导入为新模型。环境迁移、备份归档、求助支持与策略分享的分发单元，与插件生态构成双护城河。
规划详见 [docs/plan-v3.2.md](docs/plan-v3.2.md)，格式与操作见 [docs/model-package.md](docs/model-package.md)。

### Added
- **策略包信封**（formatVersion 1.0）：model + fields/preItems/dataLists(+meta/records)/abstractions/activations/rules
  八个子集合；文件内保留原 ID 作图内引用键，导入手动整图重映射分配新 ID；
  `engine_model_conf(+param)` 为 ML 休眠特征配置（Estimator 零实现）不入包，随 P1-5 ML 重做再议
- **导出**：`GET /services/v1/model/export/{id}` JSON 附件下载（RFC 5987 中文文件名）；
  **导入**：`POST /services/v1/model/import`（multipart + 显示名称/商户码/模型名）→ 新模型（INIT，构建后生效）
- **导入校验报告**（告警不阻断）：未安装插件 key（事件执行时隔离跳过）、Groovy 预编译告警、
  名单记录超阈值提示（默认 10 万行可配）；结构错误（格式版本/反序列化）才拒绝
- **整图事务**：导入任一插入失败全回滚，无"半个模型"；冲突（商户码+显示名称）拒绝
- 管理端：模型列表行内「导出」、页头「导入模型」弹窗（文件+命名+告警列表回显）
- 配置项 `model.package.max-upload-size`（10MB）/ `model.package.record-warn-threshold`
- `docs/model-package.md`（格式说明/导入语义/典型场景/故障排查）

### Changed
- **copyModel 装配段抽至 ModelGraphAssembler**（与策略包导入共用同一份 ID 重映射逻辑，
  copy 语义不变并新增单事务保护）；映射关系 activationId/dataListId 维持插入后重映射模式

### Verification
- L1/L2 单测 32/32 全绿（新增策略包 6 个：round-trip/格式版本拒绝/缺插件告警/Groovy 告警/名单阈值）
- L3 集成测试 `ModelPackageIntegrationTest`（Testcontainers）：种子模型导出→往返→导入→图完整性/ID 重映射/冲突回滚断言，随 CI 全量执行
- copy 重构回归：既有全链路 L3（模板复制→构建→事件命中）随 CI 执行
- 前端 vite build 通过，产物内嵌 jar

## [3.1.0] - 2026-11-21

插件运营版本（roadmap P2-6）：v3.0 解决插件"接得进来"，本版解决"管不起来"——
管理端插件生命周期（上传/启停/删除，热重载）、HTTP 出访管控三模式、
radar-plugin-api 3.1.0 向后兼容演进（options/version/provider/testkit）、远程插件官方示例。
规划详见 [docs/plan-v3.1.md](docs/plan-v3.1.md)。无 Breaking Changes，3.0.0 编译的插件 jar 零改动兼容。

### Added
- **管理端插件生命周期**：「插件管理」页（#/plugins，顶栏入口）——上传 jar（校验链：zip 结构/SPI 声明/
  key 冲突/50MB 上限）、列表（版本/提供方/来源/jar 文件/执行统计快照）、启用禁用（持久化
  `engine_plugin_registry`，重启保持）、删除、手动重载；后端 `/services/v1/plugins` 系列端点（JWT 鉴权）
- **热重载**：外置插件上传/删除后默认整代热重载即时生效（loader 代际替换，旧加载器宽限 30s 关闭，
  in-flight 执行由失败隔离兜底）；`plugin.admin.hot-reload=false` 回退重启生效模式；
  `plugin.admin.reload-grace-ms` / `plugin.admin.max-jar-size` 可配
- **出访管控三模式**：`plugin.http.mode=deny-private`（默认，v3.0 行为）/ `allowlist`
  （`plugin.http.allowed-hosts` 精确/通配 `*.host`，内网服务须显式列入）/ `off`；
  拦截指标 `radar_plugin_http_blocked_total{plugin}` + warn 日志；
  v3.0 `plugin.http.deny-private-network=false` 兼容映射为 off
- **radar-plugin-api 3.1.0**（向后兼容追加）：`ParamDescriptor.options()` + `ParamOption`
  （管理端渲染下拉框，value 恒为字符串）；`@PluginMeta.version()/provider()` 插件元信息展示
- **radar-plugin-testkit** 测试工件（零依赖）：`PluginRequestBuilder` / `MockHttpTool`（桩响应+调用录制）/
  `RecordingCache` / `TestContexts`——插件单测无需引擎与真实网络
- **远程插件官方示例** `samples/radar-plugin-remote-demo`（EXCHANGE_RATE 汇率换算：remote 外呼、
  options 下拉、10 分钟缓存、多列输出、4 个 testkit 单测），与本地形态 demo 合称官方两件套
- `PLUGIN_REGISTRY.md` 社区插件索引（内置/官方示例/社区插件三类）
- sql 增量脚本 `sql/upgrade-3.1.0.sql`（engine_plugin_registry 建表；radar-init.sql 基线同步）

### Changed
- `/services/v1/common/plugins` 仅返回启用条目，新增 version/provider 字段
- preItem 新增/编辑弹窗：paramSchema 含 options 时渲染下拉框（label 展示、value 入库）
- 插件开发指南增补：testkit 单测模板、插件管理运营、出访管控章节（§7-§10）
- radar-plugin-demo 示例工程迁移 testkit 写法并升级 api 3.1.0

### Verification
- `radar-plugin-api`/`radar-plugin-testkit` install 通过；两示例工程 test 全绿（4+4）
- 主工程 L1/L2 单测 26/26 全绿（新增 9 个：出访管控三模式与拦截计数 6、注册表禁用/重载语义 3、
  插件执行隔离回归 3），BUILD SUCCESS
- 前端 vite build 通过并同步产物内嵌 jar（scripts/build-frontend.sh）
- 覆盖率门禁（BUNDLE/LINE ≥40%，ci profile 全量 L1/L2/L3，基线 46%）随 CI 执行

## [3.0.0] - 2026-11-15

生态大版本（roadmap P2-1/P2-4）：preItem 插件 SDK 化——插件从"主 jar 内置数组"重构为可独立开发、
外置分发、自动发现、失败隔离的生态接口。后端引擎语义兼容（存量模型/配置零改动），API 形态 major bump。
规划详见 [docs/plan-v3.0.md](docs/plan-v3.0.md)，开发指南见 [docs/plugin-dev-guide.md](docs/plugin-dev-guide.md)。

### Added
- **radar-plugin-api 契约模块**（独立工程，零第三方依赖）：`Plugin` + `@PluginMeta`（key 与类名解耦）、
  `ParamDescriptor` 参数 schema（管理端动态表单数据源）、`OutputColumn` 输出列声明、
  类型化 `PluginRequest/PluginResult`、`KeyValueCache` 进程内 TTL 缓存、
  `HttpTool`（强制超时 + 私网目标防护，缓解 url 配置类 SSRF）、`PluginException` 异常契约
- **外置插件 jar**：`plugins/` 目录启动扫描（SPI + 子优先类加载器隔离，compose 挂载
  `./plugins:/radar/plugins`），数据服务厂商自助接入；同 key 冲突先到先得并告警
- **执行加固**：插件失败隔离（默认：错误标记 + 指标，事件链路继续；`plugin.isolation=strict` 回旧行为）、
  `radar_plugin_executions_total{plugin,result}` / `radar_plugin_seconds{plugin}` 指标
  （缺失插件归并 unknown 标签防基数爆炸）
- `/services/v1/common/plugins` 返回完整元信息（paramSchema/outputMeta/source/remote），
  管理端 preItem 表单按 schema **动态渲染**——新插件上架前端零改动；响应列由 outputMeta 自动生成
- 示例插件工程 `samples/radar-plugin-demo`（敏感数据识别脱敏，4 单测绿，已在测试服务器实测 EXTERNAL 装载）
- 插件开发指南 `docs/plugin-dev-guide.md`（契约/运行语义/存量兼容/v2→v3 迁移对照）
- GitHub 镜像仓 Gitee→GitHub 每小时自动同步 workflow（.github/workflows/sync-gitee.yml），
  CI/GHCR/Release 随主仓推进自动执行

### Changed
- 8 个内置插件全量迁移 v3 契约（**类名=存量 key 不变，DB 配置零改动兼容**）：
  IP2LOCATION searcher 启动加载一次并复用（旧实现每请求重建读盘）+ 结果缓存 1h；
  GPS2LOCATION 硬编码第三方地址移入 `plugin.gps.url` 配置并改走引擎 HTTP 工具；
  MOBILE2LOCATION 删除永不执行的失效百度 API 回填死代码；HTTP_UTIL url/reqType 进 schema、
  支持 `{字段名}` 占位符
- 4 处管理端调用方（抽象列/激活列/事件检索/ES 映射）迁移至 PluginEntry 统一元信息视图

### Removed
- V1 `PluginService`/`PluginServiceImpl`（2019 版方法级 API，v2.0 起已停用）及其残留注入字段

### Breaking Changes
- 插件开发 API 变化：新增插件请实现 v3 `Plugin` 接口（v2 `PluginServiceV2` 仍被适配兼容，
  计划随生态迁移逐步下线）
- 存量 preItem DB 配置零改动兼容；`plugin.isolation` 默认 isolated（插件失败不再拖垮整笔事件，
  需要旧行为设为 strict）

### Verification
- L1/L2 `mvn test` 17/17 绿（含新增 PluginIsolationTest 3 用例：隔离/strict/标签基数）
- 测试服务器（v3.0 正式件）实测：`plugins/` 外置示例 jar 重启装载为 EXTERNAL、
  `/common/plugins` 元信息完整、十步全链路验证通过（规则命中 reject/120）
- 示例插件单测 4/4 绿；前端 vite build 通过

## [2.4.1] - 2026-11-15

### Removed
- **机器学习配置页面**：模型工作区『机器学习配置』Tab 与 `/modelConfig/:id` 路由下线
  （与 Estimator 接口保留零实现、ML 重接暂缓的既定决策保持一致，UI 先行下线；
  后端 `/modelConfig` 端点未动，将来重接时恢复即可）。顺带清理无路由死代码
  `frontend/src/component/config/LearningConfig.jsx`（2022 版起即未接线）

## [2.4.0] - 2026-11-14

前端现代化版本（roadmap P1-7）：管理端前端源码入仓并完成 2022 → 2026 工具链迁移，后端零改动（v2.3 存储演进暂缓顺延，版本号保留）。
规划详见 [docs/plan-v2.4.md](docs/plan-v2.4.md)。

### Added
- **前端源码入仓**：radar-web（gitee.com/freshday/radar-web，2022-08 封存）经 git subtree 合入 `frontend/`，
  构建产物提交于 `src/main/resources/static/` 内嵌 jar，部署拓扑零变化（Dockerfile/compose 无 node 阶段）
- `scripts/build-frontend.sh`：npm ci → vite build → 同步 static/（保留 images/ res/）
- CI：Node 22 + 前端构建 + **产物同步校验**（`git diff --exit-code`，改前端不重建会挂）；
  release workflow 打包前重建兜底
- vite dev 代理目标支持 `RADAR_API_TARGET` 环境变量覆盖（联调非本机后端）
- `frontend/README.md`：开发/构建/迁移约定说明

### Changed
- **构建链**：webpack 4 + babel 7 + node-sass → **Vite 6**（Node 22；node-sass/IE8 兼容件/yarn.lock 全删）
- **技术栈**：React 16.8 → **18.3**、antd 3.16 → **5**、react-router 3 → **7**、echarts 3 → **5**、moment → **dayjs**
- **URL 与行为兼容**（2022 版基线逐页比对）：
  - hash 路由扁平 URL 原样保留（`#/field/:id`、`#/event`、`#/ruleid/...`）；
    rr3 嵌套绝对 path 结构以 Index/Model/Report 三层 pathless layout route 等价重建
  - 49 个 class 组件原样保留（React 18 兼容），不 hooks 化、不引 TypeScript、UI 不改版
  - 旧生命周期迁移（React 17+ 移除 `componentWillReceiveProps/WillMount` → `componentDidUpdate`）
  - antd 5 适配：`visible→open`、具名图标、Select `options`、Menu/Breadcrumb `items`、
    `Form.create→Form.useForm`、`ConfigProvider locale=zhCN`（antd5 默认 en_US）

### Fixed
- **CRUD 尾斜杠 400（v2.2.0 及之前已存在的老 bug，冒烟实测发现）**：
  老前端 CRUD URL 带尾斜杠（`/model/`、`/field/` 等），Spring 6 取消尾斜杠匹配后落到静态资源处理器报 400
  ——即旧前端在 Boot 3 后端上"新建模型（非模板）/删除模型/各实体 PUT"本来就是坏的。
  fetchUtil 统一剥离尾斜杠修复，真实后端实测新建/删除模型通过
- Login 未 import `Modal` 即调用 `Modal.error` 的潜在空引用（原 2022 代码隐患）

### Breaking Changes
- 前端构建需要 Node 22+（仅开发者；使用者产物已内嵌 jar，无感知）
- 对后端与部署零改动；浏览器基线升为现代常青浏览器（放弃 IE）

### Verification
- `npm run build` 产物 2.5M（对照旧 webpack 产物 3.4M）；CI 产物同步校验通过
- dev 代理直连测试服务器 v2.2.0 真实后端实测：注册（绕验证码）→ 登录 → 新建模型 →
  删除模型 → 创建必备字段（9 控件大表单）→ 字段/策略/抽象/名单/预处理/报表三页/配置中心/模型配置
  **九页走查全过**，数据真实落库
- 后端 L1/L2 `mvn test` 14/14 全绿（92 个种子脚本回归通过），零后端改动

## [2.2.0] - 2026-11-14

专业度版本（roadmap P1-1/P1-2）：JDK 21 + 虚拟线程、可观测体系、测试服务器部署流水线。
规划详见 [docs/plan-v2.2.md](docs/plan-v2.2.md)。

### Added
- **可观测体系**：Micrometer + Prometheus（`/actuator/prometheus`）+ Grafana 看板
  （compose `--profile monitoring` 一键起）；业务指标五类：事件吞吐、引擎六阶段耗时
  P50/P95/P99、激活决策分布、规则命中、Groovy 编译计数/耗时（标签纪律：不含 modelGuid 高基数维度）
- **部署流水线脚本**：`scripts/deploy-test.sh`（本地构建→scp→compose 起）、
  `scripts/server-bootstrap.sh`（Docker/JDK21/Maven/swap 初始化）、
  `scripts/verify-chain.sh`（部署后十步全链路验证）
- jacoco 覆盖率机制：`mvn verify` 出报告 + CI artifact；L3 全量行覆盖基线 **45.7%**（门禁阈值待定线）
- 压测框架：三组对照方法（A:17+关 / B:21+关 / C:21+开）+ JMeter 场景 `docs/benchmark/uploadInfo.jmx`，
  实跑数据待专用环境（见 [docs/benchmark-v2.2.md](docs/benchmark-v2.2.md)）

### Changed
- **JDK 17 → 21**（LTS）：pom / Dockerfile（temurin:21-jre）/ CI 三处一致；README/CONTRIBUTING 同步
- **虚拟线程默认开启**（`spring.threads.virtual.enabled=true`，需 JDK 21+）；开关去留待压测对照后定
- compose app 服务补 `build:` 声明，无 GHCR 访问环境可本地构建镜像

### Fixed
- `env.CI` 激活 ci profile 时 local(activeByDefault) 失效，资源过滤留下 `@profileActive@` 原始占位符
  导致 YAML 解析失败——pom 补项目级默认值（测试服务器 L3 实测暴露）
- 集成测试四件套改静态块显式启动：Spring 上下文先于 @Testcontainers 扩展回调加载时容器未就绪
- **Druid starter 不支持 Boot `ConnectionDetails`**（`@ServiceConnection` 对 MySQL 无效）：
  测试四件套连接统一改 `@DynamicPropertySource` 显式注入
- 全链路验证脚本 guid 字段大小写、activations 响应层级、频次规则需双事件三处修正

### Breaking Changes
- **运行时要求 JDK 21+**（虚拟线程前置）
- 其他对应用透明；开发环境说明见 CONTRIBUTING.md

### Verification
- 云服务器（Ubuntu 24.04 / 2C4G / Docker）实测：十步全链路绿（第二事件命中 score=120→reject）、
  `/actuator/prometheus` 41 个业务指标序列、**L3 全量 `mvn verify` 41/41 绿**、
  compose 常驻栈恢复 UP；JDK 21 下本地 L1/L2 全绿

## [2.1.0] - 2026-11-14

工程基础版本（roadmap P0 全量落地）：测试体系、CI/CD、容器化一键环境、社区门面。
规划详见 [docs/plan-v2.1.md](docs/plan-v2.1.md)。

### Added
- **测试三层体系**：
  - L1 纯单测（GroovyScriptUtil 缓存/调用、激活器 pass/review/reject 阈值边界）
  - L2 种子脚本兼容性闸门：`sql/radar-init.sql` 全部 92 个 Groovy 脚本在 Groovy 4 下编译+执行 100% 自动回归
  - L3 Testcontainers 集成测试：MySQL/MongoDB/Redis/ES 四件套容器 + `EngineFullChainTest` 十步全链路（注册→登录→copy 模板→build→enable→事件上传→规则命中→getScore→报表→检索），复刻 v2.0 手工冒烟
- **CI/CD**（GitHub 镜像仓 Actions）：`ci.yml` push/PR 全量测试（env.CI 自动激活集成测试）；`release.yml` tag 触发构建 GHCR 镜像 + GitHub Release（说明取自 CHANGELOG）
- **容器化**：Dockerfile（temurin 17-jre，无 node 阶段）+ docker-compose 一键环境（四件套 healthcheck + 种子数据自动导入 + `--profile app` 启动应用）
- 社区门面：CONTRIBUTING.md、issue 模板（bug/feature）、README_en 重写至 v2.0 技术栈

### Changed
- SQL 合并为 **v2.0.0 全量基线单文件** `sql/radar-init.sql`（由 MySQL 8.0 真实迁移导出并回灌验证，删除原 2019 基线 + 1.0.6/1.0.7/1.0.8 增量三文件，数据内容不变）
- 激活器阈值决策抽取为 `AntiFraudEngineImpl.riskLevel()`（行为不变，可单测）
- 中文 README 快速开始补 docker compose 方式与测试分层说明

### Fixed
- roadmap 中发布不规范表述修正（历史 tag 止于 v1.0.8）

### Breaking Changes
- 无（对应用透明；开发流程变化见 CONTRIBUTING.md：本地无 Docker 时集成测试自动跳过，CI 全量执行）

### Verification
- 本地 `mvn test` 14/14 全绿（L1+L2）；L3 容器链路由 CI 首跑验收
- 合并 SQL 经 MySQL 8.0 真实迁移 + 回灌双重验证（6 模型/35 规则/57 抽象/2 用户，中文完好）

## [2.0.0] - 2026-11-14

架构升级大版本：Java 17 + Spring Boot 3.5，8 模块合并为单模块单体应用。
详见 [docs/upgrade-plan-java17-boot3.md](docs/upgrade-plan-java17-boot3.md)，后续规划见 [docs/roadmap.md](docs/roadmap.md)。

### Added
- 技术演进 roadmap（docs/roadmap.md）：P0 工程基础 / P1 引擎竞争力 / P2 生态护城河
- CHANGELOG 发布规范（本文件）

### Changed
- Java 8 → **17**，Spring Boot 2.2.5 → **3.5.16**
- 8 个 Maven 模块合并为**单模块单体应用**：一个 jar 同时提供管理端与引擎端 API（默认端口 6580）
- 移除 dal 转发层：service 直接注入 Mapper；MapStruct、@Cacheable、Query/PageResult 保留并平移至 service
- 持久层：tk.mybatis + PageHelper → **MyBatis-Plus 3.5.x**（boot3 starter），分页由 selectPage 实现
- 依赖替换：fastjson → **fastjson2 2.0.66**、springfox → **springdoc-openapi**（API 文档路径 /swagger-ui/index.html，分组 admin / engine）、jjwt → **0.12.x**、Groovy → **4.0.x**、ES client → **7.17.x**、easyexcel → **4.x**、druid → **boot3 starter**
- samples/radar-kafka-demo 同步升级（Java 17 + Boot 3.5.16 + fastjson2），并移除未使用的 mysql / guava 依赖

### Removed
- TensorFlow DNN（TensorDnnEstimator）暂时移除；`Estimator` 接口与注册容器保留，重接方案（ONNX）见 roadmap P1-5

### Fixed
- EstimatorContainer 在零 Estimator 实现时（TF 移除后）数组注入导致启动失败，改为 `@Autowired(required=false)`（665790b）

### Breaking Changes
- 运行时要求 **JDK 17+**，Maven 构建配置见 `.mvn/settings.xml`
- 部署形态变化：原 admin / engine 双服务 → 单体 jar（端口 6580，管理端 UI、swagger、engine API 同端口）
- 移除的旧依赖（tk.mybatis / PageHelper / fastjson 1.x / springfox / TF）不再提供，二开代码迁移对照见 upgrade-plan 附录 A
- fastjson2 行为差异（autoType 默认关闭、日期格式）需在业务回归中关注

### Verification
- 全链路冒烟回归通过：注册/登录 → 模板 copy → build → enable → 事件上传 → 规则命中 → ES/Mongo 落库 → getScore → 报表/检索；管理端 CRUD、swagger、静态前端均正常
- **115 个种子 Groovy 脚本（2.4 时代）在 Groovy 4.0.33 下编译 + 执行 100% 通过**
