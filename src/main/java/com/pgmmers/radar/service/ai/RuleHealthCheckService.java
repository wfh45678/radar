package com.pgmmers.radar.service.ai;

import java.util.List;

/**
 * 规则健康巡检服务（v6.0 T3，零 Token）：三类体检项数值全部引擎侧现算
 * （filterCounts 单请求多命名 filter 聚合），按需触发、不引入定时任务。
 * 范围注记：决策树/评分卡命中键为 node_* 与 feature_*（非规则 id），本巡检限定规则集（engine_rule）。
 *
 * @since 6.0.0
 */
public interface RuleHealthCheckService {

    /**
     * 执行巡检。
     *
     * @param scenarioId      场景 id
     * @param windowDays      观察窗（默认 7 天）
     * @param recentDays      近端窗（默认 3 天；基线窗 = window - recent）
     * @param dropRatio       骤降阈值（近端相对基线降幅 ≥ 该值判定，默认 0.5）
     * @param minBaselineHits 基线最小命中数（防小基数误报，默认 50）
     */
    HealthReport check(Long scenarioId, Integer windowDays, Integer recentDays,
                       Double dropRatio, Long minBaselineHits,
                       Double fpRatio, Long minLabels);

    /** 组装体检结果的 AI 解读材料（可选耗 Token 路径用）。 */
    DecisionExplainService.ExplainMaterial buildExplainMaterial(HealthReport report);

    /** 单条体检项。 */
    record HealthItem(String type, Long ruleId, String ruleLabel, String strategyName,
                      long recentHits, long baselineHits, String suggestion) {
        public static final String TYPE_ZOMBIE = "僵尸规则";
        public static final String TYPE_DROP = "命中骤降";
        public static final String TYPE_NEW = "新规则未命中";
        public static final String TYPE_INEFFICIENT = "低效规则";
    }

    /** 巡检报告。 */
    record HealthReport(Long scenarioId, int windowDays, int recentDays, int checkedRules,
                        List<HealthItem> items) {
    }
}
