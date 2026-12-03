package com.pgmmers.radar.service.ai;

import java.util.List;

/**
 * 特征分布监控服务（v6.2，数据洞察输入层预警）：字段/特征值分布的双时间窗漂移检测，
 * 数值全部引擎侧现算（terms/stats/percentiles 单请求多聚合），按需按钮触发、零 Token
 * 监控面 + 可选 AI 解读。无定时任务、无新表（监控清单随请求传入）。
 *
 * <p>视角定位：巡检看规则（结果层）、异因看决策（决策层）、本监控看数据（输入层）——
 * 值分布漂移先于规则命中与决策变化出现。</p>
 *
 * @since 6.2.0
 */
public interface DistributionWatchService {

    /**
     * 执行监控。
     *
     * @param scenarioId     场景 id
     * @param items          监控项清单（kind: FIELD/FEATURE，name: 裸名；随请求传入不落库）
     * @param windowDays     观察窗（默认 30 天；基线窗 = window − recent）
     * @param recentDays     近端窗（默认 7 天）
     * @param shiftThreshold 漂移阈值（占比/相对变化率，默认 0.2）
     * @param minCount       最小计数（占比突变基线频次 / 新增值近端频次下限，默认 50）
     */
    WatchReport watch(Long scenarioId, List<WatchItem> items, Integer windowDays,
                      Integer recentDays, Double shiftThreshold, Long minCount);

    /** 组装解读材料（材料封闭：只含对比事实，LLM 不下操作结论）。 */
    DecisionExplainService.ExplainMaterial buildExplainMaterial(WatchReport report);

    /** 监控项。 */
    record WatchItem(String kind, String name) {
        public static final String KIND_FIELD = "FIELD";
        public static final String KIND_FEATURE = "FEATURE";
    }

    /** 单条漂移信号。 */
    record WatchSignalItem(String kind, String name, String signal, String value,
                           long recent, long baseline, Double recentRate, Double baselineRate,
                           String suggestion) {
        public static final String SIGNAL_SHARE_SHIFT = "占比突变";
        public static final String SIGNAL_NEW_VALUE = "新增高频值";
        public static final String SIGNAL_AVG_SHIFT = "均值漂移";
        public static final String SIGNAL_P95_SHIFT = "P95漂移";
    }

    record WatchReport(Long scenarioId, int windowDays, int recentDays, int checked,
                       List<WatchSignalItem> items, List<String> unavailable) {
    }
}
