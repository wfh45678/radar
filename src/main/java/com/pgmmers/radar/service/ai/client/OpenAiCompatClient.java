package com.pgmmers.radar.service.ai.client;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pgmmers.radar.model.vo.ai.AiConfigVO;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.client.ClientHttpResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.function.Consumer;

/**
 * OpenAI 兼容协议 LLM 客户端（v6.0 基座）：`{baseUrl}/chat/completions`，
 * Spring RestClient 手写 SSE 解析——覆盖 OpenAI/DeepSeek/Qwen/GLM/Ollama/vLLM，
 * 零新依赖（不引 spring-ai/langchain4j）。
 *
 * <p>流式：逐行解析 `data:` 帧，聚合 delta.content，`[DONE]` 终止；
 * 开启 stream_options.include_usage 尽力采集 token 用量（无则 0）。
 * 探活：非流式 max_tokens=1，失败重试 1 次；流式不重试。
 * v7.0 本地化：新增 `/models` 拉取模型列表；每次出访打 DEBUG 日志
 * （`ai outbound ->`）供网络隔离验证——除 baseUrl 指向的端点外零外网调用。</p>
 *
 * @since 6.0.0
 */
@Component
public class OpenAiCompatClient {

    private static final Logger logger = LoggerFactory.getLogger(OpenAiCompatClient.class);

    private static final ObjectMapper MAPPER = new ObjectMapper();

    /** 端点 HTTP 错误（携带状态码，供上层翻译为可读原因）。 */
    public static class AiEndpointException extends IllegalStateException {
        private final int status;

        public AiEndpointException(int status, String message) {
            super(message);
            this.status = status;
        }

        public int getStatus() {
            return status;
        }
    }

    /** 单条对话消息（role: system/user）。 */
    public record ChatMessage(String role, String content) {
        public static ChatMessage system(String content) {
            return new ChatMessage("system", content);
        }

        public static ChatMessage user(String content) {
            return new ChatMessage("user", content);
        }
    }

    /** 流式调用结果（聚合文本 + 尽力采集的 token 用量）。 */
    public record ChatResult(String text, long promptTokens, long completionTokens) {
    }

