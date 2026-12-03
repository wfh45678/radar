package com.pgmmers.radar.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import java.math.BigDecimal;
import java.util.Date;

/**
 * AI 助手配置（v6.0 基座，单行）：OpenAI 兼容协议 BYOK——baseUrl/apiKey/model。
 * API_KEY 为 AES-GCM 密文（密钥 RADAR_AI_SECRET 环境变量或 radar.ai.secret 配置）。
 *
 * @since 6.0.0
 */
@TableName("engine_ai_config")
public class AiConfigPO {

    @TableId(value = "ID", type = IdType.AUTO)
    private Long id;

    @TableField("BASE_URL")
    private String baseUrl;

    @TableField("API_KEY")
    private String apiKey;

    @TableField("MODEL")
    private String model;

    @TableField("TIMEOUT_MS")
    private Integer timeoutMs;

    @TableField("TEMPERATURE")
    private BigDecimal temperature;

    @TableField("MAX_TOKENS")
    private Integer maxTokens;

    @TableField("MASK_SENSITIVE")
    private Integer maskSensitive;

    @TableField("REASONING")
    private Integer reasoning;

    @TableField("STATUS")
    private Integer status;

    @TableField("CREATE_TIME")
    private Date createTime;

    @TableField("UPDATE_TIME")
    private Date updateTime;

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

    public BigDecimal getTemperature() {
        return temperature;
    }

    public void setTemperature(BigDecimal temperature) {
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

    public Date getCreateTime() {
        return createTime;
    }

    public void setCreateTime(Date createTime) {
        this.createTime = createTime;
    }

    public Date getUpdateTime() {
        return updateTime;
    }

    public void setUpdateTime(Date updateTime) {
        this.updateTime = updateTime;
    }
}
