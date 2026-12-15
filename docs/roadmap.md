# Radar 开源项目技术演进 Roadmap

> 版本：v2.8（2026-12-13：P2-10 插件敏感参数加密**暂缓**——用户拍板方案未定、想好后再排，v7.1 范围收敛为策略回测沙箱单项，见 [plan-v7.1.md](plan-v7.1.md)）。v2.7（2026-12-10：**P2-11 i18n 实施完成随 v6.4.0 发布**——前端 56 组件/后端 ~50 消息全量迁移，默认中文零视觉变化；遗留：插件元数据 desc、AI 渲染器、Docs Site 英文化独立评估）。v2.6（2026-12-10：**新立项 P2-11 多语言支持 i18n → v6.4**（react-i18next + 按模块 locales + Spring MessageSource；范围=前端 UI 文案+后端 ~100 条 UI 消息，注释/日志排除；中文标准术语表 v1 同日落地为翻译基准），见 [plan-v6.4.md](plan-v6.4.md)）。v2.5（2026-12-09：P2 生态商业化通道开启——PLUGIN_REGISTRY 新增商业插件分区（模式=连接器开源免费收录 + 供应商 API 服务按量收费，平台中立不抽成不托管不排他）+ 供应商入驻指南 docs/vendor-guide.md + 投稿模板商业模式字段；**新立项 P2-10 插件敏感参数加密**（第三方 API Key 等敏感 args AES-GCM 密文落库，复用 radar_channel_aiconfig 模式，随下个功能版本））。v2.4（2026-12-01：新增 P3 AI 能力立项 v6.0/v6.1——企业版「AI 风控助手」五模块开源版切分，三项拍板：NL 起草规则简化版进开源（v6.1）、LLM 仅 OpenAI 兼容协议 BYOK、每日邮件/回放/归因闭环归企业版；v6.0 = AI 基座 + 决策解释 + 规则健康巡检，见 [plan-v6.0.md](plan-v6.0.md)）。v2.3（2026-12-01：P2-2 Groovy 沙箱作废——Groovy 通路已随 v5.3.0 全仓退役，沙箱失去主体，SecureASTCustomizer/受限 DSL 预案一并作废；P2-3 多租户仍挂起，不再依赖 P2-2）。v2.2（2026-12-01：P1-4 事件存储演进挂起（聚合优化后暂无紧迫性）——P1 列表就此全部收口（完成/放弃/挂起），当前无开放的中期立项。v2.1（2026-12-01：P1-6 分离部署放弃（不想增加部署成本）；P1-1/P1-2 补记 v2.2.0 已完成状态。v2.0（2026-12-01：P1-5 ML 评分轻量级路线落地（MODEL 特征类型 + 插件委托），ML 遗留栈（Estimator/ModelConf 两表/adaptation）随 v5.4.0 整体退役，P1-5 就此收口。v1.9（2026-11-28：场景化更名立项 v5.0（model→scenario，彻底断历史包袱：无迁移 SQL/无兼容双读/无旧包导入，只留全新安装），原 v4.2 内容顺延 v5.1。v1.8（2026-11-28：策略类型补全 + v4 收口立项 v4.2（决策表/名单匹配/列改名/死代码清理）。v1.7（2026-11-23：P2-7 模板库 v3.4 实施完成标记。v1.6（2026-11-23：生态内容补强立项 v3.5（新增 P2-9）。v1.5（2026-11-23：官方模板库立项 v3.4（P2-7 拉伸项转正）。v1.4（2026-11-21：开源健康度盘点——新增 P2-7 模型导入导出立项 v3.2、P2-8 开源基建三件事立项 v3.3。v1.3 2026-11-21：新增 P2-6 插件生态深化并立项 v3.1。v1.2 2026-11-20：P2-2/P2-3 挂起——开源版暂不考虑 SaaS 化能力；新增 P2-5 SDK 发布 Maven Central。v1.1 2026-11-14：新增 P1-7 前端现代化，v2.3 存储演进暂缓顺延为 v2.4；v1.0 初稿）
> 范围：v2.0（Java 17 + Spring Boot 3.5 单体）完成后的技术方向规划
> 状态：规划稿，优先级会随社区反馈调整
> 前置文档：[upgrade-plan-java17-boot3.md](upgrade-plan-java17-boot3.md)

---

