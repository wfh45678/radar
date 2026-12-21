package cn.riskengine.radar.sdk;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** RadarClient L1 单测（JDK HttpServer 手写桩，零外部服务）：决策/异常分类/重试语义/标签回流/防重放头。 */
class RadarClientTest {

    private HttpServer server;
    private final AtomicInteger calls = new AtomicInteger();

    @BeforeEach
    void setUp() throws IOException {
        server = HttpServer.create(new InetSocketAddress(0), 0);
        server.start();
    }

    @AfterEach
    void tearDown() {
        server.stop(0);
    }

    private String baseUrl() {
        return "http://127.0.0.1:" + server.getAddress().getPort();
    }

    private void stub(String method, String path, int status, String body) {
        try {
            server.removeContext(path);
        } catch (Exception ignored) {
            // 首次注册无既有 context
        }
        server.createContext(path, (HttpExchange exchange) -> {
            if (!method.equals(exchange.getRequestMethod())) {
                exchange.sendResponseHeaders(405, -1);
                exchange.close();
                return;
            }
            byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(status, bytes.length);
            try (OutputStream out = exchange.getResponseBody()) {
                out.write(bytes);
            }
            calls.incrementAndGet();
            exchange.close();
        });
    }

    private static final String GOOD_DECISION = """
            {"success":true,"msg":"","code":"100","data":{},
             "features":{"f1":42},"strategies":{"s1":{"risk":"reject","finalScore":83}},
             "hitsDetail":{"s1":[{"key":"R001","value":80,"desc":"大额交易"}]},
             "respTimes":{"features":12,"strategies":5}}
            """;

    private RadarClient client() {
        return RadarClient.builder().baseUrl(baseUrl()).timeoutMs(2000).retries(0).build();
    }

    @Test
    @DisplayName("decide 成功：根级字段对象化 + hitRules 扁平 + 请求体形状")
    void decideParsesDecision() {
        stub("POST", "/services/v1/upload", 200, GOOD_DECISION);
        try (RadarClient client = client()) {
            DecisionResult decision = client.decide("g-1", "r-1", "{\"userId\":\"u1\",\"amount\":990}");
            assertTrue(decision.isSuccess());
            assertEquals("s1", decision.getStrategies().keySet().iterator().next());
            assertEquals(1, decision.hitRules().size());
            assertEquals("R001", decision.hitRules().get(0).getKey());
            assertEquals(80.0, decision.hitRules().get(0).getValue());
        }
    }

    @Test
    @DisplayName("业务失败 success=false → RadarApiException（msg/code 透出）")
    void businessFailureRaisesApiError() {
        stub("POST", "/services/v1/upload", 200,
                "{\"success\":false,\"msg\":\"参数校验不通过\",\"code\":\"100\",\"data\":{\"amount\":\"必填\"}}");
        try (RadarClient client = client()) {
            RadarApiException e = assertThrows(RadarApiException.class,
                    () -> client.decide("g-1", "r-1", "{}"));
            assertEquals("参数校验不通过", e.getMessage().substring("决策失败: ".length(),
                    "决策失败: 参数校验不通过".length()));
        }
    }

    @Test
    @DisplayName("HTTP 401 → RadarAuthException；500 → RadarApiException；非 JSON → RadarResponseException")
    void errorClassification() {
        try (RadarClient client = client()) {
            stub("POST", "/services/v1/upload", 401, "denied");
            assertThrows(RadarAuthException.class, () -> client.decide("g", "r", "{}"));

            stub("POST", "/services/v1/upload", 500, "boom");
            assertThrows(RadarApiException.class, () -> client.decide("g", "r", "{}"));

            stub("POST", "/services/v1/upload", 200, "<html>gateway</html>");
            assertThrows(RadarResponseException.class, () -> client.decide("g", "r", "{}"));
        }
    }

    @Test
    @DisplayName("读超时不重试（事件可能已到达，防重复落库）")
    void readTimeoutNotRetried() {
        server.createContext("/services/v1/upload", (HttpExchange exchange) -> {
            calls.incrementAndGet();
            try {
                Thread.sleep(1500);
            } catch (InterruptedException ignored) {
                // 桩侧睡眠被打断属预期
            }
            exchange.sendResponseHeaders(500, -1);
            exchange.close();
        });
        try (RadarClient client = RadarClient.builder()
                .baseUrl(baseUrl()).timeoutMs(200).retries(5).build()) {
            RadarConnectionException e = assertThrows(RadarConnectionException.class,
                    () -> client.decide("g", "r", "{}"));
            assertTrue(e.getMessage().contains("超时"), e.getMessage());
        }
        assertEquals(1, calls.get(), "读超时应只到达服务端一次");
    }

