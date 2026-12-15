# 风控引擎（Radar）

一款基于 Java 的轻量级实时风控决策引擎（Spring Boot 3.5 + MySQL + MongoDB + Redis + Groovy + ES），
适用于反欺诈与消费金融场景：可视化配置规则、实时生效、开箱即用。
Radar 的初衷是把散落在各业务代码中的风控逻辑解耦出来，通过统一平台集中化管理：
理解**风险的定义**，进而**量化风险**，最终**集中管理风险**。

[English](README_en.md) · [在线 Demo](https://www.riskengine.cn) · [使用手册](https://gitee.com/freshday/radar/wikis/manual)

![License](https://img.shields.io/badge/License-Radar--OSL--1.0-blue)

## 核心特性

* 实时风控：单事件引擎求值毫秒级（分阶段指标 `/actuator/prometheus` 可观测；同环境基准数据与复跑方法见 [压测报告](docs/benchmark.md)，含小规格环境实测表与冷缓存并发死锁修复）
* 可视化规则编辑器，支持中文，易用性强
* 多策略类型（v4.0/v5.1）：**规则集**（条件树后端求值）/ **评分卡**（特征分箱加权）/ **决策树**（可视化画布编辑，路径决策）/ **决策表**（条件矩阵行优先首中）/ **名单匹配**（数据名单比对）——策略类型执行器 SPI 可扩展
* 统一特征工程（v4.1）：**插件加工**（链式）/ **统计聚合**（10 种时间窗聚合）/ **衍生表达式** / **组合比率** / **模型评分**（v5.4，插件委托）——特征执行器 SPI 可扩展，规则与策略经 features.<特征名> 统一引用
* **效果评估**（v7.4 标签回流 lite）：业务系统经 `syncLabel` 推送处置真值（欺诈确认/误报误杀/无法确认），
  报表输出模型/策略/规则三层**精准率、误杀率**与标注覆盖率；规则健康巡检升级出「低效规则」体检项——
  从命中率的过程语言升级为抓得对不强的结果语言（工作流级标注闭环归企业版）
* **决策降级**（v7.4）：场景级 FAIL_CLOSED（缺省）/FAIL_OPEN——中间件故障不再整条挂，
  FAIL_OPEN 放行兜底带 degraded 标记可统计降级率；依赖超时显式化（Redis/Mongo/ES）
* **AI 风控助手**（v6.0~v6.2，v7.0 本地化）：LLM 接入仅 OpenAI 兼容协议 BYOK（零新依赖）——决策一键流式解释 + 规则健康巡检（零 Token）+ 异因分析（双窗对比）+ 特征分布监控（输入层上游预警，零 Token）+ NL 起草规则（双闸门校验、表单人工终审）；**v7.0 起全面支持纯内网运行**：BASE_URL 直指 Ollama/vLLM 本地服务，一键连接测试 + 模型列表拉取 + 小模型 JSON 降级重试，出访可验证（debug 日志逐条记录，AI 能力开启期间零外网调用）；AI 不碰生产，未配置时零成本、行为不变
* **统计特征事件过滤**（v7.3）：AGGREGATE 特征支持「统计范围」条件（字段+操作符+值，AND 连接，14 常量操作符）——如"近 1 天该设备**支付宝渠道**交易金额总和"；与「计算条件」（是否计算）语义互补，复合索引前缀保留
* **策略回测沙箱**（v7.1）：报表「策略回测」——复制场景改配置（副本即沙箱，不碰生产），以历史事件离线重放策略集，与生产决策同源对比（逐策略 pass/review/reject 分布 + 逐规则命中 Δ）；策略层回测全程零写入零外呼（特征取事件物化值），名单按当前内容回放，报告即抛不落库
* 官方模板库（v3.4 起，v7.0 扩至 **9 个行业场景**）：账户盗用防护 / 注册反作弊 / 交易风控（3 个内置随 jar 保底）+ 消费贷反欺诈 / 支付实时风控 / 营销活动反作弊 / 账户安全防护 / 电商交易风控 / 信用卡交易反欺诈（经官方在线源分发，内容持续运营）——管理端一键创建，每个模板附设计解说（阈值依据、误杀权衡）与 demo 数据
* **多语言 SDK**（决策调用侧）：Python [radar-sdk-py](radar-python-sdk/)（PyPI）/ Java [radar-sdk-java](radar-java-sdk/)（零第三方依赖，含标签回流）/ Go [radar-sdk-go](radar-go-sdk/)（标准库 only）——单笔（含命中明细透出）/ 并发批量 / 异常四分类；5 分钟全链路演示见 [scripts/demo](scripts/demo/)
* 条件后端求值（v5.3）：条件树 JSON + 20 操作符封闭枚举后端求值（ConditionEvaluator），规则编辑即时生效
* **多语言 UI**（v6.4）：管理端中/英一键切换（顶栏与登录页），antd 组件库文案与接口消息随语言；默认中文，社区翻译按 `frontend/src/locales/` 模块文件认领
* 插件化设计（v3.0 外置 jar 插件 + 动态表单；v3.1 管理端上传/启停/热重载），快速接入外部数据能力
* 单模块单体架构（Java 17 + Spring Boot 3.5），一个 jar 同时提供管理端与引擎端 API

## 快速开始

```bash
# 方式一：Docker 一键环境（MySQL/Mongo/Redis/ES 自动导入种子数据；--profile app 额外启动应用镜像）
docker compose up -d

# 方式二：源码构建（需 JDK 21+，Maven 配置见 .mvn/settings.xml）
mvn package -s .mvn/settings.xml -DskipTests
# （可先 docker compose up -d 起中间件，再）运行：
java -jar target/radar.jar

# 管理端 UI:   http://localhost:6580/
# API 文档:    http://localhost:6580/swagger-ui/index.html （分组：admin / engine）

# 前端开发模式（改前端时用，需 Node 22+；3000 端口，/services 代理到 localhost:6580）
cd frontend && npm ci && npm run dev
# 改完前端后同步产物进 jar：scripts/build-frontend.sh，再 mvn package
```

* 文档站：[docs/architecture.md](docs/architecture.md)（架构图）· [docs/operations.md](docs/operations.md)（运维手册）· GitHub Pages 自动部署（docs/ 内 VitePress）
* 老版本升级：仍在运行 v1.x（2020-2021）或早期 v2.x？[升级指南](docs/upgrade-guide.md)——Breaking Changes 对照、数据迁移策略、验收清单
* 场景策略包：导出/导入跨实例迁移与策略分享，[格式与操作](docs/scenario-package.md)；官方模板库一键创建场景模板（账户盗用/注册反作弊/交易风控）
* 插件开发：[开发指南](docs/plugin-dev-guide.md) · 示例工程 [radar-plugin-demo](samples/radar-plugin-demo)（本地形态）/[radar-plugin-remote-demo](samples/radar-plugin-remote-demo)（远程形态，v3.1）· [插件注册表](PLUGIN_REGISTRY.md)
* 插件管理：管理端顶栏「插件管理」（#/plugins）——上传 jar 热重载即时生效、启停持久化、执行统计；出访管控 `plugin.http.mode`（deny-private / allowlist / off）
* 可观测性：`/actuator/prometheus` 指标，`docker compose --profile monitoring` 一键起 Grafana 看板，见 [压测与监控](docs/benchmark-v2.2.md)
* 测试分层：L1/L2 纯单测 `mvn test` 秒级全绿，L3 Testcontainers 集成测试，见 [CONTRIBUTING.md](CONTRIBUTING.md)、[docs/plan-v2.1.md](docs/plan-v2.1.md)

## 架构

前后端分离。后端：Spring Boot 3.5 + MyBatis-Plus + MySQL + MongoDB + Redis + Groovy + ES + springdoc-openapi；
前端：React 18 + antd 5 + Vite（源码在 [frontend/](frontend/README.md)，构建产物内嵌 jar）。

> v2.0 起由 8 个 Maven 模块合并为单模块单体，持久层迁移至 MyBatis-Plus，
> [技术路线图](docs/roadmap.md)。

## 开源版 vs 企业版

Radar 同时提供开源版与企业版：开源版聚焦核心决策能力，免费开源、内部商用永久免费；
企业版面向互金/消费金融生产级场景，**包含开源版全部能力**，并额外提供：

* 决策流可视化编排（DAG）、特征库与实时特征计算
* 多租户隔离 + RBAC + API Key，满足 SaaS 化部署
* 业务监控大盘、SLA 告警与企业微信/邮件通知
* 模型版本管理与 A/B 测试
* 专业技术支持与 SLA 保障

完整能力矩阵与商务咨询请访问官网：<https://www.riskengine.cn>

## License

Radar v7+ 采用 [Radar 开源许可证](./LICENSE)：以木兰宽松许可证（MulanPSL-2.0）为基础，
源码开放、**内部商用永久免费**（含金融机构自建风控系统），仅限制两种用途：

- ❌ 以 SaaS / 托管 / 多租户形式向第三方提供风控决策能力
- ❌ 换牌或作为自有产品转售 Radar（含修改版）

以上场景及前端品牌移除，请获取商业许可：wfh45678@163.com

插件与生态接口（radar-plugin-api / radar-plugin-testkit / samples / radar-python-sdk）保持 MulanPSL-2.0，不受附加条件约束。
v6.x 及更早版本永久保持 MulanPSL-2.0。常见问题见 [许可证 FAQ](./docs/license-faq.md)。

## 文档与资源

| 资源 | 链接 |
| --- | --- |
| 官网 / 在线 Demo | <https://www.riskengine.cn> |
| 使用手册（推荐从这里入门） | <https://gitee.com/freshday/radar/wikis/manual> |
| Wiki 首页 | <https://gitee.com/freshday/radar/wikis/home> |
| Gitee（主仓，贡献代码请提交到这里） | <https://gitee.com/freshday/radar> |
| GitHub（镜像） | <https://github.com/wfh45678/radar> |

## 致谢与赞助

感恩每一位小伙伴：
千面怪, 烈日下的从容, DerekDingLu, king, sanying2012, 紫泉夜, 玄梦, 成书平, 徐帅, 郭锐, 王成, 马兆永…

感谢赞助商对本项目的认可和支持：中和农信项目管理有限公司 · 二十六度数字科技(广州)有限公司

## 特别说明

* 未经授权，禁止使用本项目源码申请软著和专利，保留追究法律责任的权力！
* 如果喜欢本项目，欢迎 Star 支持，让更多人了解，谢谢！
* Copyright © 2019-2026 长沙组控信息技术有限责任公司