    /**
     * 流式对话：POST stream=true，边收边回调 onDelta（每收到一段 delta.content 触发一次），
     * 返回聚合结果。连接/读超时取 cfg.timeoutMs；HTTP 非 2xx 抛 IllegalStateException（含状态码与响应片段）。
     */
    public ChatResult chatStream(AiConfigVO cfg, List<ChatMessage> messages, Consumer<String> onDelta) {
        RestClient client = buildClient(cfg);
        Map<String, Object> payload = basePayload(cfg, messages);
        payload.put("stream", true);
        payload.put("stream_options", Map.of("include_usage", true));
        StringBuilder text = new StringBuilder();
        long[] usage = new long[2];
        logger.debug("ai outbound -> POST {}/chat/completions (stream)", cfg.getBaseUrl());
        client.post()
                .uri("/chat/completions")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + cfg.getPlainApiKey())
                .contentType(MediaType.APPLICATION_JSON)
                .body(payload)
                .exchange((request, response) -> {
                    if (response.getStatusCode().isError()) {
                        throw toError("流式对话", response);
                    }
                    parseStream(response.getBody(), delta -> {
                        text.append(delta);
                        if (onDelta != null) {
                            onDelta.accept(delta);
                        }
                    }, usage);
                    return null;
                });
        return new ChatResult(text.toString(), usage[0], usage[1]);
    }

    /**
     * 探活：非流式 1-token 请求，返回延迟毫秒；失败重试 1 次。
     * 返回 null 表示两次均失败（由调用方组装错误信息）。
     */
    public long probe(AiConfigVO cfg) {
        long start = System.currentTimeMillis();
        RestClient client = buildClient(cfg);
        logger.debug("ai outbound -> POST {}/chat/completions (probe)", cfg.getBaseUrl());
        Map<String, Object> payload = Map.of(
                "model", cfg.getModel(),
                "messages", List.of(ChatMessage.user("ping")),
                "max_tokens", 1,
                "stream", false);
        IllegalStateException last = null;
        for (int attempt = 0; attempt < 2; attempt++) {
            try {
                client.post()
                        .uri("/chat/completions")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + cfg.getPlainApiKey())
                        .contentType(MediaType.APPLICATION_JSON)
                        .body(payload)
                        .exchange((request, response) -> {
                            if (response.getStatusCode().isError()) {
                                throw toError("探活", response);
                            }
                            return null;
                        });
                return System.currentTimeMillis() - start;
            } catch (IllegalStateException e) {
                last = e;
                logger.warn("ai probe attempt {} failed: {}", attempt + 1, e.getMessage());
            }
        }
        throw last;
    }

    private RestClient buildClient(AiConfigVO cfg) {
        int timeout = cfg.getTimeoutMs() == null ? 60000 : cfg.getTimeoutMs();
        org.springframework.http.client.SimpleClientHttpRequestFactory factory =
                new org.springframework.http.client.SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(timeout);
        factory.setReadTimeout(timeout);
        return RestClient.builder()
                .baseUrl(cfg.getBaseUrl())
                .requestFactory(factory)
                .build();
    }

    private IllegalStateException toError(String action, ClientHttpResponse response) throws IOException {
        byte[] body = response.getBody().readAllBytes();
        String snippet = new String(body, 0, Math.min(body.length, 300), StandardCharsets.UTF_8);
        return new AiEndpointException(response.getStatusCode().value(),
                action + "失败: HTTP " + response.getStatusCode().value() + " " + snippet);
    }

    /**
     * 拉取端点模型列表（v7.0 本地化）：GET `{baseUrl}/models`，
     * OpenAI 兼容响应 `{data:[{id}]}`（Ollama/vLLM 同构）。
     * apiKey 为空时不带鉴权头（本地模型常见无鉴权形态）。
     */
    public List<String> listModels(AiConfigVO cfg) {
        RestClient client = buildClient(cfg);
        logger.debug("ai outbound -> GET {}/models", cfg.getBaseUrl());
        List<String> models = new ArrayList<>();
        String key = cfg.getPlainApiKey();
        if (key != null && !key.isBlank()) {
            client.get().uri("/models")
                    .header(HttpHeaders.AUTHORIZATION, "Bearer " + key)
                    .exchange((req, response) -> readModelsInto(models, response));
        } else {
            client.get().uri("/models")
                    .exchange((req, response) -> readModelsInto(models, response));
        }
        return models;
    }

    /** 解析 /models 响应体到 models（OpenAI 兼容 {data:[{id}]}）。 */
    private Void readModelsInto(List<String> models, ClientHttpResponse response) throws IOException {
        if (response.getStatusCode().isError()) {
            throw toError("模型列表", response);
        }
        JsonNode root = MAPPER.readTree(response.getBody().readAllBytes());
        for (JsonNode item : root.path("data")) {
            String id = item.path("id").asText(null);
            if (id != null && !id.isEmpty()) {
                models.add(id);
            }
        }
        return null;
    }

    /**
     * SSE 帧解析：`data: {...}` 逐行读取，聚合 `choices[0].delta.content`，
     * `[DONE]` 终止；`usage` 尽力采集（usage[0]=prompt，usage[1]=completion）。
     */
    void parseStream(java.io.InputStream body, Consumer<String> onDelta, long[] usage) throws IOException {
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(body, StandardCharsets.UTF_8))) {
            String line;
            while ((line = reader.readLine()) != null) {
                if (!line.startsWith("data:")) {
                    continue;
                }
                String data = line.substring(5).trim();
                if (data.isEmpty() || "[DONE]".equals(data)) {
                    if ("[DONE]".equals(data)) {
                        break;
                    }
                    continue;
                }
                try {
                    JsonNode chunk = MAPPER.readTree(data);
                    JsonNode delta = chunk.path("choices").path(0).path("delta").path("content");
                    if (!delta.isMissingNode() && !delta.isNull()) {
                        String piece = delta.asText();
                        if (!piece.isEmpty()) {
                            onDelta.accept(piece);
                        }
                    }
                    JsonNode usageNode = chunk.path("usage");
                    if (usageNode.isObject()) {
                        usage[0] = usageNode.path("prompt_tokens").asLong(usage[0]);
                        usage[1] = usageNode.path("completion_tokens").asLong(usage[1]);
                    }
                } catch (Exception e) {
                    logger.warn("sse frame parse skipped: {}", e.getMessage());
                }
            }
        }
    }

    /**
     * 非流式对话（v6.1 NL 起草用）：一次返回完整回复文本 + token 用量。
     * HTTP 非 2xx 抛 IllegalStateException（同流式口径）。
     */
    public ChatResult chat(AiConfigVO cfg, List<ChatMessage> messages) {
        RestClient client = buildClient(cfg);
        Map<String, Object> payload = basePayload(cfg, messages);
        logger.debug("ai outbound -> POST {}/chat/completions", cfg.getBaseUrl());
        long[] usage = new long[2];
        StringBuilder text = new StringBuilder();
        client.post()
                .uri("/chat/completions")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + cfg.getPlainApiKey())
                .contentType(MediaType.APPLICATION_JSON)
                .body(payload)
                .exchange((request, response) -> {
                    if (response.getStatusCode().isError()) {
                        throw toError("对话", response);
                    }
                    try {
                        JsonNode root = MAPPER.readTree(response.getBody().readAllBytes());
                        JsonNode content = root.path("choices").path(0).path("message").path("content");
                        if (!content.isMissingNode() && !content.isNull()) {
                            text.append(content.asText());
                        }
                        JsonNode usageNode = root.path("usage");
                        if (usageNode.isObject()) {
                            usage[0] = usageNode.path("prompt_tokens").asLong(0);
                            usage[1] = usageNode.path("completion_tokens").asLong(0);
                        }
                    } catch (IOException e) {
                        throw new IllegalStateException("响应解析失败: " + e.getMessage(), e);
                    }
                    return null;
                });
        return new ChatResult(text.toString(), usage[0], usage[1]);
    }

    /** 组装公共 payload（模型/消息/温度/输出上限）；思考模式开时附 enable_thinking=true（OpenAI 兼容生态通用参数）。 */
    private Map<String, Object> basePayload(AiConfigVO cfg, List<ChatMessage> messages) {
        java.util.HashMap<String, Object> payload = new java.util.HashMap<>();
        payload.put("model", cfg.getModel());
        payload.put("messages", messages);
        payload.put("temperature", cfg.getTemperature() == null ? 0.2 : cfg.getTemperature());
        payload.put("max_tokens", cfg.getMaxTokens() == null ? 1024 : cfg.getMaxTokens());
        if (cfg.getReasoning() != null && cfg.getReasoning() == 1) {
            payload.put("enable_thinking", true);
        }
        return payload;
    }

    /** 便捷：单轮 system+user 消息列表。 */
    public static List<ChatMessage> messages(String system, String user) {
        List<ChatMessage> list = new ArrayList<>();
        if (system != null && !system.isEmpty()) {
            list.add(ChatMessage.system(system));
        }
        list.add(ChatMessage.user(user));
        return list;
    }
}
