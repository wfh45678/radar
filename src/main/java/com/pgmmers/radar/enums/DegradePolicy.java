package com.pgmmers.radar.enums;

/**
 * 场景级决策降级策略（v7.4 决策韧性）：中间件故障时决策链路的兜底口径。
 *
 * <p>FAIL_CLOSED（缺省，与历史行为一致）：依赖故障 → 决策失败（HTTP 400 + 可读 msg）——
 * 反欺诈场景建议口径（漏放即损失）；FAIL_OPEN：依赖故障 → 放行兜底（200 + degraded=true
 * 标记 + 空 strategies/features，决策照常异步落 ES 供统计降级率）——用户体验优先场景才用，
 * 漏放风险由使用方自担（表单与文档明示）。</p>
 *
 * @since 7.4.0
 */
public enum DegradePolicy {

    FAIL_CLOSED("FAIL_CLOSED"),
    FAIL_OPEN("FAIL_OPEN");

    private final String code;

    DegradePolicy(String code) {
        this.code = code;
    }

    public String getCode() {
        return code;
    }

    /** 场景配置值（engine_scenario.DEGRADE_POLICY）是否为 FAIL_OPEN；null/未知按 FAIL_CLOSED。 */
    public static boolean isOpen(String degradePolicy) {
        return FAIL_OPEN.code.equalsIgnoreCase(degradePolicy);
    }
}