## 1. 背景与现状

v2.0 已完成工程现代化：Java 17 + Spring Boot 3.5、8 模块合并单模块、dal 层移除、
持久层迁移 MyBatis-Plus，并全链路回归通过（含 115 个 2.4 时代 Groovy 脚本 100% 兼容验证）。

### 1.1 优势

- 技术栈现代，二开与维护成本低（单体架构，一个 jar 跑通全部）
- 规则引擎设计是核心差异化：Groovy 脚本实时生效 + 可视化编辑 + preItems 插件化数据接入
- 引擎向后兼容性扎实（2.4 时代种子脚本在 Groovy 4 下全部可用）

### 1.2 短板（v2.0 升级过程实测确认）

| # | 短板 | 事实依据 |
|---|------|----------|
| 1 | 测试几乎为零 | 219 个源文件仅 3 个测试类（CryptUtil/MapStruct/Plugin），引擎核心零覆盖，v2.0 回归靠手工冒烟 |
| 2 | 无 CI / 无 Docker | 仓库无 GitHub Actions、无 Dockerfile / docker-compose |
| 3 | 环境搭建门槛高 | "开箱即用"实际需要自装 MySQL / MongoDB / Redis / ES / Kafka 五件套 |
| 4 | 发布不规范 | CHANGELOG 缺失；历史 tag 止于 v1.0.8，此后未再打 tag（v2.0.0 起已恢复规范，见 CHANGELOG.md） |
| 5 | 英文门面失修 | README_en.md 仍描述 tk.mybatis / Swagger 旧栈 |
| 6 | 可观测性缺失 | "100ms 响应"卖点无指标背书，无 Micrometer / Prometheus 接入 |

## 2. P0：工程基础（近期，性价比最高）

开源项目的信誉之本，均不改动业务逻辑。

| # | 事项 | 说明 | 工作量估计 |
|---|------|------|-----------|
| P0-1 | 引擎核心单测 + Testcontainers 集成测试 | 覆盖三块命脉：Groovy 规则编译执行、抽象（abstraction）统计、激活（activation）阈值决策。v2.0 冒烟回归场景固化为自动化；2.4 种子脚本兼容性验证脚本改造为持续回归资产 | 3-5 人日 |
| P0-2 | GitHub Actions CI | GitHub 镜像仓启用 Actions：build + test + 推 Docker 镜像；Gitee 主仓手动同步。PR 设门禁 | 1 人日 |
| P0-3 | docker-compose 一键环境 | MySQL / Mongo / Redis / ES / Kafka 编排 + 应用镜像，`docker compose up` 直接跑通 demo。开源获客第一印象 | 1-2 人日 |
| P0-4 | 发布规范化 | v2.0 打 tag、编写 changelog、遵循 semver | 0.5 人日 |
| P0-5 | 社区门面修缮 | CONTRIBUTING.md、good first issue 标注、README_en.md 更新至 v2.0 技术栈 | 1 人日 |

## 3. P1：引擎核心竞争力（中期）

