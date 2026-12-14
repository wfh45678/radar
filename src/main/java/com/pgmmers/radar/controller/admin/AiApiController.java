package com.pgmmers.radar.controller.admin;

import com.pgmmers.radar.model.vo.ai.AiConfigVO;
import com.pgmmers.radar.service.ai.AiChatService;
import com.pgmmers.radar.service.ai.AiConfigService;
import com.pgmmers.radar.service.ai.AnomalyAnalysisService;
import com.pgmmers.radar.service.ai.DecisionExplainService;
import com.pgmmers.radar.service.ai.DistributionWatchService;
import com.pgmmers.radar.service.ai.RuleDraftService;
import com.pgmmers.radar.service.ai.RuleHealthCheckService;
import com.pgmmers.radar.service.ai.client.OpenAiCompatClient;
import com.pgmmers.radar.service.common.CommonResult;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.Supplier;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/**
 * AI 风控助手 API（v6.0 基座 + 决策解释 + 规则健康巡检）。
 * 全部挂 /services/v1/ai/**，走现有 JWT AuthInterceptor（不给引擎端匿名接口开口子）。
 * SSE 响应头 X-Accel-Buffering: no（nginx 反代不缓冲，见 operations.md）；
 * 全部 LLM 调用按钮触发，未配置 AI 时配置接口正常、解释/解读接口 409。
 *
 * @since 6.0.0
 */
@RestController
@RequestMapping("/services/v1/ai")
public class AiApiController {

    /** SSE 流式输出线程池（daemon：容器关闭不阻塞；编译目标 17 无虚拟线程 API）。 */
    private final ExecutorService sseExecutor = Executors.newCachedThreadPool(r -> {
        Thread t = new Thread(r, "ai-sse");
        t.setDaemon(true);
        return t;
    });

    @Autowired
    private AiConfigService aiConfigService;

    @Autowired
    private AiChatService aiChatService;

    @Autowired
    private DecisionExplainService decisionExplainService;

    @Autowired
    private RuleHealthCheckService ruleHealthCheckService;

    @Autowired
    private AnomalyAnalysisService anomalyAnalysisService;

    @Autowired
    private RuleDraftService ruleDraftService;

    @Autowired
    private DistributionWatchService distributionWatchService;

    // ===== T1 配置 =====

    @GetMapping("/config")
    public CommonResult getConfig() {
        CommonResult result = new CommonResult();
        result.getData().put("config", aiConfigService.getConfig());
        result.setSuccess(true);
        return result;
    }

    @PutMapping("/config")
    public CommonResult saveConfig(@RequestBody AiConfigVO config) {
        CommonResult result = new CommonResult();
        aiConfigService.saveConfig(config);
        result.setSuccess(true);
        return result;
    }

    /** 探活：1-token 请求返回延迟与模型名（失败重试 1 次）。 */
    @PostMapping("/config/test")
    public CommonResult testConfig(@RequestBody AiConfigVO config) {
        CommonResult result = new CommonResult();
        try {
            result.getData().put("config", aiConfigService.testConnection(config));
            result.setSuccess(true);
        } catch (IllegalStateException e) {
            result.setMsg(e.getMessage());
        }
        return result;
    }

    /** 拉取端点模型列表（v7.0 本地化）：GET {baseUrl}/models，失败返回可读原因。 */
    @PostMapping("/config/models")
    public CommonResult listModels(@RequestBody AiConfigVO config) {
        CommonResult result = new CommonResult();
        try {
            result.getData().put("models", aiConfigService.listModels(config));
            result.setSuccess(true);
        } catch (IllegalStateException e) {
            result.setMsg(e.getMessage());
        }
        return result;
    }

    /** 轻量启用状态（前端降级判定：false 时所有 AI 按钮不渲染）。 */
    @GetMapping("/config/status")
    public CommonResult status() {
        CommonResult result = new CommonResult();
        result.getData().put("enabled", aiConfigService.enabled());
        result.setSuccess(true);
        return result;
    }

    // ===== T2 决策解释 =====

