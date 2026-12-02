package com.pgmmers.radar.service.ai;

import com.pgmmers.radar.config.EngineMetrics;
import com.pgmmers.radar.model.vo.ai.AiConfigVO;
import com.pgmmers.radar.service.ai.client.OpenAiCompatClient;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.function.Consumer;

/**
 * AI 聊天统一入口（v6.0 基座）：配置获取 + Micrometer 埋点
 * （radar_ai_requests_total{feature,outcome}、radar_ai_duration_seconds{feature}）。
 * 未配置/停用时抛 {@link AiNotConfiguredException}，由控制器转为明确错误码。
 *
 * @since 6.0.0
 */
@Service
public class AiChatService {

    private static final Logger logger = LoggerFactory.getLogger(AiChatService.class);

    public static final String FEATURE_DECISION_EXPLAIN = "decision_explain";
    public static final String FEATURE_HEALTH_EXPLAIN = "health_explain";
    public static final String FEATURE_ANOMALY_EXPLAIN = "anomaly_explain";
    public static final String FEATURE_DRAFT_RULE = "draft_rule";

    /** AI 未配置/停用（控制器转为 409 明确错误码，前端据此隐藏 AI 入口）。 */
    public static class AiNotConfiguredException extends RuntimeException {
        public AiNotConfiguredException(String message) {
            super(message);
        }
    }

    /** LLM 调用失败（探活两次/流式中断/HTTP 非 2xx）。 */
    public static class AiCallException extends RuntimeException {
        public AiCallException(String message) {
            super(message);
        }
    }

    @Autowired
    private AiConfigService aiConfigService;

    @Autowired
    private OpenAiCompatClient client;

    @Autowired
    private EngineMetrics engineMetrics;

    /** 当前生效配置（apiKey 已解密），未启用抛 {@link AiNotConfiguredException}。 */
    public AiConfigVO requireConfig() {
        AiConfigVO config = aiConfigService.activeConfig();
        if (config == null) {
            throw new AiNotConfiguredException("AI 助手未配置或已停用");
        }
        return config;
    }

    /**
     * 流式对话：增量经 onDelta 回调（SSE 透传），返回聚合文本。
     * outcome: success / error 计数；异常统一包装为 {@link AiCallException}。
     */
    public String streamChat(String feature, AiConfigVO config, List<OpenAiCompatClient.ChatMessage> messages,
                             Consumer<String> onDelta) {
        long start = System.currentTimeMillis();
        try {
            OpenAiCompatClient.ChatResult result = client.chatStream(config, messages, onDelta);
            engineMetrics.recordAiRequest(feature, "success");
            logger.info("ai chat done, feature={}, promptTokens={}, completionTokens={}",
                    feature, result.promptTokens(), result.completionTokens());
            return result.text();
        } catch (Exception e) {
            engineMetrics.recordAiRequest(feature, "error");
            logger.warn("ai chat failed, feature={}, reason={}", feature, e.getMessage());
            throw e instanceof AiCallException ae ? ae : new AiCallException(e.getMessage());
        } finally {
            engineMetrics.recordAiDuration(feature, System.currentTimeMillis() - start);
        }
    }

    /**
     * 非流式对话（v6.1 NL 起草用，结构化输出无流式价值）。
     * 指标口径与流式一致（feature=draft_rule）。
     */
    public String chat(String feature, AiConfigVO config, List<OpenAiCompatClient.ChatMessage> messages) {
        long start = System.currentTimeMillis();
        try {
            OpenAiCompatClient.ChatResult result = client.chat(config, messages);
            engineMetrics.recordAiRequest(feature, "success");
            logger.info("ai chat done (non-stream), feature={}, promptTokens={}, completionTokens={}",
                    feature, result.promptTokens(), result.completionTokens());
            return result.text();
        } catch (Exception e) {
            engineMetrics.recordAiRequest(feature, "error");
            logger.warn("ai chat failed (non-stream), feature={}, reason={}", feature, e.getMessage());
            throw e instanceof AiCallException ae ? ae : new AiCallException(e.getMessage());
        } finally {
            engineMetrics.recordAiDuration(feature, System.currentTimeMillis() - start);
        }
    }
}