| # | 事项 | 说明 |
|---|------|------|
| P1-1 | 虚拟线程 | **已完成**（随 v2.2.0 落地，默认开启）：`spring.threads.virtual.enabled=true`；引擎为典型 IO 密集型（ES/Mongo/Redis 调用）。原"先压测后开启"预案未单独立项——默认开启后如有压测需求随 P1-4 调研一并做 |
| P1-2 | 可观测性 | **已完成**（随 v2.2.0 落地）：Micrometer + Prometheus 暴露事件 QPS、规则命中、引擎分阶段耗时、插件级指标（`/actuator/prometheus`），监控 compose profile 随附 Prometheus/Grafana 看板 |
| P1-3 | ES 8 升级 | **已实施完成**（2026-11-28，随 v5.2.0 发布）：服务端 7.17→8.18.8 + elasticsearch-java 客户端迁移，Testcontainers 全链路回归；升级路径见 [upgrade-guide](upgrade-guide.md) |
| P1-4 | 事件存储演进（调研） | **挂起**（2026-12-01 拍板：暂不考虑——hitsSort 类聚合经 v5.2.1 服务端聚合与 v5.2.3 单次 filter 聚合优化后已够用，无 ClickHouse 引入的紧迫性；将来报表量级上来或聚合语义复杂化时再评估） |
| P1-5 | ML 评分重接 | **已实施完成**（2026-12-01，随 v5.4.0 发布，轻量级路线）：第五类特征 **MODEL（模型评分）**——definition {plugin, args, sourceFields}（与 ENRICH 同构）经 PluginManager 委托评分插件（ONNX Runtime 推理插件/远程推理服务均可承载，零 core 侵入），分数落 `features.<featureName>`，五类策略统一引用；ML 遗留栈（Estimator/EstimatorContainer、engine_model_conf(+param) 两表、scenarioConfig API、adaptation 阶段与响应键、`sys.conf.machine-learning` 开关）整体退役。深度集成（core 内嵌 ONNX）不做——需要时以插件立项 |
| P1-6 | 引擎/管理端分离部署 profile | **放弃**（2026-12-01 拍板：不想增加部署成本——单体形态已覆盖需求，引擎端无状态可直接多副本水平扩展；Redis pub/sub 配置推送的解耦保留，将来若重启此项改造基础仍在） |
| P1-7 | 前端现代化（radar-web 复活） | 管理端前端源码（2022-08 封存：React 16.8/antd 3/webpack 4，现代 Node 无法安装）合入主仓 `frontend/`（git subtree），迁移 React 18.3 + antd 5 + Vite + router 7；class 组件保留不 hooks 化、UI 不改版；产物继续内嵌 jar。见 [plan-v2.4.md](plan-v2.4.md)（v2.4.0，v2.3 存储演进暂缓顺延） |

## 4. P2：生态与护城河（长期）

| # | 事项 | 说明 |
|---|------|------|
| P2-1 | preItems 插件 SDK 化 | **已完成**（v3.0.0）：radar-plugin-api 契约 + 示例工程 + 开发指南，插件外置 jar 加载与动态表单 |
| P2-2 | Groovy 沙箱 | **作废**（2026-12-01 拍板：Groovy 通路已随 v5.3.0 全仓退役——规则条件唯一载体改为条件树 JSON、由后端 ConditionEvaluator 求值，`groovy-all` 依赖移除，仓内不再有 Groovy 脚本的存储/编译/执行通路，沙箱失去主体；原 SecureASTCustomizer 白名单 / 受限 DSL 预案一并作废。此前状态：2026-11-20 挂起） |
| P2-3 | 多租户 / SaaS 化（调研） | **挂起**（2026-11-20：商业定位归企业版，开源版不做）。原"依赖 P2-2"已不成立——P2-2 于 2026-12-01 作废（Groovy 退役后仓内不再有脚本执行通路），重启时需重新评估隔离面 |
| P2-4 | GitHub 镜像自动同步 | **已完成**：Gitee 自带镜像功能自动推送 GitHub（比原定 Actions 方案更省维护），CI/Release 随 push 自动触发 |
| P2-5 | radar-plugin-api 发布 Maven Central | **已完成**（2026-11-20）：坐标迁移 `cn.riskengine`（riskengine.cn 反向域名，Central 命名空间硬要求，Java 包名不变），`cn.riskengine:radar-plugin-api:3.0.0` 上架（jar/sources/javadoc/GPG 签名全齐）；插件开发者一句依赖即可编译插件，生态采用路径闭环；tag 驱动自动发布接入 release.yml（幂等：版本已存在自动跳过） |
| P2-6 | 插件生态深化 | **已完成**（2026-11-21 实施完成，随 v3.1.0 发布）：管理端插件生命周期（上传/启停/删除，loader 代际热重载可回退）、HTTP 出访 allowlist 模式（v3.0 列后续项）、radar-plugin-api 3.1.0 向后兼容演进（paramSchema options、version/provider 元信息、testkit 工件）、远程插件官方示例、PLUGIN_REGISTRY 社区索引。见 [plan-v3.1.md](plan-v3.1.md) |
| P2-7 | 模型导入导出（策略包） | **已完成**（2026-11-21 实施完成，随 v3.2.0 发布）：模型配置全图文件化（JSON 策略包：字段/preItem/名单/抽象/激活/规则；engine_model_conf 为 ML 休眠配置不入包——该两表已随 v5.4 ML 遗留栈退役，MODEL 特征随 features 子集合入包）、导入校验报告（缺插件/名单行数；规则条件告警改 JSON 可解析校验随 v5.3）；（拉伸）官方模板库一键导入 → **已实施完成（2026-11-23，随 v3.4.0 发布，见下）**。模型文件化 = 环境迁移/求助支持/模板分发的分发单元，与插件生态构成双护城河（插件共享数据接入，模型包共享风控策略）。见 [plan-v3.2.md](plan-v3.2.md) |
| P2-8 | 开源基建三件事 | **已完成**（2026-11-21 实施完成，随 v3.3.0 发布）：Dependabot + CodeQL 自动依赖与安全扫描、VitePress 文档站 + mermaid 架构图 + 运维手册、Playwright 五步 E2E 冒烟（防白屏类回归）。零业务代码改动，约 5 人日。见 [plan-v3.3.md](plan-v3.3.md) |
| P2-9 | 生态内容补强 | **已实施完成**（2026-11-23，随 v3.5.0 发布）：官方种子插件三件套（ID_CARD_VALIDATE 身份证校验 / USER_AGENT_PARSE UA 解析 / BANK_CARD_CHECK 银行卡校验，扩展 radar-plugin-demo，零外呼零依赖，官方示例定位不进内置）+ Playwright E2E 扩面（插件管理页/策略包/模板库三个独立 spec，覆盖追平 v3.1~v3.4 功能面）。零引擎改动、SDK 不发版。见 [plan-v3.5.md](plan-v3.5.md) |
| P2-11 | 多语言支持 i18n | **已完成**（2026-12-10 实施完成，随 v6.4.0 发布）：管理端中/英一键切换（react-i18next + 九模块 locales + Spring MessageSource X-Lang 头），前端 56 组件约 880 key + 后端 UI 消息约 50 处，默认中文零视觉变化，key 缺失回落中文渐进补译；遗留：内置插件元数据 desc/参数名、AI 内容渲染器（中文语境生成）、Docs Site 英文化（独立评估）。见 [plan-v6.4.md](plan-v6.4.md) |
| P2-10 | 插件敏感参数加密 | **暂缓**（2026-12-13 拍板：方案未定，想好后再排；2026-12-09 随商业插件通道开启立项）：供应商商业插件（连接器开源 + API 服务收费）落地后，第三方 API Key 等敏感 args 落库需加密——AES-GCM 密文落库 + 插件管理页脱敏展示，是供应商入驻的信任基建；盘点纠偏：args 宿主实为 `engine_feature.DEFINITION`（非插件表），评审稿曾随 v7.1 起草后移出（feature/v7.1 分支 commit 0d1c5be 留档），重启时可直接取用。通道配套（零代码部分已落地）：PLUGIN_REGISTRY 商业插件分区 + [供应商入驻指南](vendor-guide.md) + 投稿模板商业模式字段 |

