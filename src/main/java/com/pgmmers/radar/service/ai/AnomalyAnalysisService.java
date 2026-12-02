package com.pgmmers.radar.service.ai;

import java.util.List;

/**
 * 异因分析服务（v6.1 T4，应用内版）：决策分布与规则命中量的双时间窗对比，
 * 数值全部引擎侧现算（terms/filter 聚合），按需按钮触发；AI 归因解读为可选耗 Token 路径。
 * 无定时任务、无邮件日报（企业版边界）。
 *
 * @since 6.1.0
 */
public interface AnomalyAnalysisService {

    /**
     * 双时间窗对比分析。
     *
     * @param scenarioId 场景 id
     * @param windowDays 观察窗（默认 30 天；基线窗 = window - recent）
     * @param recentDays 近端窗（默认 7 天）
     */
    AnomalyReport compare(Long scenarioId, Integer windowDays, Integer recentDays);

    /** 组装归因解读材料（材料封闭：只含对比事实，LLM 不下操作结论）。 */
    DecisionExplainService.ExplainMaterial buildExplainMaterial(AnomalyReport report);

    /** 逐策略决策分布对比（passRate 为 0~1，事件量基数为 0 时为 null）。 */
    record StrategyTrend(String strategy, Long strategyId,
                         long recentPass, long recentReview, long recentReject,
                         long baselinePass, long baselineReview, long baselineReject,
                         Double recentPassRate, Double baselinePassRate, Double deltaPassRate) {
    }

    /** 规则命中量变化（delta = baseline − recent，降序取 Top N）。 */
    record RuleChange(Long ruleId, String ruleLabel, String strategyName,
                      long recentHits, long baselineHits, long delta) {
    }

    record AnomalyReport(Long scenarioId, int windowDays, int recentDays,
                         List<StrategyTrend> strategies, List<RuleChange> topRuleChanges) {
    }
}
