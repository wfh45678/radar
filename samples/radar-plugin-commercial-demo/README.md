# radar-plugin-commercial-demo（商业连接器官方范本）

以**手机号归属地实时查询**为例的「连接器开源 + 数据服务按量收费」模式官方范本。
Radar 平台对商业插件保持中立：收录免费、不抽成、不托管、不排他——收费发生在你的 API 服务侧，
用户自带 API Key（BYO），入驻流程见 [docs/vendor-guide.md](../../docs/vendor-guide.md)。

## 与本地插件的差异（何时做商业实时查询）

内置 `MOBILE2LOCATION` 用本地号段库，零成本但数据静态；本范本实时外呼供应商接口，
数据更准（含运营商/携号转网等），**按调用计费**——因此范本内置三个商业插件关键设计：

| 设计 | 做法 | 为什么 |
|------|------|--------|
| API Key 承载 | `paramSchema` 声明 `apiKey`，用户在特征配置填自己的 Key | BYO，供应商侧天然计量 |
| 客户端长缓存 | `context.cache`，归属地数据默认缓存 24h | 同号二次查询零调用费 |
| 失败隔离 + 错误识别 | 故障/欠费抛 `FeatureException`；供应商错误码映射为人类可读消息 | 事件链路不受影响，排障有方向 |

另有隐私红线：手机号与 Key 不落插件日志，异常消息不回显完整响应体。

## 供应商适配三处（其余不动）

1. `DEFAULT_BASE_URL` / `baseUrl` 参数默认值 → 你的服务端点；
2. 鉴权形态：范本走 query 参数 `?phone=..&key=..`（`HttpTool` 暂只支持 GET/POST JSON，
   无自定义鉴权头）——需要 Header 鉴权时改为 POST JSON 把 Key 放 body，或联系引擎侧扩展；
3. `parse()` 里的响应字段正则 → 你的响应结构。

## 构建与部署

```bash
# 先装 SDK（主仓根目录；.mvn/maven.config 的 -s 按 cwd 解析，子目录构建须显式绝对路径）
mvn -f radar-plugin-api/pom.xml install -DskipTests -Dgpg.skip=true -s <主仓>/.mvn/settings.xml -gs <主仓>/.mvn/settings.xml
mvn -f radar-plugin-testkit/pom.xml install -DskipTests -Dgpg.skip=true -s <主仓>/.mvn/settings.xml -gs <主仓>/.mvn/settings.xml

# 构建本工程（出 target/radar-plugin-commercial-demo-4.0.0.jar）
mvn package
```

jar 放入引擎 `plugins/` 目录（重启生效）或管理端「插件管理」页上传（热重载），
特征工程里建 ENRICH 特征选 `MOBILE_LOCATION_PRO`，填 API Key 即可接线规则。

## 合规提醒

手机号归属地查询涉个人信息，供应商需自证合法资质（个保法/征信业务条例等），
平台仅形式审查、不背书数据合规；收录标准（含免费试用额度硬条件）见入驻指南。
