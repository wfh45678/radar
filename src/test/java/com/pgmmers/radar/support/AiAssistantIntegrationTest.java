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

        // copy 交易模板 → build → enable
        HttpHeaders jsonHeaders = new HttpHeaders();
        jsonHeaders.set("x-auth-token", authToken);
        jsonHeaders.setContentType(MediaType.APPLICATION_JSON);
        ResponseEntity<String> copy = exchange(HttpMethod.POST, "/services/v1/scenario/copy",
                new HttpEntity<>("{\"id\":103,\"scenarioName\":\"it_ai_" + UNIQUE + "\",\"label\":\"" + LABEL + "\"}",
                        jsonHeaders));
        Assertions.assertTrue(parse(copy, "copy 模板").getBooleanValue("success"), copy.getBody());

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
        Assertions.assertNotNull(scenarioId, "copy 后未定位到新场景: " + list.getBody());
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
            if (page != null && page.getIntValue("total") > 0) {
                return;
            }
            Thread.sleep(2000);
        }
        Assertions.fail("事件 30s 内未出现在 ES 检索");
    }

    @Test
    @Order(4)
    void step4_configureStubAndExplain() throws Exception {
        // SSE 桩：两段 delta + usage + [DONE]
        stub = HttpServer.create(new InetSocketAddress(0), 0);
        stub.createContext("/v1/chat/completions", (HttpExchange exchange) -> {
            StringBuilder sse = new StringBuilder();
            sse.append("data: {\"choices\":[{\"delta\":{\"content\":\"" + STUB_MARKER.substring(0, 10) + "\"}}]}\n");
            sse.append("data: {\"choices\":[{\"delta\":{\"content\":\"" + STUB_MARKER.substring(10) + "\"}}]}\n");
            sse.append("data: {\"choices\":[],\"usage\":{\"prompt_tokens\":42,\"completion_tokens\":8}}\n");
            sse.append("data: [DONE]\n");
            byte[] body = sse.toString().getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "text/event-stream");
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
        Assertions.assertEquals("text/event-stream",
                explain.getHeaders().getFirst(org.springframework.http.HttpHeaders.CONTENT_TYPE));
        Assertions.assertTrue(explain.getBody().contains(STUB_MARKER), "SSE 内容缺失: " + explain.getBody());
        Assertions.assertTrue(explain.getBody().contains("[DONE]"), explain.getBody());
    }

    @Test
    @Order(5)
    void step5_probeAndDisable() {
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

        // 停用 → status=false（清理 + 降级约定回归）
        Map<String, Object> disable = new HashMap<>(config);
        disable.put("status", 0);
        disable.put("baseUrl", "http://localhost:" + stubPort + "/v1");
        disable.put("model", "stub-model");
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