    @Test
    @DisplayName("getScore 正常与过期（601 → RadarApiException）")
    void getScoreSemantics() {
        stub("GET", "/services/v1/getScore", 200, GOOD_DECISION);
        try (RadarClient client = client()) {
            DecisionResult decision = client.getScore("g-1", "r-1");
            assertTrue(decision.isSuccess());
        }

        stub("GET", "/services/v1/getScore", 200,
                "{\"success\":false,\"msg\":\"reqId 已经过期.\",\"code\":\"601\",\"data\":{}}");
        try (RadarClient client = client()) {
            RadarApiException e = assertThrows(RadarApiException.class,
                    () -> client.getScore("g-1", "r-gone"));
            assertTrue(e.getMessage().contains("601"));
        }
    }

    @Test
    @DisplayName("syncLabel：body 形状与 data 透传")
    void syncLabelSemantics() {
        stub("POST", "/services/v1/syncLabel", 200,
                "{\"success\":true,\"data\":{\"id\":1,\"overwritten\":false}}");
        try (RadarClient client = client()) {
            Map<String, Object> data = client.syncLabel(GUID(), "E1",
                    "FRAUD_CONFIRMED", "人工核实", "case-system");
            assertEquals(1L, ((Number) data.get("id")).longValue());
            assertEquals(Boolean.FALSE, data.get("overwritten"));
        }
    }

    // ===== 防重放头（X-Timestamp / X-Nonce）=====

    private void recordAntiReplayHeaders(HttpExchange exchange, List<String> timestamps,
                                         List<String> nonces) throws IOException {
        timestamps.add(exchange.getRequestHeaders().getFirst("X-Timestamp"));
        nonces.add(exchange.getRequestHeaders().getFirst("X-Nonce"));
        byte[] bytes = GOOD_DECISION.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", "application/json");
        exchange.sendResponseHeaders(200, bytes.length);
        try (OutputStream out = exchange.getResponseBody()) {
            out.write(bytes);
        }
        exchange.close();
    }

    @Test
    @DisplayName("防重放头：每请求自动携带 X-Timestamp（epoch 秒）与 X-Nonce，连续两次 nonce 不同")
    void antiReplayHeadersAutoAttached() {
        List<String> timestamps = new ArrayList<>();
        List<String> nonces = new ArrayList<>();
        server.createContext("/services/v1/upload", (HttpExchange exchange) ->
                recordAntiReplayHeaders(exchange, timestamps, nonces));
        try (RadarClient client = client()) {
            client.decide("g", "r-1", "{}");
            client.decide("g", "r-2", "{}");
        }
        assertEquals(2, timestamps.size());
        long now = System.currentTimeMillis() / 1000L;
        for (String ts : timestamps) {
            assertTrue(ts != null && Math.abs(Long.parseLong(ts) - now) < 5,
                    "X-Timestamp 应为当前 UTC epoch 秒: " + ts);
        }
        assertNotEquals(nonces.get(0), nonces.get(1), "每次请求 nonce 必须不同");
    }

    @Test
    @DisplayName("防重放头：用户传入同名头优先，自动值不覆盖")
    void antiReplayUserHeadersWin() {
        List<String> timestamps = new ArrayList<>();
        List<String> nonces = new ArrayList<>();
        server.createContext("/services/v1/upload", (HttpExchange exchange) ->
                recordAntiReplayHeaders(exchange, timestamps, nonces));
        try (RadarClient client = RadarClient.builder().baseUrl(baseUrl())
                .timeoutMs(2000).retries(0)
                .headers(Map.of("X-Timestamp", "1700000000", "X-Nonce", "user-nonce")).build()) {
            client.decide("g", "r", "{}");
        }
        assertEquals("1700000000", timestamps.get(0));
        assertEquals("user-nonce", nonces.get(0));
    }

    @Test
    @DisplayName("防重放头：连接失败重试后第二次尝试 nonce 不同于首次")
    void antiReplayNonceRegeneratedOnRetry() {
        List<String> timestamps = new ArrayList<>();
        List<String> nonces = new ArrayList<>();
        AtomicInteger handlerCalls = new AtomicInteger();
        server.createContext("/services/v1/upload", (HttpExchange exchange) -> {
            nonces.add(exchange.getRequestHeaders().getFirst("X-Nonce"));
            if (handlerCalls.incrementAndGet() == 1) {
                // 首次尝试：不发响应直接断连 → 客户端 IOException → 安全重试
                exchange.close();
                return;
            }
            recordAntiReplayHeaders(exchange, timestamps, nonces);
        });
        try (RadarClient client = RadarClient.builder().baseUrl(baseUrl())
                .timeoutMs(2000).retries(1).build()) {
            DecisionResult decision = client.decide("g", "r", "{}");
            assertTrue(decision.isSuccess());
        }
        assertEquals(2, handlerCalls.get(), "连接失败应重试一次");
        assertEquals(1, timestamps.size(), "第二次尝试才成功应答");
        assertNotEquals(nonces.get(0), nonces.get(1), "重试必须生成新 nonce");
    }

    private String GUID() {
        return "GUID-1";
    }
}