    @PostMapping(value = "/explain/decision/{scenarioId}", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter explainDecision(@PathVariable Long scenarioId,
                                      @RequestBody Map<String, String> body,
                                      HttpServletResponse response) {
        String reqId = body == null ? null : body.get("reqId");
        AiConfigVO config = aiChatService.requireConfig();
        DecisionExplainService.ExplainMaterial material =
                decisionExplainService.buildMaterial(scenarioId, reqId,
                        config.getMaskSensitive() == null || config.getMaskSensitive() == 1);
        return stream(material, AiChatService.FEATURE_DECISION_EXPLAIN, config, response);
    }

    // ===== T3 规则健康巡检 =====

    /** 巡检（零 Token，引擎侧现算）。 */
    @PostMapping("/health-check/{scenarioId}")
    public CommonResult healthCheck(@PathVariable Long scenarioId,
                                    @RequestParam(required = false) Integer windowDays,
                                    @RequestParam(required = false) Integer recentWindow,
                                    @RequestParam(required = false) Double dropRatio,
                                    @RequestParam(required = false) Long minBaselineHits,
                                    @RequestParam(required = false) Double fpRatio,
                                    @RequestParam(required = false) Long minLabels) {
        CommonResult result = new CommonResult();
        result.getData().put("report", ruleHealthCheckService.check(
                scenarioId, windowDays, recentWindow, dropRatio, minBaselineHits, fpRatio, minLabels));
        result.setSuccess(true);
        return result;
    }

    /** 体检结果 AI 解读（可选耗 Token，流式）。 */
    @PostMapping(value = "/health-check/{scenarioId}/explain", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter explainHealth(@PathVariable Long scenarioId,
                                    @RequestParam(required = false) Integer windowDays,
                                    @RequestParam(required = false) Integer recentWindow,
                                    @RequestParam(required = false) Double dropRatio,
                                    @RequestParam(required = false) Long minBaselineHits,
                                    @RequestParam(required = false) Double fpRatio,
                                    @RequestParam(required = false) Long minLabels,
                                    HttpServletResponse response) {
        AiConfigVO config = aiChatService.requireConfig();
        RuleHealthCheckService.HealthReport report =
                ruleHealthCheckService.check(scenarioId, windowDays, recentWindow, dropRatio,
                        minBaselineHits, fpRatio, minLabels);
        DecisionExplainService.ExplainMaterial material = ruleHealthCheckService.buildExplainMaterial(report);
        return stream(material, AiChatService.FEATURE_HEALTH_EXPLAIN, config, response);
    }

    /** 未配置 AI 的统一 409（前端降级判定兜底）。 */
    @ExceptionHandler(AiChatService.AiNotConfiguredException.class)
    @ResponseStatus(HttpStatus.CONFLICT)
    public CommonResult notConfigured(AiChatService.AiNotConfiguredException e) {
        CommonResult result = new CommonResult();
        result.setMsg(e.getMessage());
        result.getData().put("code", "AI_NOT_CONFIGURED");
        return result;
    }

    // ===== v6.1 T4 异因分析 =====

    /** 双时间窗对比（零 Token，引擎侧现算）。 */
    @PostMapping("/anomaly/{scenarioId}")
    public CommonResult anomaly(@PathVariable Long scenarioId,
                                @RequestParam(required = false) Integer windowDays,
                                @RequestParam(required = false) Integer recentWindow) {
        CommonResult result = new CommonResult();
        result.getData().put("report", anomalyAnalysisService.compare(scenarioId, windowDays, recentWindow));
        result.setSuccess(true);
        return result;
    }

    /** 归因解读（可选耗 Token，流式）。 */
    @PostMapping(value = "/anomaly/{scenarioId}/explain", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter explainAnomaly(@PathVariable Long scenarioId,
                                     @RequestParam(required = false) Integer windowDays,
                                     @RequestParam(required = false) Integer recentWindow,
                                     HttpServletResponse response) {
        AiConfigVO config = aiChatService.requireConfig();
        AnomalyAnalysisService.AnomalyReport report =
                anomalyAnalysisService.compare(scenarioId, windowDays, recentWindow);
        DecisionExplainService.ExplainMaterial material = anomalyAnalysisService.buildExplainMaterial(report);
        return stream(material, AiChatService.FEATURE_ANOMALY_EXPLAIN, config, response);
    }

    // ===== v6.1 T5 NL 起草规则 =====

    /** 起草：一句话描述 → 双闸门校验 → 可填充草稿 / 逐条原因（非流式，不落库）。 */
    @PostMapping("/draft-rule/{scenarioId}")
    public CommonResult draftRule(@PathVariable Long scenarioId,
                                  @RequestBody Map<String, String> body) {
        CommonResult result = new CommonResult();
        String description = body == null ? null : body.get("description");
        RuleDraftService.DraftResult draft = ruleDraftService.draft(scenarioId, description);
        result.getData().put("success", draft.success());
        result.getData().put("draft", draft.draft());
        result.getData().put("violations", draft.violations());
        result.setSuccess(true);
        return result;
    }

    // ===== v6.2 特征分布监控 =====

    /** 监控项：kind（FIELD/FEATURE）+ 裸名。 */
    public record WatchRequestItem(String kind, String name) {
    }

    public record WatchRequest(List<WatchRequestItem> items, Integer windowDays, Integer recentWindow,
                               Double shiftThreshold, Long minCount) {
    }

    /** 双窗漂移检测（零 Token，引擎侧现算）。 */
    @PostMapping("/distribution/{scenarioId}")
    public CommonResult distribution(@PathVariable Long scenarioId,
                                     @RequestBody WatchRequest request) {
        CommonResult result = new CommonResult();
        WatchRequest req = request == null ? new WatchRequest(List.of(), null, null, null, null) : request;
        result.getData().put("report", distributionWatchService.watch(scenarioId,
                toWatchItems(req), req.windowDays(), req.recentWindow(), req.shiftThreshold(), req.minCount()));
        result.setSuccess(true);
        return result;
    }

    /** 监控结果 AI 解读（可选耗 Token，流式）。 */
    @PostMapping(value = "/distribution/{scenarioId}/explain", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter explainDistribution(@PathVariable Long scenarioId,
                                          @RequestBody WatchRequest request,
                                          HttpServletResponse response) {
        AiConfigVO config = aiChatService.requireConfig();
        WatchRequest req = request == null ? new WatchRequest(List.of(), null, null, null, null) : request;
        DistributionWatchService.WatchReport report = distributionWatchService.watch(scenarioId,
                toWatchItems(req), req.windowDays(), req.recentWindow(), req.shiftThreshold(), req.minCount());
        DecisionExplainService.ExplainMaterial material = distributionWatchService.buildExplainMaterial(report);
        return stream(material, FEATURE_DISTRIBUTION_EXPLAIN, config, response);
    }

    private static final String FEATURE_DISTRIBUTION_EXPLAIN = "distribution_explain";

    private List<DistributionWatchService.WatchItem> toWatchItems(WatchRequest req) {
        if (req.items() == null) {
            return List.of();
        }
        return req.items().stream()
                .filter(i -> i != null && i.name() != null && !i.name().isBlank())
                .map(i -> new DistributionWatchService.WatchItem(i.kind(), i.name()))
                .toList();
    }

    // ===== SSE 流式（公共） =====

    private SseEmitter stream(DecisionExplainService.ExplainMaterial material,
                              String feature, AiConfigVO config, HttpServletResponse response) {
        // nginx 反代不缓冲（否则流被截断为一次性输出）
        response.setHeader("X-Accel-Buffering", "no");
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        SseEmitter emitter = new SseEmitter(0L);
        sseExecutor.execute(() -> {
            try {
                aiChatService.streamChat(feature, config,
                        OpenAiCompatClient.messages(material.systemPrompt(), material.userMaterial()),
                        delta -> {
                            try {
                                emitter.send(SseEmitter.event().data(delta));
                            } catch (IOException e) {
                                throw new UncheckedIOException(e);
                            }
                        });
                emitter.send(SseEmitter.event().name("done").data("[DONE]"));
                emitter.complete();
            } catch (Exception e) {
                try {
                    emitter.send(SseEmitter.event().name("error").data(
                            e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage()));
                } catch (Exception ignore) {
                    // 客户端已断开
                }
                emitter.completeWithError(e);
            }
        });
        return emitter;
    }
}
