# Radar 供应商入驻指南（商业插件）

> 面向风控领域数据/能力服务商：把你的 API 接入 Radar 生态，获得一条精准垂类获客渠道。
> **模式一句话：连接器（插件 jar）开源免费收录，收费发生在你的 API 服务侧**（用户自带 API Key，你侧按量计费）。
> Radar 平台保持中立：不抽成、不托管 jar、不代计费、不签独家。

## 1. 什么样适合入驻

- 公开可调用的风控数据/能力 API：IP 归属、手机号归属、设备指纹、OCR、企业工商信息、短信/邮箱质量检测等
- **有免费试用额度**（开源社区的转化前提，审核硬条件）
- 能公示服务端点域名（供用户配置出访 allowlist）

## 2. 入驻五步

1. 按[插件开发指南](./plugin-dev-guide.md)开发连接器（radar-plugin-api 4.0 `FeatureProcessor` 契约）——**推荐直接以官方商业连接器范本 [samples/radar-plugin-commercial-demo](../samples/radar-plugin-commercial-demo) 为起点**（手机号归属地实时查询：API Key 承载/按量计费长缓存/供应商错误识别/隐私不落日志，改端点、鉴权、响应映射三处即得自家连接器）；
2. 连接器源码仓库开源（Apache-2.0 / MulanPSL 等允许公开获取的协议）+ 附使用文档；
3. 提交[投稿 issue](https://github.com/wfh45678/radar/issues/new?template=plugin_submission.yml)，商业模式选「商业」，按表单填写免费额度与资质说明；
4. 平台方审核（契约符合性 / 文档完整性 / 免费额度 / 资质自证）→ 收录进 [PLUGIN_REGISTRY](../PLUGIN_REGISTRY.md) 商业插件表；
5. 用户侧启用：插件管理页上传 jar → 出访 allowlist 加你的域名 → 特征配置里填 API Key → 建特征接规则。

## 3. 收录标准（社区插件三条之上追加）

| 条目 | 要求 |
|------|------|
| 契约 | radar-plugin-api 4.0 `FeatureProcessor`（v3 `Plugin` 契约已随 v5.0 移除支持） |
| 文档 | 附带使用文档（README 或仓库内文档） |
| 公开获取 | 连接器源码或 jar 可公开获取 |
| **免费试用额度** | 商业服务必须提供（如 1000 次/月），无试用不予收录 |
| **资质自证** | 涉个人信息/征信类数据的供应商需自证合法资质（个保法/征信业务条例等）；平台仅做形式审查，**不背书数据合规**，使用责任归数据使用方与供应商 |
| 排他 | 不得要求平台独占、定制绑定或付费排名——一律拒绝 |

## 4. 技术要点（写连接器前必读）

- **失败隔离语义**：插件抛异常/结果缺失默认不阻断事件链路（`destField` 写 `__plugin_error__` 标记），见开发指南「引擎侧运行语义」；
- **API Key 承载**：通过 `paramSchema` 声明、用户在特征配置 args 里填写。当前参数落库为明文，**敏感参数加密通道已立项**（roadmap P2-10，复用 AI 配置的 AES-GCM 密文落库模式）——上线前建议引导用户使用专属低额度 Key；
- **缓存建议**：计费型 API 建议连接器内置客户端缓存（参照 EXCHANGE_RATE 的 10 分钟缓存），降低用户调用成本；
- **出访管控**：用户侧插件出访默认 allowlist 模式，入驻时请公布你的服务域名清单；
- **分发**：jar 由你自托管（GitHub Release / Maven 仓），Radar 仅做索引。

## 5. 代码托管二选一

收录后连接器源码放哪，供应商/作者自选、同等对待：

| 路径 | 说明 |
|------|------|
| **A. 入驻统一插件库（推荐）** | [freshday/radar-plugins](https://gitee.com/freshday/radar-plugins)——公开可审计（PR 审核记录透明），后续享平台统一构建 jar 与信任背书；流程见其 [CONTRIBUTING](https://gitee.com/freshday/radar-plugins/blob/master/CONTRIBUTING.md) |
| **B. 自托管** | 连接器源码留你自己的仓库，PLUGIN_REGISTRY 挂外链；需要自主发布节奏/IP 控制时选这条 |

两条路径在收录审核、索引展示上完全同权；平台不因托管位置做任何区别对待。

## 6. 平台承诺与边界

- PLUGIN_REGISTRY 免费收录、不抽成、不排他、不卖推荐位；
- **内置官方模板永远只依赖内置插件**——你的服务停摆不影响任何官方模板，用户可随时卸载替换；
- 本指南与收录行为构成生态索引关系，不构成对供应商服务质量的担保。