## 5. P3：AI 能力（v6.x）

企业版「AI 风控助手」五模块的开源版切分（2026-12-01 立项）。军规：AI 不碰生产（只出解释/
归因结论/草稿，人工拍板）、数值聚合引擎侧完成不让大模型算数、巡检引擎侧现算零 Token、
所有 LLM 调用按钮触发（未配置 AI 时零成本、行为与 v5.x 一致）。切分依据与工程方案见
[plan-v6.0.md](plan-v6.0.md)。

| # | 事项 | 说明 |
|---|------|------|
| P3-1 | AI 基座 + 决策解释 + 规则健康巡检 | **已实施完成**（2026-12-01，随 v6.0.0 发布）：LLM 接入仅 OpenAI 兼容协议（BYOK 自定义 baseUrl/apiKey/model，RestClient 手写 SSE 零新依赖，API Key AES-GCM 密文落库 + `radar_channel_aiconfig` 频道多副本热生效）；决策解释 = 风险详情弹窗一键 SSE 流式解读（原料：ES 决策上下文 + 命中规则条件树中文渲染 + 策略阈值 + 字段字典，敏感字段按 VALIDATE_TYPE 打码，上下文裁剪只送命中规则）；健康巡检三类体检项（僵尸规则/命中骤降/新规则未命中）filterCounts 引擎侧现算零 Token，报表新增「规则体检」Tab |
| P3-2 | 异因分析（应用内版） | **已实施完成**（2026-12-03，随 v6.1.0 发布）：报表新增「异因分析」Tab——逐策略决策分布 terms 聚合双窗对比（通过率/Δ通过率，零基数标无数据）+ Top 变化规则命中量 filterCounts 双窗（基线 ≥50 防小基数）+ AI 归因解读（材料封闭不下操作结论）；每日定时邮件日报归企业版（开源版无调度/邮件基建，刻意不引入） |
| P3-3 | 自然语言起草规则（简化版） | **已实施完成**（2026-12-03，随 v6.1.0 发布）：规则编辑器「AI 起草」——一句话 → LLM 结构化规则 JSON（fence 容错解析）→ 双闸门（条件树结构 + 操作符 ∈ ConditionOperator 20 枚举白名单 + 字段/特征/名单字典）→ 任一失败整体拒绝逐条展示 → 填充现有 Rule 表单人工编辑保存，LLM 输出无绕过人工保存的落库路径；企业版保留三重闸门（+用例回归）+ 近 7 天流量回放 + 归因注入修正闭环 |
| P3-4 | 特征分布监控（输入层上游预警） | **已实施完成**（2026-12-03，随 v6.2.0 发布）：报表新增「特征分布监控」Tab——枚举型 Top 占比突变 + 新增高频值（高基数主形态）、数值型均值/P95 漂移，terms/stats/percentiles 单请求多聚合双窗现算零 Token；监控清单随请求传入不落库（前端按场景记忆）；AI 解读可选（材料封闭）；[方案](plan-v6.2.md) |

