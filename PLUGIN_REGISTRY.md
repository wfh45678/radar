# Radar 插件注册表（PLUGIN_REGISTRY）

收录社区插件（radar-plugin-api 4.0 `FeatureProcessor` 契约；v3 `Plugin` 契约已随 v5.0 移除支持）。
连接器源码统一托管于统一插件库 [freshday/radar-plugins](https://gitee.com/freshday/radar-plugins)，本表仅做收录索引。
上传方式：管理端「插件管理」页上传 jar，或手工放入 `plugins/` 目录。

## 内置插件（随引擎发布，无需上传）

| key | 功能 | 形态 | 参考实现 |
|-----|------|------|----------|
| IP2LOCATION | IP → 归属地（本地 ip2region 库） | 本地 | `IP2LOCATION.java` |
| MOBILE2LOCATION | 手机号前 7 位 → 归属地（本地号段库） | 本地 | `MOBILE2LOCATION.java` |
| GPS2LOCATION | 经纬度 → 地址（外呼，URL 可配） | 远程 | `GPS2LOCATION.java` |
| HTTP_UTIL | 通用 HTTP 取数 | 远程 | `HTTP_UTIL.java` |
| ALLINONE / SUBSTRING / SENSITIVE_TIME / DATEFORMAT | 字段计算类 | 本地 | 同目录 |

## 官方示例（samples/，编译即用）

| 工程 | key | 演示内容 |
|------|-----|----------|
| [radar-plugin-demo](samples/radar-plugin-demo) | SENSITIVE_DATA | 本地形态基础版：paramSchema 布尔参数、多列输出、单测 |
| [radar-plugin-demo](samples/radar-plugin-demo) | ID_CARD_VALIDATE | 纯算法范本：18 位校验位 + 生日/性别/省份多列，15 位老号宽松/严格模式 options 下拉（v3.5） |
| [radar-plugin-demo](samples/radar-plugin-demo) | USER_AGENT_PARSE | 正则规则表范本：设备类型/OS/浏览器大类/微信·支付宝内嵌，零依赖自实现（v3.5） |
| [radar-plugin-demo](samples/radar-plugin-demo) | BANK_CARD_CHECK | 前缀映射表范本：Luhn 校验 + 卡种粗判 + 主流银行前缀表（v3.5） |
| [radar-plugin-remote-demo](samples/radar-plugin-remote-demo) | EXCHANGE_RATE | 远程形态：remote 外呼、options 下拉、10 分钟缓存、多列输出、testkit 单测（v3.1） |
| [radar-plugin-commercial-demo](samples/radar-plugin-commercial-demo) | MOBILE_LOCATION_PRO | **商业连接器范本**：API Key 承载（BYO）、按量计费长缓存、供应商错误识别、隐私不落日志（2026-12，入驻见 [vendor-guide](docs/vendor-guide.md)） |

## 插件开发到上架五分钟

1. 按 [开发指南](docs/plugin-dev-guide.md) 建工程（参照 samples/ 五个官方插件抄结构）；
2. `mvn test` 本地验证 → `mvn package` 出 jar；
3. 管理端「插件管理」页上传 jar → 热重载即时生效（EXTERNAL 装载）；
4. 特征配置里选你的插件 → 事件流验证输出列；
5. 收录你的插件（社区插件表格虚位以待）：[填投稿 issue](https://github.com/wfh45678/radar/issues/new?template=plugin_submission.yml)
   （纯网页表单，零 git 技能）→ 审核通过后代码入驻 [统一插件库](https://gitee.com/freshday/radar-plugins)（流程见其 [CONTRIBUTING](https://gitee.com/freshday/radar-plugins/blob/master/CONTRIBUTING.md)）→ 维护者收录加行。

## 社区插件

> 收录流程：[投稿 issue](https://github.com/wfh45678/radar/issues/new?template=plugin_submission.yml) → 审核 → 代码入驻 [统一插件库](https://gitee.com/freshday/radar-plugins)（作者提 PR 或平台方代迁）→ 维护者按下方表格格式加行。
> 收录标准：实现 radar-plugin-api 4.0 `FeatureProcessor` 契约（v3 `Plugin` 契约已随 v5.0 移除）、附带文档、允许公开获取。

| key | 功能 | 提供方 | 版本 | 链接 |
|-----|------|--------|------|------|
| MOBILE_LOCATION_REMOTE | 手机号归属地实时查询（省/市/运营商/区号） | [radar-plugins](https://gitee.com/freshday/radar-plugins)（官方运营，本库首个入驻） | 1.0.0 | [plugins/mobile-location-remote](https://gitee.com/freshday/radar-plugins/blob/master/plugins/mobile-location-remote/README.md) |

## 商业插件（连接器开源 + 服务收费）

> 面向风控领域数据/能力供应商：连接器（插件 jar）开源免费收录，收费发生在供应商 API 服务侧（用户自带 API Key，供应商按量计费）。Radar 平台中立——不抽成、不托管、不排他。
> 收录标准在社区插件三条之上追加：**免费试用额度**（硬条件）、公示出访域名、涉个人信息/征信数据需自证合法资质（平台仅形式审查，不背书数据合规）。详见[供应商入驻指南](docs/vendor-guide.md)。
> 红线：内置官方模板只依赖内置插件——商业服务停摆不影响任何官方模板。

| key | 功能 | 提供方 | 版本 | 收费模式 | 链接 |
|-----|------|--------|------|----------|------|
| —（虚位以待） | | | | | |

> 第一个商业连接器已就位为官方范本：[radar-plugin-commercial-demo](samples/radar-plugin-commercial-demo)（MOBILE_LOCATION_PRO 手机号归属地实时查询，连接器开源免费、指向可配置商业端点）——供应商以它为起点适配自家服务。

## 收录格式

投稿 issue 按表单字段填写即可，收录后按此格式展示（维护者代填）：

```markdown
| KEY_NAME | 一句话功能描述 | your-github-id | 1.0.0 | https://gitee.com/freshday/radar-plugins/tree/master/plugins/your-plugin |
```
