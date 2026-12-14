package com.pgmmers.radar.support;

import com.alibaba.fastjson2.JSONObject;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;

import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * L3 集成测试（v6.0 AI 助手）：未配置降级（status=false + 解释接口 409）→
 * 配置指向嵌入式 SSE 桩（JDK HttpServer，零新依赖）→ 上传事件命中规则 →
 * 决策解释接口流出完整内容 → 探活/状态切换。
 *
 * <p>应用跑在本 JVM（@SpringBootTest RANDOM_PORT），桩可达 localhost；
 * Testcontainers 四件套与容器静态基座见 {@link AbstractIntegrationTest}。</p>
 */
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class AiAssistantIntegrationTest extends AbstractIntegrationTest {

    private static final String UNIQUE = String.valueOf(System.currentTimeMillis());
    private static final String LOGIN_NAME = "it_ai_" + UNIQUE;
    private static final String PASSWORD = "it_pass_" + UNIQUE;
    private static final String LABEL = "IT-AI_" + UNIQUE;
    private static final String REQ_ID = "it_ai_req_" + UNIQUE;
    private static final String CAPTCHA = "ITCAP" + UNIQUE;
    private static final String STUB_MARKER = "AI_STUB_OK_该笔交易命中大额规则";

    /** NL 起草桩返回的 fence 包裹 JSON（字段/特征为 transaction 模板字典内合法名）。 */
    private static final String DRAFT_JSON = "{\"label\":\"大额交易\",\"comment\":\"金额>4000\",\"initScore\":20,"
            + "\"baseNum\":1,\"operator\":\"ADD\",\"rate\":100,\"max\":0,"
            + "\"featureName\":\"features.tran_ip_1_day_qty\","
            + "\"ruleDefinition\":{\"class\":\"PDCT\",\"linking\":\"All\",\"conditions\":[{"
            + "\"class\":\"SMPL\",\"operator\":\"Greater\",\"expressions\":["
            + "{\"class\":\"ENTATTR\",\"column\":\"amount\"},{\"class\":\"CONST\",\"type\":\"DOUBLE\",\"value\":\"4000\"}]}]}}";

    @Autowired
    private org.springframework.boot.test.web.client.TestRestTemplate rest;

    @Autowired
    private StringRedisTemplate redis;

    private String authToken;
    private Long scenarioId;
    private String scenarioGuid;
    private HttpServer stub;
    private int stubPort;

    private ResponseEntity<String> exchange(HttpMethod method, String url, HttpEntity<?> entity) {
        return rest.exchange(url, method, entity, String.class);
    }

    private HttpEntity<Object> withAuth(Object body) {
        HttpHeaders headers = new HttpHeaders();
        headers.set("x-auth-token", authToken);
        headers.setContentType(MediaType.APPLICATION_JSON);
        return new HttpEntity<>(body, headers);
    }

    private JSONObject parse(ResponseEntity<String> response, String step) {
        Assertions.assertNotNull(response.getBody(), step + " 无响应体");
        JSONObject json = JSONObject.parseObject(response.getBody());
        return json;
    }

    private String demoEventJson() {
        return "{\"eventId\":\"" + REQ_ID + "\",\"mobile\":\"18516249909\",\"userId\":\"" + LOGIN_NAME + "\","
                + "\"eventTime\":" + System.currentTimeMillis() + ",\"userIP\":\"180.175.166.148\","
                + "\"deviceId\":\"IT-AI-DEVICE\",\"os\":\"ios\",\"amount\":5000.0,\"channel\":\"alipay\"}";
    }

    @Test
    @Order(1)
    void step1_prepareScenarioAndEvent() {
        // 验证码（冒烟同款：直写 Redis db1）
        redis.opsForValue().set("log_captcha_" + CAPTCHA, CAPTCHA, java.time.Duration.ofMinutes(5));
        ResponseEntity<String> regist = exchange(HttpMethod.POST, "/services/v1/user/regist",
                form("loginName", LOGIN_NAME, "passwd", PASSWORD,
                        "verifyPasswd", PASSWORD, "captcha", CAPTCHA));
        Assertions.assertTrue(parse(regist, "注册").getBooleanValue("success"), regist.getBody());

        ResponseEntity<String> login = exchange(HttpMethod.POST, "/services/v1/user/login",
                form("loginName", LOGIN_NAME, "passwd", PASSWORD, "captcha", CAPTCHA));
        JSONObject loginJson = parse(login, "登录");
        Assertions.assertTrue(loginJson.getBooleanValue("success"), login.getBody());
        authToken = loginJson.getJSONObject("data").getString("x-auth-token");
        Assertions.assertNotNull(authToken);

        // 官方内置模板一键导入（种子场景已移除）→ build → enable
        String importUrl = "/services/v1/scenario/templates/transaction-risk/import?label="
                + java.net.URLEncoder.encode(LABEL, java.nio.charset.StandardCharsets.UTF_8)
                + "&scenarioName=it_ai_" + UNIQUE;
        HttpHeaders jsonHeaders = new HttpHeaders();
        jsonHeaders.set("x-auth-token", authToken);
        ResponseEntity<String> copy = exchange(HttpMethod.POST, importUrl, new HttpEntity<>(null, jsonHeaders));
        Assertions.assertTrue(parse(copy, "模板一键导入").getBooleanValue("success"), copy.getBody());

        ResponseEntity<String> list = exchange(HttpMethod.GET, "/services/v1/scenario/list",
                withAuth(null));
        JSONObject listJson = parse(list, "模型列表");
        for (Object item : listJson.getJSONObject("data").getJSONArray("scenarioList")) {
            JSONObject m = (JSONObject) item;
            if (LABEL.equals(m.getString("label"))) {
                scenarioId = m.getLong("id");
                scenarioGuid = m.getString("guid");
            }
        }
        Assertions.assertNotNull(scenarioId, "模板导入后未定位到新场景: " + list.getBody());
        Assertions.assertTrue(parse(exchange(HttpMethod.POST, "/services/v1/scenario/build/" + scenarioId,
                withAuth(null)), "build").getBooleanValue("success"));
        Assertions.assertTrue(parse(exchange(HttpMethod.POST, "/services/v1/scenario/enable/" + scenarioId,
                withAuth(null)), "enable").getBooleanValue("success"));

        // 上传事件（ANALYSIS 异步落 ES，后续轮询检索等待可见）
        MultiValueMap<String, String> uploadForm = new LinkedMultiValueMap<>();
        uploadForm.add("scenarioGuid", scenarioGuid);
        uploadForm.add("reqId", REQ_ID);
        uploadForm.add("jsonInfo", demoEventJson());
        HttpHeaders formHeaders = new HttpHeaders();
        formHeaders.setContentType(MediaType.APPLICATION_FORM_URLENCODED);
        ResponseEntity<String> upload = exchange(HttpMethod.POST, "/services/v1/uploadInfo",
                new HttpEntity<>(uploadForm, formHeaders));
        Assertions.assertTrue(parse(upload, "事件上传").getBooleanValue("success"), upload.getBody());
    }

    @Test
    @Order(2)
    void step2_unconfiguredDegradation() {
        // 未配置：status=false；解释接口 409（AI_NOT_CONFIGURED）
        ResponseEntity<String> status = exchange(HttpMethod.GET, "/services/v1/ai/config/status", withAuth(null));
        Assertions.assertTrue(parse(status, "status").getJSONObject("data").getBooleanValue("enabled")
                == false, status.getBody());
        ResponseEntity<String> explain = exchange(HttpMethod.POST,
                "/services/v1/ai/explain/decision/" + scenarioId,
                withAuth("{\"reqId\":\"" + REQ_ID + "\"}"));
        Assertions.assertEquals(409, explain.getStatusCode().value(), explain.getBody());
        Assertions.assertTrue(explain.getBody().contains("AI_NOT_CONFIGURED"), explain.getBody());
    }

    @Test
    @Order(3)
    void step3_waitEventIndexed() throws Exception {
        Map<String, Object> query = new HashMap<>();
        query.put("scenarioId", scenarioId);
        query.put("fieldName", "fields.eventId");
        query.put("fieldValue", REQ_ID);
        query.put("beginTime", java.time.LocalDateTime.now().minusHours(1)
                .format(java.time.format.DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss")));
        query.put("endTime", java.time.LocalDateTime.now().plusHours(1)
                .format(java.time.format.DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss")));
        query.put("pageNo", 1);
        query.put("pageSize", 10);
        for (int i = 0; i < 15; i++) {
            ResponseEntity<String> resp = exchange(HttpMethod.POST, "/services/v1/event/search",
                    withAuth(new JSONObject(query).toJSONString()));
            JSONObject json = parse(resp, "事件检索");
            JSONObject page = json.getJSONObject("data").getJSONObject("page");
            // PageResult 序列化键为 rowCount（前端 ListEvent 同款），无 total 键——
            // fastjson2 缺键返回 0，读错键会永远等不到结果
            if (page != null && page.getIntValue("rowCount") > 0) {
                return;
            }
            Thread.sleep(2000);
        }
        Assertions.fail("事件 30s 内未出现在 ES 检索");
    }

    @Test
    @Order(4)
    void step4_configureStubAndExplain() throws Exception {
        // LLM 桩：按请求体分流——stream=true 返回 SSE 帧；否则返回 JSON message.content
        // （起草内容为 fence 包裹 JSON，验证容错解析路径）
        stub = HttpServer.create(new InetSocketAddress(0), 0);
        stub.createContext("/v1/chat/completions", (HttpExchange exchange) -> {
            String req = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
            byte[] body;
            String contentType;
            if (req.contains("\"stream\":true")) {
                StringBuilder sse = new StringBuilder();
                sse.append("data: {\"choices\":[{\"delta\":{\"content\":\"" + STUB_MARKER.substring(0, 10) + "\"}}]}\n");
                sse.append("data: {\"choices\":[{\"delta\":{\"content\":\"" + STUB_MARKER.substring(10) + "\"}}]}\n");
                sse.append("data: {\"choices\":[],\"usage\":{\"prompt_tokens\":42,\"completion_tokens\":8}}\n");
                sse.append("data: [DONE]\n");
                body = sse.toString().getBytes(StandardCharsets.UTF_8);
                contentType = "text/event-stream";
            } else {
                String content = "好的，起草如下：```json\\n" + DRAFT_JSON.replace("\"", "\\\"").replace("\n", "\\n") + "\\n```";
                // 闭合顺序：\" 关 content → } 关 message → } 关数组元素 → ] 关 choices 数组
                // （原 \"}} 漏 ]，usage 被塞进数组元素位置，JSON 解析必炸）
                body = ("{\"choices\":[{\"message\":{\"content\":\"" + content + "\"}}],"
                        + "\"usage\":{\"prompt_tokens\":88,\"completion_tokens\":60}}").getBytes(StandardCharsets.UTF_8);
                contentType = "application/json";
            }
            exchange.getResponseHeaders().set("Content-Type", contentType);
            exchange.sendResponseHeaders(200, body.length);
            try (OutputStream out = exchange.getResponseBody()) {
                out.write(body);
            }
            exchange.close();
        });
        stub.start();
        stubPort = stub.getAddress().getPort();

        // 配置 AI（BYOK）→ 启用
        Map<String, Object> config = new HashMap<>();
        config.put("baseUrl", "http://localhost:" + stubPort + "/v1");
        config.put("plainApiKey", "sk-it-stub");
        config.put("model", "stub-model");
        config.put("timeoutMs", 10000);
        config.put("temperature", 0.2);
        config.put("maxTokens", 256);
        config.put("maskSensitive", 1);
        config.put("status", 1);
        ResponseEntity<String> save = exchange(HttpMethod.PUT, "/services/v1/ai/config",
                withAuth(new JSONObject(config).toJSONString()));
        Assertions.assertTrue(parse(save, "AI 配置保存").getBooleanValue("success"), save.getBody());

        ResponseEntity<String> status = exchange(HttpMethod.GET, "/services/v1/ai/config/status", withAuth(null));
        Assertions.assertTrue(parse(status, "status").getJSONObject("data").getBooleanValue("enabled"), status.getBody());

        // 决策解释：SSE 流出完整内容
        ResponseEntity<String> explain = exchange(HttpMethod.POST,
                "/services/v1/ai/explain/decision/" + scenarioId,
                withAuth("{\"reqId\":\"" + REQ_ID + "\"}"));
        Assertions.assertEquals(200, explain.getStatusCode().value(), explain.getBody());
        // setCharacterEncoding(UTF_8) 会给 Content-Type 追加 ;charset=UTF-8 后缀，断言前缀即可
        Assertions.assertTrue(explain.getHeaders().getFirst(org.springframework.http.HttpHeaders.CONTENT_TYPE)
                        .startsWith("text/event-stream"),
                "Content-Type 应为 text/event-stream*: "
                        + explain.getHeaders().getFirst(org.springframework.http.HttpHeaders.CONTENT_TYPE));
        // SSE 帧边界会把连续文本拆成多帧（帧间夹 data: 前缀与换行），完整标记在原始报文中
        // 永不连续——剥掉帧结构后断言聚合内容
        String joined = explain.getBody().replace("data:", "").replace("\r", "").replace("\n", "");
        Assertions.assertTrue(joined.contains(STUB_MARKER), "SSE 内容缺失: " + explain.getBody());
        Assertions.assertTrue(explain.getBody().contains("[DONE]"), explain.getBody());
    }

    @Test
    @Order(5)
    void step5_probeAnomalyDraft() {
        // 探活：命中桩，返回延迟
        Map<String, Object> config = new HashMap<>();
        config.put("baseUrl", "http://localhost:" + stubPort + "/v1");
        config.put("plainApiKey", "sk-it-stub");
        config.put("model", "stub-model");
        config.put("timeoutMs", 10000);
        config.put("status", 1);
        ResponseEntity<String> test = exchange(HttpMethod.POST, "/services/v1/ai/config/test",
                withAuth(new JSONObject(config).toJSONString()));
        Assertions.assertTrue(parse(test, "探活").getBooleanValue("success"), test.getBody());

        // v6.1 异因分析：双窗对比结构（零 Token，LLM 不参与）
        ResponseEntity<String> anomaly = exchange(HttpMethod.POST,
                "/services/v1/ai/anomaly/" + scenarioId + "?windowDays=30&recentWindow=7", withAuth(null));
        Assertions.assertTrue(parse(anomaly, "异因分析").getBooleanValue("success"), anomaly.getBody());
        Assertions.assertNotNull(parse(anomaly, "异因分析").getJSONObject("data")
                .getJSONObject("report").getJSONArray("strategies"), anomaly.getBody());

        // v6.0 规则巡检（零 Token）：不传可选参数走默认值——recentDays 曾在此路径拆箱 NPE（回归守卫）
        ResponseEntity<String> health = exchange(HttpMethod.POST,
                "/services/v1/ai/health-check/" + scenarioId, withAuth(null));
        JSONObject healthJson = parse(health, "规则巡检");
        Assertions.assertTrue(healthJson.getBooleanValue("success"), health.getBody());
        Assertions.assertNotNull(healthJson.getJSONObject("data").getJSONObject("report"), health.getBody());

        // v6.1 NL 起草：fence 包裹 JSON → 容错解析 → 双闸门（字段/特征均为模板字典合法名）→ 草稿
        ResponseEntity<String> draft = exchange(HttpMethod.POST,
                "/services/v1/ai/draft-rule/" + scenarioId,
                withAuth("{\"description\":\"单笔金额大于 4000 的交易加 20 分\"}"));
        JSONObject draftJson = parse(draft, "NL 起草");
        Assertions.assertTrue(draftJson.getBooleanValue("success"), draft.getBody());
        Assertions.assertTrue(draftJson.getJSONObject("data").getBooleanValue("success"),
                "草稿应通过双闸门: " + draft.getBody());
        Assertions.assertEquals("大额交易",
                draftJson.getJSONObject("data").getJSONObject("draft").getString("label"), draft.getBody());
    }

    @Test
    @Order(6)
    void step6_distributionWatch() {
        // v6.2 特征分布监控：混合清单（合法字段 + 合法特征 + 不存在字段），零 Token 现算
        // 不可聚合项进 unavailable 容错；监控结果 AI 解读命中 SSE 桩
        String body = "{\"items\":["
                + "{\"kind\":\"FIELD\",\"name\":\"amount\"},"
                + "{\"kind\":\"FEATURE\",\"name\":\"tran_ip_1_day_qty\"},"
                + "{\"kind\":\"FIELD\",\"name\":\"notExistField\"}"
                + "],\"windowDays\":30,\"recentWindow\":7,\"shiftThreshold\":0.2,\"minCount\":50}";
        ResponseEntity<String> watch = exchange(HttpMethod.POST,
                "/services/v1/ai/distribution/" + scenarioId, withAuth(body));
        JSONObject watchJson = parse(watch, "特征分布监控");
        Assertions.assertTrue(watchJson.getBooleanValue("success"), watch.getBody());
        JSONObject report = watchJson.getJSONObject("data").getJSONObject("report");
        Assertions.assertNotNull(report, watch.getBody());
        Assertions.assertTrue(report.getIntValue("checked") >= 2, "至少应检查 amount 与特征: " + report);
        Assertions.assertTrue(report.getJSONArray("unavailable").stream()
                .anyMatch(u -> String.valueOf(u).contains("notExistField")), "不存在字段应进 unavailable: " + report);
        // 合法监控项必须真正聚合成功（曾因空窗 null 分位 NPE 静默进 unavailable 而 CI 照绿）
        Assertions.assertTrue(report.getJSONArray("unavailable").stream()
                        .noneMatch(u -> String.valueOf(u).startsWith("f_amount")
                                || String.valueOf(u).startsWith("ft_tran_ip")),
                "合法监控项不应聚合失败: " + report);

        ResponseEntity<String> explain = exchange(HttpMethod.POST,
                "/services/v1/ai/distribution/" + scenarioId + "/explain", withAuth(body));
        Assertions.assertEquals(200, explain.getStatusCode().value(), explain.getBody());
        Assertions.assertTrue(explain.getBody().contains("[DONE]"), explain.getBody());
    }

    @Test
    @Order(7)
    void step7_disable() {
        // 停用 → status=false（清理 + 降级约定回归）
        Map<String, Object> disable = new HashMap<>();
        disable.put("baseUrl", "http://localhost:" + stubPort + "/v1");
        disable.put("plainApiKey", "sk-it-stub");
        disable.put("model", "stub-model");
        disable.put("timeoutMs", 10000);
        disable.put("status", 0);
        ResponseEntity<String> save = exchange(HttpMethod.PUT, "/services/v1/ai/config",
                withAuth(new JSONObject(disable).toJSONString()));
        Assertions.assertTrue(parse(save, "停用保存").getBooleanValue("success"), save.getBody());
        ResponseEntity<String> status = exchange(HttpMethod.GET, "/services/v1/ai/config/status", withAuth(null));
        Assertions.assertTrue(parse(status, "status").getJSONObject("data").getBooleanValue("enabled")
                == false, status.getBody());
        if (stub != null) {
            stub.stop(0);
        }
    }

    private HttpEntity<Object> form(String... kv) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_FORM_URLENCODED);
        org.springframework.util.LinkedMultiValueMap<String, String> form = new org.springframework.util.LinkedMultiValueMap<>();
        for (int i = 0; i + 1 < kv.length; i += 2) {
            form.add(kv[i], kv[i + 1]);
        }
        return new HttpEntity<>(form, headers);
    }
}
