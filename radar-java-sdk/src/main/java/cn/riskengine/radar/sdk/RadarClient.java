package cn.riskengine.radar.sdk;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;

/**
 * Radar 实时风控决策引擎 Java 客户端（同步，零第三方依赖）。
 *
 * <p>只覆盖引擎调用侧：{@link #decide} / {@link #getScore} / {@link #syncLabel} /
 * {@link #syncStatus} / {@link #decideBatch}——**不含任何管理端 API**。</p>
 *
 * <p>重试语义与官方 Python SDK 对齐：仅「连接建立失败」自动重试（未到达服务端，
 * 重试安全）；读超时不重试（事件可能已到达并落库，防重复事件）。</p>
 *
 * <p>防重放头：每个请求自动携带 {@code X-Timestamp}（发送时刻 UTC epoch 秒）与
 * {@code X-Nonce}（每次尝试新生成 UUID）——服务端开启防重放开关（企业版
 * {@code radar.security.anti-replay.enabled}）时用于新鲜度与唯一性校验，未开启时
 * 服务端原样忽略这两个头，附加无害。调用方传入同名头优先于自动值。</p>
 *
 * <pre>{@code
 * try (RadarClient client = RadarClient.builder().baseUrl("http://radar-host:6580").build()) {
 *     DecisionResult decision = client.decide("<场景GUID>", "req-1",
 *             "{\"userId\":\"u1\",\"amount\":990}");
 *     decision.hitRules().forEach(r -> System.out.println(r.getKey() + " " + r.getDesc()));
 * }
 * }</pre>
 *
 * @since 1.0.0
 */
public class RadarClient implements AutoCloseable {

    /** 默认单请求超时（实时决策线上口径通常为百毫秒级，10s 是宽松开发默认值）。 */
    public static final int DEFAULT_TIMEOUT_MS = 10_000;
    /** 连接阶段失败的最大重试次数语义：默认 1 次。 */
    public static final int DEFAULT_RETRIES = 1;

    private final String baseUrl;
    private final Duration timeout;
    private final int retries;
    private final Map<String, String> headers;
    private final HttpClient http;

    private RadarClient(Builder builder) {
        if (builder.baseUrl == null || builder.baseUrl.isBlank()) {
            throw new IllegalArgumentException("baseUrl 不能为空");
        }
        this.baseUrl = builder.baseUrl.replaceAll("/+$", "");
        this.timeout = Duration.ofMillis(builder.timeoutMs);
        this.retries = Math.max(0, builder.retries);
        this.headers = new HashMap<>(builder.headers);
        this.headers.putIfAbsent("Content-Type", "application/json");
        this.http = HttpClient.newBuilder().connectTimeout(timeout).build();
    }

    public static Builder builder() {
        return new Builder();
    }

    public static final class Builder {
        private String baseUrl;
        private int timeoutMs = DEFAULT_TIMEOUT_MS;
        private int retries = DEFAULT_RETRIES;
        private final Map<String, String> headers = new LinkedHashMap<>();

        /** 引擎地址（如 http://radar-host:6580，必填）。 */
        public Builder baseUrl(String baseUrl) {
            this.baseUrl = baseUrl;
            return this;
        }

        public Builder timeoutMs(int timeoutMs) {
            this.timeoutMs = timeoutMs;
            return this;
        }

        public Builder retries(int retries) {
            this.retries = retries;
            return this;
        }

        /** 附加请求头（引擎默认无鉴权；网关/反代鉴权场景传如 {"X-API-KEY":"..."}）。
         *  SDK 每请求自动携带防重放头 X-Timestamp/X-Nonce（服务端未开启防重放时忽略），
         *  传入同名头即覆盖自动值（高级用法：nonce 撞车会被服务端拒，风险自负）。 */
        public Builder headers(Map<String, String> headers) {
            this.headers.putAll(headers);
            return this;
        }

        public RadarClient build() {
            return new RadarClient(this);
        }
    }

    // ===== 实时决策 =====

