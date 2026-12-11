package com.pgmmers.radar.test;

import com.pgmmers.radar.model.vo.ai.AiConfigVO;
import com.pgmmers.radar.service.ai.client.OpenAiCompatClient;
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
import java.util.concurrent.atomic.AtomicInteger;

/**
 * L1 纯单测（v6.0 基座）：OpenAiCompatClient SSE 解析 / 错误映射 / 探活重试。
 * 桩用 JDK 内置 com.sun.net.httpserver 手写 SSE，零新 test 依赖。
 */
public class OpenAiCompatClientTest {

    private HttpServer server;
    private final List<String> lastBodies = new ArrayList<>();

    @BeforeEach
    public void setUp() throws IOException {
        server = HttpServer.create(new InetSocketAddress(0), 0);
        server.start();
    }

    @AfterEach
    public void tearDown() {
        server.stop(0);
    }

    private String baseUrl() {
        return "http://localhost:" + server.getAddress().getPort() + "/v1";
    }

    private AiConfigVO config() {
        AiConfigVO cfg = new AiConfigVO();
        cfg.setBaseUrl(baseUrl());
        cfg.setPlainApiKey("sk-test");
        cfg.setModel("stub-model");
        cfg.setTimeoutMs(5000);
        cfg.setTemperature(0.2);
        cfg.setMaxTokens(64);
        return cfg;
    }

    /** SSE 帧桩：按行返回给定帧。 */
    private void stub(int status, List<String> frames, AtomicInteger counter) {
        server.createContext("/v1/chat/completions", (HttpExchange exchange) -> {
            lastBodies.add(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            byte[] body = String.join("\n", frames).getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "text/event-stream");
            exchange.sendResponseHeaders(status, body.length);
            try (OutputStream out = exchange.getResponseBody()) {
                out.write(body);
            }
            if (counter != null) {
                counter.incrementAndGet();
            }
            exchange.close();
        });
    }

    @Test
    @DisplayName("流式解析：delta 聚合 + usage 采集 + [DONE] 终止")
    public void streamAggregatesDeltasAndUsage() {
        stub(200, List.of(
                "data: {\"choices\":[{\"delta\":{\"content\":\"交易\"}}]}",
                "",
                "data: {\"choices\":[{\"delta\":{\"content\":\"命中规则\"}}]}",
                "data: {\"choices\":[],\"usage\":{\"prompt_tokens\":10,\"completion_tokens\":4}}",
                "data: [DONE]",
                "data: {\"choices\":[{\"delta\":{\"content\":\"不应出现\"}}]}"), null);
        List<String> deltas = new ArrayList<>();
        OpenAiCompatClient.ChatResult result = new OpenAiCompatClient()
                .chatStream(config(), OpenAiCompatClient.messages("sys", "user"), deltas::add);
        Assertions.assertEquals("交易命中规则", result.text());
        Assertions.assertEquals(2, deltas.size());
        Assertions.assertEquals(10, result.promptTokens());
        Assertions.assertEquals(4, result.completionTokens());
    }

    @Test
    @DisplayName("HTTP 500：错误映射含状态码")
    public void httpErrorMapped() {
        stub(500, List.of("data: {\"error\":{\"message\":\"boom\"}}"), null);
        IllegalStateException e = Assertions.assertThrows(IllegalStateException.class,
                () -> new OpenAiCompatClient().chatStream(config(),
                        OpenAiCompatClient.messages("s", "u"), d -> {}));
        Assertions.assertTrue(e.getMessage().contains("500"), e.getMessage());
    }

    @Test
    @DisplayName("探活：失败重试 1 次（首次 500，第二次 200）")
    public void probeRetriesOnce() {
        AtomicInteger calls = new AtomicInteger();
        stub(200, List.of("data: {\"choices\":[{\"delta\":{}}]}"), calls);
        // 同一 context 无法按调用切换状态码：用计数器在 handler 内首问返回 500
        server.removeContext("/v1/chat/completions");
        server.createContext("/v1/chat/completions", (HttpExchange exchange) -> {
            calls.incrementAndGet();
            int status = calls.get() == 1 ? 500 : 200;
            byte[] body = status == 500
                    ? "{\"error\":\"first fails\"}".getBytes(StandardCharsets.UTF_8)
                    : "{}".getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(status, body.length);
            try (OutputStream out = exchange.getResponseBody()) {
                out.write(body);
            }
            exchange.close();
        });
        long latency = new OpenAiCompatClient().probe(config());
        Assertions.assertTrue(latency >= 0);
        Assertions.assertEquals(2, calls.get(), "探活应恰好重试一次");
    }