## 6. 里程碑建议

```
v2.1（工程基础）   P0-1 ~ P0-5        —— 测试、CI、Docker、发布规范化（[已发布](plan-v2.1.md)）
v2.2（专业度）     P1-1、P1-2         —— JDK 21 + 虚拟线程、可观测性（[已发布](plan-v2.2.md)）
v2.3（存储演进）   P1-3、P1-4         —— ES 8、报表存储调研（**暂缓**：2026-11-14 决定优先 v2.4，版本号保留）
v2.4（前端现代化） P1-7               —— radar-web 复活：React 18 + antd 5 + Vite（[已发布](plan-v2.4.md)）
v3.0（生态）       P2-1、P2-4 →      —— 插件重构：radar-plugin-api SDK / 外置 jar 加载 / 执行加固 / 动态表单（[已发布](plan-v3.0.md)），附带镜像自动同步；收尾 P2-5 SDK 上架 Maven Central（2026-11-20 完成）。P2-3（多租户）2026-11-20 挂起——开源版暂不考虑 SaaS 化能力；P2-2（Groovy 沙箱）2026-12-01 作废——Groovy 已随 v5.3.0 退役
v3.1（插件运营）   P2-6              —— 插件生态深化：管理端生命周期（上传/启停/热重载）、出访 allowlist、SDK 3.1.0、远程示例与社区索引（[方案评审稿](plan-v3.1.md)）
v3.2（策略包）     P2-7              —— 模型导入导出：JSON 策略包 / 导入校验报告 / 整图事务（[方案](plan-v3.2.md)/[格式说明](scenario-package.md)，官方模板库列后续）
v3.3（开源基建）   P2-8              —— 三件事：Dependabot+CodeQL、VitePress 文档站+架构图（GitHub Pages）、Playwright 五步 E2E 冒烟（[方案](plan-v3.3.md)）
v3.4（模板库）      P2-7 拉伸         —— 官方策略包模板库：3 场景模板 + jar 内置分发 + 在线源（官方地址 riskengine.cn，可覆盖/禁用）+ 一键创建（[方案](plan-v3.4.md)，**已实施**）
v3.5（生态内容）    P2-9              —— 官方种子插件三件套（身份证/UA/银行卡）+ E2E 扩面（插件管理页/策略包/模板库）（[方案](plan-v3.5.md)）
v4.0（策略类型化）  —— 破坏性大版本：激活器更名策略（Strategy）+ 策略类型执行器 SPI + 评分卡/决策树落地 + 后端条件求值器（[方案](plan-v4.0.md)/[升级指南](upgrade-guide.md)，**已实施**）
v4.1（特征工程）    —— 破坏性版本：PreItem+抽象统一特征（Feature）四类型 + 聚合函数注册表 + 衍生/比率 + 插件 SDK 4.0（[方案](plan-v4.1.md)/[升级指南](upgrade-guide.md)，**已实施**）
v5.0（场景化更名）  —— 破坏性大版本：模型→场景（model→scenario）全量更名 + 策略包格式 3.0（信封键正名）+ Plugin v3 桥移除 + 删除历史升级脚本（彻底断包袱，只留全新安装；[方案](plan-v5.0.md)）
v5.1（策略补全）    —— 决策表/名单匹配两类型执行器 + 前端死代码清理 + CI JSX 引用扫描 + copy/导入路径测试补位（[方案](plan-v5.1.md)，原 v4.2 顺延；列改名折入 v5.0 基线）
v6.0（AI 助手一期） P3-1             —— AI 风控助手：LLM 基座（OpenAI 兼容 BYOK）+ 决策解释（SSE 流式）+ 规则健康巡检（零 Token）（[方案](plan-v6.0.md)，**已实施**）
v6.1（AI 助手二期） P3-2、P3-3       —— 异因分析应用内版 + 自然语言起草规则简化版（[方案](plan-v6.1.md)，**已实施**）
v6.2（AI 助手三期） P3-4             —— 特征分布监控：输入层上游预警（枚举占比突变/新增高频值 + 数值均值/P95 漂移，零 Token）（[方案](plan-v6.2.md)，**已实施**）
v6.4（多语言）     P2-11             —— 管理端 i18n：中/英一键切换（react-i18next + MessageSource X-Lang），默认中文零视觉变化（[方案](plan-v6.4.md)，**已实施**）
v7.1（策略回测）   —— 策略回测沙箱：副本即沙箱（copyScenario INIT 隔离）+ ES 物化特征只重放策略层 + 对照同源零写入零外呼（[方案](plan-v7.1.md)，**已实施**）
v7.2（性能基准）   —— 性能基准 v2：基准套件+正式报告（2C 同环境对照/回归基线，VT 决策位收口）+ 两重量级修复（VT 冷缓存死锁/聚合复合索引）（[方案](plan-v7.2.md)/[报告](benchmark.md)，**已实施**）
v7.3（统计范围）   —— 统计特征事件过滤：AGGREGATE「统计范围」条件（字段+操作符+值 AND，14 操作符白名单），与「计算条件」语义互补，复合索引前缀保留（[方案](plan-v7.3.md)，**已实施**）
v7.4（效果与韧性）  —— 标签回流 lite（syncLabel 推送处置真值 + 决策快照 + 模型/策略/规则三层精准率与误杀率「效果评估」Tab + 规则体检第 4 类「低效规则」）+ 决策降级（场景级 FAIL_CLOSED/FAIL_OPEN，degraded 标记可统计降级率，Redis 缓存写不失败请求）+ 安全卫生三件套（引擎端可选 service-token / AI 弱默认密钥收口 fail-fast / ES 保留期任务缺省关闭）+ Java/Go 决策 SDK（radar-sdk-java 零第三方依赖 / radar-sdk-go 标准库 only）+ 关联特征配方（Flyway 基建同版落地：schema 增量版本化，baseline 7.3.1，**已实施**）
v7.0（本地化+生态） —— 破坏性大版本：许可证变更（Radar 开源许可证 Radar-OSL-1.0：MulanPSL-2.0 打底 + 禁竞争性用途 + 前端品牌保留 + 内嵌 CLA，见 [LICENSE](../LICENSE)）+ AI 全面本地化（纯内网可用：/models 拉取/连接测试可读化/小模型 JSON 降级重试/出访 DEBUG 验证）+ radar-python-sdk（radar-sdk-py 决策调用客户端，PyPI）+ 官方模板库扩至 9（新增 6 行业场景：消费贷反欺诈/支付实时风控/营销活动反作弊/账户安全防护/电商交易风控/信用卡交易反欺诈，每模板附设计解说；jar 内置基线保持 3，新模板经官网在线源分发）；v7.1 起转「月度 minor + 季度 major」节奏（在册：v7.1 策略回测沙箱、v7.2 性能基准 v2；PMML/ONNX 待切分对齐后再排，v7.0 不碰）
```

## 7. 如果只做三件事

1. **docker-compose 一键起环境**（获客）
2. **引擎核心测试 + CI**（信任）
3. **可观测性指标**（专业度）

三件事均不触碰业务逻辑，但把项目从"能用的代码"推向"值得信赖的开源产品"。