    /**
     * 单笔实时决策（{@code POST /services/v1/upload}）。
     *
     * @param guid      场景 GUID（管理端场景详情可见）
     * @param reqId     请求流水号（幂等键；传 null 自动生成 UUID）
     * @param eventJson 事件字段 JSON 字符串（与场景字段定义一致；调用方自行序列化）
     * @return 决策结果（含 hitsDetail 命中明细）
     * @throws RadarConnectionException 网络/超时
     * @throws RadarAuthException       401/403
     * @throws RadarApiException        success=false（msg 含原因）或 HTTP 4xx/5xx
     * @throws RadarResponseException   响应不可解析
     */
    public DecisionResult decide(String guid, String reqId, String eventJson) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("guid", guid);
        body.put("reqId", reqId == null ? UUID.randomUUID().toString() : reqId);
        body.put("jsonInfo", MiniJson.parse(eventJson));
        Map<String, Object> payload = request("POST", "/services/v1/upload", MiniJson.write(body));
        DecisionResult result = new DecisionResult(payload);
        if (!result.isSuccess()) {
            throw new RadarApiException("决策失败: " + result.getMsg() + " (code=" + result.getCode() + ")",
                    result.getCode(), result.getMsg(), payload);
        }
        return result;
    }

    /**
     * 按流水号回查缓存的决策结果；结果过期（code=601）抛 RadarApiException。
     */
    public DecisionResult getScore(String scenarioGuid, String reqId) {
        Map<String, Object> payload = request(
                "GET", "/services/v1/getScore?scenarioGuid=" + urlEscape(scenarioGuid)
                        + "&reqId=" + urlEscape(reqId), null);
        DecisionResult result = new DecisionResult(payload);
        if (!result.isSuccess()) {
            throw new RadarApiException("结果查询失败: " + result.getMsg() + " (code=" + result.getCode() + ")",
                    result.getCode(), result.getMsg(), payload);
        }
        return result;
    }

    // ===== 标签 / 状态回流 =====

    /**
     * 推送决策标签（{@code POST /services/v1/syncLabel}，v7.4）。
     *
     * @param label FRAUD_CONFIRMED / FALSE_POSITIVE / INCONCLUSIVE
     * @return 服务端响应（data.id=标注行 id、data.overwritten=是否覆盖）
     */
    public Map<String, Object> syncLabel(String guid, String eventId, String label,
                                         String note, String source) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("guid", guid);
        body.put("eventId", eventId);
        body.put("label", label);
        if (note != null) {
            body.put("note", note);
        }
        if (source != null) {
            body.put("source", source);
        }
        Map<String, Object> payload = request("POST", "/services/v1/syncLabel", MiniJson.write(body));
        if (!Boolean.TRUE.equals(payload.get("success"))) {
            throw new RadarApiException("标签推送失败: " + payload.get("msg"), null,
                    String.valueOf(payload.get("msg")), payload);
        }
        @SuppressWarnings("unchecked")
        Map<String, Object> data = (Map<String, Object>) payload.get("data");
        return data == null ? Map.of() : data;
    }

    /**
     * 事件状态回写（{@code POST /services/v1/syncStatus}）：status≠1 的事件退出 AGGREGATE 统计口径。
     *
     * @return data.updated 是否有事件被更新
     */
    public boolean syncStatus(String guid, String eventId, String status) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("guid", guid);
        body.put("eventId", eventId);
        body.put("status", status);
        Map<String, Object> payload = request("POST", "/services/v1/syncStatus", MiniJson.write(body));
        if (!Boolean.TRUE.equals(payload.get("success"))) {
            throw new RadarApiException("状态回写失败: " + payload.get("msg"), null,
                    String.valueOf(payload.get("msg")), payload);
        }
        @SuppressWarnings("unchecked")
        Map<String, Object> data = (Map<String, Object>) payload.get("data");
        Object updated = data == null ? null : data.get("updated");
        return Boolean.TRUE.equals(updated) || Integer.valueOf(1).equals(updated);
    }

    // ===== HTTP 与错误分类 =====

    private Map<String, Object> request(String method, String pathWithQuery, String jsonBody) {
        HttpResponse<String> response = sendWithRetry(method, pathWithQuery, jsonBody);
        int status = response.statusCode();
        if (status == 401 || status == 403) {
            throw new RadarAuthException("鉴权失败 (HTTP " + status + ")——检查网关/反代鉴权配置");
        }
        if (status >= 400) {
            throw new RadarApiException("引擎返回错误 (HTTP " + status + "): "
                    + snippet(response.body()), null, null, null);
        }
        try {
            Object parsed = MiniJson.parse(response.body());
            if (!(parsed instanceof Map)) {
                throw new RadarResponseException("响应结构不符（期望 JSON 对象）: " + snippet(response.body()));
            }
            @SuppressWarnings("unchecked")
            Map<String, Object> payload = (Map<String, Object>) parsed;
            return payload;
        } catch (RadarResponseException e) {
            throw e;
        } catch (Exception e) {
            throw new RadarResponseException(
                    "响应不是合法 JSON (HTTP " + status + ")——检查是否命中反向代理错误页: "
                            + snippet(response.body()));
        }
    }

    /** 连接建立失败可安全重试（服务端必然未收到请求）；读超时不重试（可能已落库，防重复事件）。
     *  请求在每次尝试内构造：防重放头 X-Timestamp/X-Nonce 必须按尝试新生成（nonce 契约=每次请求唯一）。 */
    private HttpResponse<String> sendWithRetry(String method, String pathWithQuery, String jsonBody) {
        int maxAttempts = retries + 1;
        for (int attempt = 0; attempt < maxAttempts; attempt++) {
            HttpRequest.Builder request = HttpRequest.newBuilder()
                    .uri(URI.create(baseUrl + pathWithQuery))
                    .timeout(timeout);
            headers.forEach(request::header);
            applyAntiReplayHeaders(request);
            request.method(method, jsonBody == null
                    ? HttpRequest.BodyPublishers.noBody()
                    : HttpRequest.BodyPublishers.ofString(jsonBody));
            try {
                return http.send(request.build(), HttpResponse.BodyHandlers.ofString());
            } catch (java.net.http.HttpTimeoutException e) {
                throw new RadarConnectionException(
                        "请求超时（读超时不自动重试——事件可能已到达服务端，请用新 reqId 重试）: " + e.getMessage(), e);
            } catch (IOException e) {
                if (attempt == maxAttempts - 1) {
                    throw new RadarConnectionException(
                            "无法连接 " + baseUrl + "（重试 " + retries + " 次后仍失败）: " + e.getMessage(), e);
                }
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                throw new RadarConnectionException("请求被中断", e);
            }
        }
        throw new RadarConnectionException("unreachable"); // 不可达
    }

    /** 防重放头按尝试新生成；用户 headers 中的同名键（任意大小写）优先于自动值。 */
    private void applyAntiReplayHeaders(HttpRequest.Builder request) {
        boolean userTimestamp = headers.keySet().stream().anyMatch(k -> k.equalsIgnoreCase("X-Timestamp"));
        boolean userNonce = headers.keySet().stream().anyMatch(k -> k.equalsIgnoreCase("X-Nonce"));
        if (!userTimestamp) {
            request.setHeader("X-Timestamp", Long.toString(System.currentTimeMillis() / 1000L));
        }
        if (!userNonce) {
            request.setHeader("X-Nonce", UUID.randomUUID().toString());
        }
    }

    private static String snippet(String body) {
        if (body == null) {
            return "";
        }
        String flat = body.replaceAll("\\s+", " ");
        return flat.length() > 200 ? flat.substring(0, 200) : flat;
    }

    private static String urlEscape(String value) {
        return java.net.URLEncoder.encode(value == null ? "" : value,
                java.nio.charset.StandardCharsets.UTF_8);
    }

    // ===== 批量 =====

    /** 单批请求（批量通道输入）。 */
    public record DecisionRequest(String guid, String reqId, String eventJson) {
        public DecisionRequest(String guid, String eventJson) {
            this(guid, null, eventJson);
        }
    }

    /** 批量结果：与输入等长顺序对齐；失败项为 RadarException（其余为 DecisionResult）。 */
    public List<Object> decideBatch(List<DecisionRequest> items, int maxWorkers) {
        List<Object> results = new ArrayList<>(items.size());
        for (int i = 0; i < items.size(); i++) {
            results.add(null);
        }
        java.util.concurrent.ExecutorService pool =
                java.util.concurrent.Executors.newFixedThreadPool(Math.max(1, maxWorkers));
        try {
            java.util.List<java.util.concurrent.Future<?>> futures = new ArrayList<>();
            for (int i = 0; i < items.size(); i++) {
                DecisionRequest item = items.get(i);
                int idx = i;
                futures.add(pool.submit(() -> {
                    try {
                        results.set(idx, decide(item.guid(), item.reqId(), item.eventJson()));
                    } catch (RadarException e) {
                        results.set(idx, e);
                    }
                }));
            }
            futures.forEach(f -> {
                try {
                    f.get();
                } catch (Exception e) {
                    throw new RadarException("批量执行中断: " + e.getMessage());
                }
            });
        } finally {
            pool.shutdown();
        }
        return results;
    }

    /** 批量压测扰动源（demo/压测示例用）：随机 reqId 后缀。 */
    public static String randomReqId() {
        return UUID.randomUUID().toString() + "-" + ThreadLocalRandom.current().nextInt(1000);
    }

    /**
     * 保留 try-with-resources 用法兼容（Java 17 的 HttpClient 无显式关闭语义，
     * 连接由 JDK 内部管理）；当前为空实现。
     */
    @Override
    public void close() {
        // no-op
    }
}
