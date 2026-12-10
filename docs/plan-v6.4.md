# Radar v6.4 实施方案：多语言支持（i18n）

> 状态：**已实施完成**（2026-12-10，随 v6.4.0 发布）——T1 基建 + T2 前端迁移（六批并行）+ T3 后端消息同日收口；
> 实测修复 ScenarioList 形参遮蔽白屏与报表 signal 英文显示；遗留（插件元数据 desc/AI 渲染器/Docs Site 英文化）记 roadmap。
> 原始立项背景：2026-12-10 拍板（见第 2 节），前置中文标准术语表 v1（beccc76/097bd81）。

## 1. 背景与定位

开源版面向国际传播，管理端 UI 需要英文支持。本方案基于 2026-12-10 调研实证：

**前端**：66/73 个 jsx 含中文，约 9,600 中文字符（估 2,500~3,000 条文案）；类组件为主；
入口 `index.jsx` 已有 `ConfigProvider locale={zhCN}` 单点（antd5 默认 en_US，v2.2.0 现代化
时显式切回中文）；无任何 i18n 基建。

**后端**：全仓 java 中文约 2.2 万字符，**绝大部分在注释**（给二开者的说明，不属 i18n 范畴）；
真正面向 UI 的消息仅约 100 条（`setMsg` 51 处 + 异常消息 52 处，去重后 ~90-100 条），集中在
十余个 Controller（数据名单导入/事件查询/插件上传等）。日志中文仅 11 处，不迁移。

**术语**：中文标准术语表 v1 已落地（2026-12-10，commit beccc76/097bd81）——场景/字段/特征
（插件加工·衍生表达式·统计聚合·组合比率·算法模型）/策略（规则集·评分卡·决策树·决策表·
名单匹配）/规则/名单（黑/白，预留灰）/事件/插件/数据看板/统计报表。术语先定后翻，
i18n 以此为基准。

**范围（2026-12-10 拍板）**：前端 UI 文案 + 后端面向 UI 的消息；**注释与日志明确排除**。

**工作量估计**：T1 基建约 1 人日、T2 前端迁移约 3~5 人日、T3 后端消息约 1 人日，合计 6~8 人日。

## 2. 技术决策（已确认，2026-12-10 拍板）

| 决策点 | 结论 | 理由 |
|--------|------|------|
| 前端框架 | **react-i18next**（i18next + react-i18next），零其他依赖 | React 事实标准；key 缺失回落中文原文，天然支持渐进迁移（不会半乱码）；类组件官方 HOC |
| 资源组织 | `frontend/src/locales/{module}.zh.json / .en.json`，按模块拆 namespace（common/report/strategy/feature/field/scenario/datalist/plugin/ai） | 迁移可按模块分批验收；社区贡献翻译按文件认领 |
| 语言状态 | localStorage `radar-lang`；**默认中文，不跟随浏览器**（显式切换） | 国内社区为主；避免浏览器语言意外改变文案 |
| 切换入口 | 顶栏 GlobalOutlined Dropdown（中文/English）+ 登录页各一处 | 已拍板：都放 |
| antd/dayjs 联动 | `ConfigProvider locale`（zhCN/enUS）+ `dayjs.locale()`，入口单点接线 | 组件库文案（分页/日期/空态）零成本跟随 |
| 类组件范式 | `withTranslation()` 包**最内层**（withParams/withOutletCtx 等外层）；render 内 `const { t } = this.props` | 全站 67 文件统一，T1 示范立范式 |
| 后端方案 | Spring `MessageSource` + `messages_zh.properties / messages_en.properties`；Locale 由前端请求头 **`X-Lang` 显式传递**（不走 Accept-Language），缺省 zh | ~100 条消息标准做法；显式传递与前端语言状态严格一致 |
| 翻译生产 | 机器翻译初稿 + 人工校对；英文术语以术语表 v1 对应（Scenario/Rule/Feature/Strategy/Data List/Event/Plugin/Dashboard） | 已拍板 |
| 版本节奏 | **v6.4 = T1 基建 + T2 前端迁移 + T3 后端消息**；T3 在 T2 完成后单独排期实施 | 单人带宽可持续；T1 独立可上线（默认中文零视觉变化） |

## 3. T1：基建（约 1 天）

- 依赖：`i18next` + `react-i18next`（仅此两个，延续零依赖美学）；
- `src/i18n/index.js`：init（`fallbackLng: 'zh'`、localStorage 读取、namespace 懒加载或全量
  打包——文案总量 ~100KB 内全量打包即可）；
- locales 骨架：`common.zh.json` 起步，zh 文案由 i18next-scanner 从现有组件提取生成占位；
- 入口接线：`index.jsx` 导入 i18n init；`ConfigProvider locale` 由语言状态驱动（zhCN/enUS），
  `dayjs.locale()` 同步（zh-cn/en）；
- 切换入口：`Index.jsx` 顶栏 GlobalOutlined Dropdown（中文/English，当前语言高亮）+
  `Login.jsx` 一处；切换 = `i18next.changeLanguage()` + localStorage + React 重渲染
  （语言状态在 React 顶层 state 或 i18next 事件订阅，antd locale 随动）；
