package com.pgmmers.radar.model.vo.ai;

/**
 * AI 助手配置 VO（v6.0 基座，BYOK）。
 *
 * <p>读方向：apiKey 为掩码形态（如 `sk-****abcd`），不回传明文；
 * 写方向：plainApiKey 非空则更换密钥（为空保留原 key）。</p>
 *
 * @since 6.0.0
 */
public class AiConfigVO {

    private Long id;
    private String baseUrl;
    /** 掩码后的 apiKey（只读返回） */
    private String apiKey;
    /** 明文 apiKey（只写入，接口不回传） */
    private String plainApiKey;
    private String model;
    private Integer timeoutMs;
    private Double temperature;
    private Integer maxTokens;
    private Integer maskSensitive;
    /** 思考模式（enable_thinking，默认关；仅对支持该参数的端点有效） */
    private Integer reasoning;
    private Integer status;
    /** 探活结果（仅 test 接口回填） */
    private Long latencyMs;
    private String testMessage;

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getBaseUrl() {
        return baseUrl;
    }

    public void setBaseUrl(String baseUrl) {
        this.baseUrl = baseUrl;
    }

    public String getApiKey() {
        return apiKey;
    }

    public void setApiKey(String apiKey) {
        this.apiKey = apiKey;
    }

    public String getPlainApiKey() {
        return plainApiKey;
    }

    public void setPlainApiKey(String plainApiKey) {
        this.plainApiKey = plainApiKey;
    }

    public String getModel() {
        return model;
    }

    public void setModel(String model) {
        this.model = model;
    }

    public Integer getTimeoutMs() {
        return timeoutMs;
    }

    public void setTimeoutMs(Integer timeoutMs) {
        this.timeoutMs = timeoutMs;
    }

    public Double getTemperature() {
        return temperature;
    }

    public void setTemperature(Double temperature) {
        this.temperature = temperature;
    }

    public Integer getMaxTokens() {
        return maxTokens;
    }

    public void setMaxTokens(Integer maxTokens) {
        this.maxTokens = maxTokens;
    }

    public Integer getMaskSensitive() {
        return maskSensitive;
    }

    public void setMaskSensitive(Integer maskSensitive) {
        this.maskSensitive = maskSensitive;
    }

    public Integer getReasoning() {
        return reasoning;
    }

    public void setReasoning(Integer reasoning) {
        this.reasoning = reasoning;
    }

    public Integer getStatus() {
        return status;
    }

    public void setStatus(Integer status) {
        this.status = status;
    }

    public Long getLatencyMs() {
        return latencyMs;
    }

    public void setLatencyMs(Long latencyMs) {
        this.latencyMs = latencyMs;
    }

    public String getTestMessage() {
        return testMessage;
    }

    public void setTestMessage(String testMessage) {
        this.testMessage = testMessage;
    }
}
