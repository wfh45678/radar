# 运维手册（首版）

自部署 Radar 的部署、升级、备份与常见问题。一键体验请先看仓库 [README](https://gitee.com/freshday/radar#快速开始) 的 docker compose 三行命令。

## 1. 部署形态

| 形态 | 命令 | 适用 |
|------|------|------|
| 中间件 + 种子数据 | `docker compose up -d` | 起依赖，应用用本地 jar 跑 |
| 全套（含应用镜像） | `docker compose up -d --build --profile app` | 交付/演示 |
| 监控栈 | `docker compose --profile monitoring up -d` | Grafana 看板（事件 QPS/P99/决策分布） |
| 源码构建 | `mvn package -s .mvn/settings.xml -DskipTests` 后 `java -jar target/radar.jar` | 二次开发 |

环境要求：Docker + compose v2（容器化部署）/ JDK 21+（裸跑 jar）。默认端口 6580，
管理端 `http://localhost:6580/`，种子账号 `admin / 123456`（**上线前必改**）。

**登录验证码开关**（v3.3）：`SYSCONF_CAPTCHA_ENABLED=false` 可关闭登录验证码——仅供自动化测试/
演示环境使用，生产保持默认开启。

## 2. 升级

- **schema 增量（v7.4 起 Flyway 接管）**：替换 jar/镜像后启动即自动应用——存量库首次启动按
  `baseline-version=7.3.1` 打基线（不触碰现有表），之后逐版执行 `db/migration/` 增量；
  全新部署由 compose initdb 自动导入 `sql/radar-init.sql` 全量基线（schema + 种子）+ Flyway 打基线，
  均无需手工执行 SQL。迁移纪律见 `src/main/resources/db/migration/README.md`；
  （v7.4 之前的历史增量已并入 radar-init.sql，历史 upgrade-*.sql 可从 git 史获取）；
- **受限 MySQL 账号一次性授权**：flyway-mysql（≥10）连接初始化需读
  `performance_schema.user_variables_by_thread` 做能力探测，业务账号无该权限时启动失败——
  compose 部署用 root 不受影响；受限账号执行一次（有全局权限的账号跑）：
  `GRANT SELECT ON performance_schema.user_variables_by_thread TO '<业务账号>'@'<host>';`
- **场景/策略迁移**：不需要动库——旧实例导出[场景策略包](./scenario-package.md)，新实例导入；
- 升级前：备份 MySQL（配置与插件注册表都在里面）+ 确认目标版本的 CHANGELOG「Breaking Changes」小节。

## 2.1 ES 决策日志保留期（v7.4，缺省关闭）

`sys.conf.es-retention-days`（缺省 0 = 不清理）：>0 时每日按场景索引、以事件参考时间
`fields.<referenceDate>` 清理 N 天前的决策日志（deleteByQuery 分批，refresh=false，幂等可重跑）。
配置示例（application.yml 或环境变量 `SYSCONF_ESRETENTIONDAYS` 不适用时直接 yml）：

```yaml
sys:
  conf:
    es-retention-days: 90   # 按容量与审计需要设定；0=关闭
```

容量建议：单场景日均决策量 × 保留天数 × 单条体积（含 hitsDetail）估算 ES 磁盘；
标签回流场景（v7.4 方向一）决策要点已快照进 `engine_decision_label.DECISION_SUMMARY`，
ES 日志清理不影响效果报表计算。

## 3. 备份

| 数据 | 位置 | 建议 |
|------|------|------|
| 配置（场景/规则/插件注册） | MySQL `radar` 库 | 定期全备 + 升级前必备 |
| 事件流水 | MongoDB（保留 `sys.conf.mongo-restore-days` 天） | 按合规要求归档 |
| 事件检索 | Elasticsearch（v5.2 起为 8.x：默认开启 xpack 安全/TLS，compose 已显式关闭；生产开启认证走 elasticsearch.username/password） | 可重建（数据源为 Mongo） |
| 外置插件 | `plugins/` 目录 | 与 MySQL 一起纳入备份 |

最小可用备份 = MySQL 全备 + `plugins/` 目录。灾备恢复：建库导备份 + 拷回插件目录 + 应用启动。

## 4. 监控

- 指标端点 `/actuator/prometheus`（事件计数/阶段 P99/插件执行/HTTP 出访拦截等，见
  [压测与监控](./benchmark.md)）；
- `docker compose --profile monitoring` 一键起 Prometheus + Grafana（内置 Radar 看板）；
- 插件故障表现：事件字段出现 `__plugin_error__` 标记 + `radar_plugin_executions_total{result="fail"}` 上涨。

## 5. FAQ / 故障排查

| 现象 | 排查 |
|------|------|
| 管理端白屏/页面异常 | 确认 jar 为最新构建（前端产物内嵌）；浏览器控制台报错 + 版本号贴 Issue |
| 登录提示"验证码无效" | 服务端 Redis 会话失效或时钟漂移；自部署演示环境可用 `SYSCONF_CAPTCHA_ENABLED=false` 绕过 |
| 事件无某字段数据 | 对应插件（ENRICH 特征加工）缺失/失败：看管理端「插件管理」与 `radar_plugin_http_blocked_total` |
| 导入场景后构建失败 | 见[策略包故障排查](./scenario-package.md)——多为条件树 JSON 告警，修正后重建 |
| ES 检索无结果 | ES 未就绪或重建索引中；`/actuator/health` 与容器日志 |
| 插件上传后未生效 | 管理端「插件管理」看状态（热重载关闭时需重启）；Windows 下宽限期内文件占用属预期 |

## 6. AI 配置（v6.0）

管理端顶栏「AI 设置」（`/services/v1/ai/**`，JWT 鉴权）：OpenAI 兼容协议 **BYOK**——
自带 baseUrl/apiKey/model（覆盖 OpenAI/DeepSeek/Qwen/GLM/自托管 Ollama/vLLM），零内置 LLM 依赖。

- **功能面**：决策解释（风险详情弹窗一键流式解读）+ 规则健康巡检 AI 解读（巡检本身零 Token）+
  异因分析（报表 Tab，双窗对比零 Token，AI 归因解读可选）+ 特征分布监控（报表 Tab，
  输入层上游预警，零 Token，监控清单不落库）+ NL 起草规则（规则编辑器
  「AI 起草」，双闸门校验后填充表单人工保存）；
  全部按钮触发，**未配置/停用时 AI 按钮不渲染**，行为与 v5.x 一致；
- **隐私**：事件字段值（默认按字段校验类型脱敏：手机/身份证前 3 后 4、银行卡后 4、邮箱留首字符与域名）
  与命中规则定义会发送至你配置的 LLM 端点——**数据出域请自行评估**；自托管 Ollama/vLLM 可完全不出域
  （BASE_URL 指向内网服务）；`MASK_SENSITIVE=0` 可关闭脱敏（不推荐）；
- **密钥安全**：API Key 经 AES-256-GCM 加密落库（`engine_ai_config.API_KEY`），接口仅掩码返回；
  加密密钥优先环境变量 **`RADAR_AI_SECRET`**，缺省回退 `radar.ai.secret` 配置——生产环境务必用环境变量
  且妥善保管（更换密钥后历史密文不可解，需重新输入 API Key）；
  **v7.4 起未配置密钥将启动失败**（不再静默回退内置弱默认密钥）；存量过渡可临时设
  `RADAR_AI_ALLOW_DEFAULT_KEY=true` 沿用历史密钥（打警告日志），配置正式密钥并重新保存 AI 配置后移除该开关；
- **nginx 反代注记**：SSE 流式响应已带 `X-Accel-Buffering: no`；若反代仍缓冲，检查
  `proxy_buffering off;` 与 `proxy_read_timeout`（解释生成可能超过默认读超时）；
- **可观测**：`radar_ai_requests_total{feature,outcome}`、`radar_ai_duration_seconds{feature}`；
- **多副本**：配置变更经 Redis 频道 `radar_channel_aiconfig` 广播失效，各副本下次调用自动重读；
- **存量库升级**：v6.0 新增 `engine_ai_config` 表（全新安装随 `sql/radar-init.sql`），存量库执行：

```sql
CREATE TABLE IF NOT EXISTS `engine_ai_config` (
  `ID` bigint NOT NULL AUTO_INCREMENT COMMENT '主键（单行配置）',
  `BASE_URL` varchar(255) NOT NULL COMMENT 'OpenAI 兼容端点',
  `API_KEY` varchar(512) NOT NULL COMMENT 'API Key（AES-GCM 密文）',
  `MODEL` varchar(64) NOT NULL COMMENT '模型名',
  `TIMEOUT_MS` int NOT NULL DEFAULT 60000,
  `TEMPERATURE` decimal(3,2) NOT NULL DEFAULT 0.20,
  `MAX_TOKENS` int NOT NULL DEFAULT 1024,
  `MASK_SENSITIVE` int NOT NULL DEFAULT 1,
  `REASONING` int NOT NULL DEFAULT 0 COMMENT '思考模式（enable_thinking）',
  `STATUS` int NOT NULL DEFAULT 0,
  `CREATE_TIME` datetime NOT NULL,
  `UPDATE_TIME` datetime NOT NULL,
  PRIMARY KEY (`ID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_unicode_ci COMMENT='AI 助手配置（v6.0 基座）';
```

### 6.1 AI 本地化（v7.0，纯内网可用）

四大 AI 单点（决策解释 / 规则健康巡检解读 / 异因分析 / NL 起草规则，含特征分布监控解读）
**全部可运行于纯内网环境**——AI 能力只依赖你在 AI 设置页配置的一个 OpenAI 兼容端点：

- **本地模型接入**：AI 设置页 BASE_URL 指向内网服务即可，无需任何外网地址：
  - Ollama：`http://<ollama-host>:11434/v1`，模型名如 `qwen2.5:14b`（API Key 留空即可）；
  - vLLM：`http://<vllm-host>:8000/v1`；LM Studio / 内网网关：同理，`/v1` 结尾；
  - 「获取模型列表」按钮从端点 `GET /models` 拉取候选下拉（Ollama/vLLM 同构），拉不到时手动填写；
- **一键连接测试**：配置页「连接测试」做连通性 + 1-token 最小生成并显示延迟；
  失败给出可读原因（连不上 / 超时 / 鉴权失败 / 端点或模型不存在 404 / 端点错误），
  例如本地模型 404 时会提示「baseUrl 需以 /v1 结尾」；
- **小模型降级**：NL 起草对模型 JSON 输出不稳有容错——解析失败自动加强提示词重试 1 次，
  仍失败明确提示建议更换参数更大 / JSON 能力更强的模型，不裸报错；
- **出访验证（证明零外泄）**：开启 DEBUG 日志后，每一次 LLM 出访都有一条
  `ai outbound -> <METHOD> <完整URL>` 记录，除此之外 AI 链路无任何外呼：

  ```yaml
  logging:
    level:
      com.pgmmers.radar.service.ai: DEBUG   # 临时开启，验证后移除
  ```

  断网验证步骤：① 内网部署 Radar + Ollama，配好 AI 并启用；② 按上面开启 DEBUG；
  ③ 依次执行决策解释 / 巡检解读 / 异因分析 / NL 起草各一次；④ grep 日志
  `ai outbound ->`，确认所有出访 URL 均为内网地址；⑤（可选）在服务器出网口
  （iptables/安全组）封禁公网后重复 ③，功能全部正常即证明零外网依赖。
