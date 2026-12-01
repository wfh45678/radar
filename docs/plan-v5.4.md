# Radar v5.4 实施方案：第五类特征 MODEL（模型评分）+ ML 遗留栈整体退役

> 状态：**已实施完成**（随 v5.4.0 发布，tag v5.4.0）。发布后测试环境部署实测暴露的
> 三处修复收口为 v5.4.1（见第 4 节）。本文档为方案存档。

## 1. 背景与定位

ML 评分自 v2.x 起休眠：Estimator 接口零实现（TF 版已删）、engine_model_conf(+param) 两表 +
两个 Controller 空转、`sys.conf.machine-learning` 开关恒 false、adaptation 阶段空转。
v4.1 特征执行器 SPI 已验证"加类型 = 加 Executor bean，编排层零改动"。

本次落地**轻量级路线**（roadmap P1-5 重写，用户拍板"换更加轻量级路线"）：

- 新增第五类特征 **FeatureType.MODEL（模型评分）**：定义 `{plugin, args, sourceFields}`
  （与 ENRICH 同构），经 PluginManager 委托模型评分插件（ONNX 推理插件/远程推理服务均可承载），
  分数直接落 `features.<featureName>`，五类策略经 `features.<name>` 统一引用；
- 整体退役 ML 遗留栈：Estimator/EstimatorContainer、ModelConf 两表 13 文件、adaptation 阶段、
  `adaptations` 响应键、machine-learning 开关；
- ONNX Runtime 深度集成不做——以插件形式按需接入（零 core 侵入）。

## 2. 技术决策（已确认）

| 决策点 | 结论 | 理由 |
|--------|------|------|
| MODEL 承载 | FeatureType.MODEL + ModelExecutor，归属 ANALYSIS 阶段 | definition 与 ENRICH 同构走插件委托；模型输入通常依赖聚合特征，编排层零改动 |
| 执行器骨架 | AbstractPluginExecutor 基类（自 EnrichExecutor 抽出） | 委托/隔离（isolated/strict）/指标埋点共享，子类只声明 type + label |
| 遗留栈 | 整体退役：Estimator/EstimatorContainer、ModelConf 13 文件 + 两表、scenarioConfig(+Param) API、adaptation 阶段与响应键、machine-learning 开关 | 删除面封闭（探索实证：ScenarioGraphAssembler/策略包/前端零引用） |
| BREAKING | 响应/ES 文档顶层 `adaptations` 键消失 | v2.x 休眠通路恒空对象，删除无数据影响 |
| 策略包 | MODEL 特征随 features 子集合入包（复用 engine_feature） | formatVersion 不变，无 DDL 变更 |
| ONNX | 不做深度集成，以插件承载按需立项 | 零 core 侵入；JNI 原生库须留主 classloader，不能打进外置插件 jar |

## 3. 验收标准（已达成）

1. `mvn test` 86 例全绿（81 存量 + ModelExecutorTest 5 例：委托产出/缺失隔离/异常隔离/strict/注册表分发）；
2. `grep` 零残留：Estimator/ModelConf/machine-learning/adaptation；
3. EngineFullChainTest step4 增 MODEL 特征端到端（SUBSTRING 顶替评分插件）；
4. 测试服务器 124.221.202.39 部署实测：十步冒烟全绿 + MODEL 特征端到端
   （`features.model_score=18`）；旧库 DDL 对齐基线（删 SCRIPTS 列与 model_conf 两表，备份先行）；
5. 文档收口：CHANGELOG / upgrade-guide v5.4 章节（含 BREAKING 对照 + ONNX 插件接入指引）/
   roadmap P1-5 完成标记 / architecture 管线图补 MODEL / scenario-package；
6. 前端：featureTypes.jsx MODEL 徽标（cyan/分析期）+ FeatureModal 编辑分支（与 ENRICH 同构）。

## 4. 发布后实测（v5.4.1 收口）

测试环境部署实测暴露三处缺陷，随 v5.4.1 修复（其中一处为 v5.3.0 遗留、CI 全红根因）：

1. **init.sql engine_rule 双括号**（v5.3.0 起阻断全新安装）：f53 列退役脚本重写位置式
   INSERT 未剥离元组外层括号 → MySQL 8 导入 ERROR 1136 → Testcontainers/CI 自 1e9140e 全红、
   E2E compose 起不来。修复 + SeedRuleDefinitionTest 形态守卫 + 服务器 scratch 库真实导入验证；
2. **插件 args 对象形态静默清空**（v4.1 起潜伏）：executeV4 以 asText 读 args，JSON 对象得空串，
   schema 参数被跳过；容器节点统一序列化后进 parseArgs；
3. **MODEL 特征 sourceFields 裸名契约**：fields map 裸键取值，`"fields.mobile"` 点路径无产出。