- **示范迁移：dashboard.jsx（数据看板页）全链路**——未配置引导卡片/表单/提示全部走 `t()`，
  验证"切英文→页面全英文、切回中文→与现状一致"；确立类组件迁移范式（import 位置/HOC 嵌套
  顺序/`this.props.t` 用法/key 命名）供 T2 照抄；
- key 命名：`{module}.{位置}.{语义}`（如 `report.menu.event`、`dashboard.guide.title`）。

**红线**：默认中文时视觉与 v6.3.0 完全一致；不动引擎主链路与后端任何代码。

## 4. T2：前端文案迁移（约 3~5 天）

按模块分批，**每批 = 迁移 + vite build + 该模块冒烟 + 中文残留清单 diff（归零为准）**：

| 批 | 模块 | 文件（约） |
|----|------|-----------|
| 1 | common/框架 | Index、Login、NotFound/Welcome、router 内联文案 |
| 2 | report 七件 | ListEvent、RuleGraph、ListRule、DashBoard、RulesHealthCheck、AnomalyAnalysis、DistributionWatch、ExportField |
| 3 | strategy | StrategyList、RuleList、Rule、StrategyDetail、四类编辑器、HistoryRecord* |
| 4 | feature/field | FeatureList 及 modal、Field 及 modal |
| 5 | scenario | ScenarioList、Scenario、modal（含 TemplateLibrary） |
| 6 | datalist | Datalist、DatalistRecord、modal 四件 |
| 7 | plugin/ai/config | PluginManagement、AiSetting、AiDraftModal、AiExplainModal、ConfigCenter |

- 动态拼接文案重构为插值：`'最大导入不能超过'+n+'条'` → `t('datalist.import.max', {n})`
  （占全部文案 10~20%，是 T2 唯一需要动脑的部分）；
- 英文复数走 i18next 内置 plural（少量数字相关文案）；
- 每批的中文 key 由 i18next-scanner 半自动提取，人工命名修正。

## 5. T3：后端消息（约 1 天，T2 完成后单独排期）

- `MessageSource` bean + `src/main/resources/messages_zh.properties / messages_en.properties`；
- ~100 处 `setMsg("中文")` / `throw new XxxException("中文")` 换
  `messageSource.getMessage("admin.import.max", new Object[]{n}, locale)`；
  带参数消息用占位符（样例：数据名单导入上限）；
- Locale 解析：自定义 HandlerInterceptor 或直接在 Controller 基础设施读请求头 `X-Lang`
  （前端 FetchUtil 统一附带，值来自语言状态；缺省 zh）；
- L1 单测：MessageSource 装载 + 关键 key（zh/en 双语）断言；
- 红线：日志文案不迁移；异常消息仅限会冒泡到管理端 UI 的（引擎侧内部异常保持现状）。

## 6. 验收标准

1. `mvn test` 全绿、vite build 绿、CI 三 workflow 全绿；
2. T1 后：切英文 → 数据看板页全英文，其余页面中文回落（key 缺失机制），切回中文与 v6.3.0
   视觉一致；antd 组件库文案（分页/日期选择/空态）随语言切换；
3. T2 后：切英文 → 全站 UI 无中文残留（残留清单 = 0，以 scanner diff 为准）；
4. T3 后：英文模式下接口 `CommonResult.msg` 为英文；
5. 默认中文（未切换）行为与 v6.3.0 完全一致（零视觉变化、零行为变化）；
6. 文档收口：CHANGELOG（v6.4.0）、README 特性清单补「多语言 UI」、roadmap P2 状态同步；
7. 红线复核：引擎主链路零改动；后端仅 Controller 层消息与新增 properties 文件。

## 7. 风险与对策

| 风险 | 对策 |
|------|------|
| 类组件 HOC 三层嵌套（withParams/withOutletCtx/withTranslation）顺序错 | 统一约定 withTranslation 包最内层；T1 示范立范式，T2 照抄 |
| 编辑锚点失误（2026-12-10 updateDashboardUrl 白屏教训：类属性误插方法体，构建期不报运行时才崩） | 类属性插入一律核对类体顶层缩进；每批迁移后 grep 同级缩进核对 |
| 动态拼接文案漏改（运行时才发现） | scanner 提取后中文残留清单归零；可选：CI 加「UI 中文残留检查」步（扫描 locales 覆盖率），视 T2 情况决定是否启用 |
| 术语英文不一致 | 术语表 v1 中文定稿 → 英文对照表（Scenario/Rule/Feature/Strategy/Data List/Event/Plugin/Dashboard/Abstract Feature 等）随 T2 首批一起定稿 |
| 英文文案变长挤爆布局 | 少数按钮/标签预留宽度，每批冒烟目测；不做全局布局改造 |
| 半英文过渡状态 | key 缺失回落中文机制保证任意中间态可发布；T2 分批上线 |

## 8. 后续展望（不在 v6.4）

- README 增翻译贡献指引（locales 目录按模块认领），社区驱动的多语言扩展（日/韩/西等）；
- Docs Site（VitePress 文档站）英文化——独立评估（文档体量大，另有翻译成本），不随 v6.4；
- 邮件日报等 EE 侧多语言随 EE 节奏。