    @Test
    @DisplayName("请求体：stream=true + stream_options.include_usage；思考模式默认关闭（不带 enable_thinking）")
    public void requestPayloadShape() {
        stub(200, List.of("data: [DONE]"), null);
        new OpenAiCompatClient().chatStream(config(),
                OpenAiCompatClient.messages("s", "u"), d -> {});
        Assertions.assertEquals(1, lastBodies.size());
        String body = lastBodies.get(0);
        Assertions.assertTrue(body.contains("\"stream\":true"), body);
        Assertions.assertTrue(body.contains("include_usage"), body);
        Assertions.assertTrue(body.contains("stub-model"), body);
        Assertions.assertTrue(body.contains("Bearer") == false, "鉴权应在头不在体");
        Assertions.assertFalse(body.contains("enable_thinking"), "思考模式默认关闭不应携带参数");
    }

    @Test
    @DisplayName("思考模式开启：payload 附 enable_thinking=true")
    public void reasoningFlagIncludedWhenEnabled() {
        stub(200, List.of("data: [DONE]"), null);
        AiConfigVO cfg = config();
        cfg.setReasoning(1);
        new OpenAiCompatClient().chatStream(cfg,
                OpenAiCompatClient.messages("s", "u"), d -> {});
        Assertions.assertTrue(lastBodies.get(0).contains("\"enable_thinking\":true"), lastBodies.get(0));
    }

    // ===== v7.0 本地化：/models 拉取 =====

    @Test
    @DisplayName("模型列表：解析 data[].id（Ollama/vLLM 同构，空 id 跳过）")
    public void listModelsParsesIds() {
        final String[] lastAuth = {null};
        server.createContext("/v1/models", (HttpExchange exchange) -> {
            lastAuth[0] = exchange.getRequestHeaders().getFirst("Authorization");
            byte[] body = ("{\"object\":\"list\",\"data\":[{\"id\":\"qwen2.5:14b\"},"
                    + "{\"id\":\"llama3:8b\"},{\"id\":\"\"}]}").getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, body.length);
            try (OutputStream out = exchange.getResponseBody()) {
                out.write(body);
            }
            exchange.close();
        });
        List<String> models = new OpenAiCompatClient().listModels(config());
        Assertions.assertEquals(List.of("qwen2.5:14b", "llama3:8b"), models);
        Assertions.assertEquals("Bearer sk-test", lastAuth[0]);
    }

    @Test
    @DisplayName("模型列表：404 抛 AiEndpointException（带状态码，供可读化翻译）")
    public void listModelsErrorTyped() {
        server.createContext("/v1/models", (HttpExchange exchange) -> {
            byte[] body = "{\"error\":\"not found\"}".getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(404, body.length);
            try (OutputStream out = exchange.getResponseBody()) {
                out.write(body);
            }
            exchange.close();
        });
        OpenAiCompatClient.AiEndpointException e = Assertions.assertThrows(
                OpenAiCompatClient.AiEndpointException.class,
                () -> new OpenAiCompatClient().listModels(config()));
        Assertions.assertEquals(404, e.getStatus());
    }

    @Test
    @DisplayName("模型列表：apiKey 为空不带鉴权头（本地模型无鉴权形态）")
    public void listModelsOmitsAuthHeaderWhenKeyBlank() {
        final boolean[] hasAuth = {false};
        server.createContext("/v1/models", (HttpExchange exchange) -> {
            hasAuth[0] = exchange.getRequestHeaders().getFirst("Authorization") != null;
            byte[] body = "{\"data\":[]}".getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, body.length);
            try (OutputStream out = exchange.getResponseBody()) {
                out.write(body);
            }
            exchange.close();
        });
        AiConfigVO cfg = config();
        cfg.setPlainApiKey("");
        List<String> models = new OpenAiCompatClient().listModels(cfg);
        Assertions.assertTrue(models.isEmpty());
        Assertions.assertFalse(hasAuth[0], "空 key 不应携带 Authorization 头");
    }
}
