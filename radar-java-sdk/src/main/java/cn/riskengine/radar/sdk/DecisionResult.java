package cn.riskengine.radar.sdk;

import java.util.List;
import java.util.Map;

/**
 * 一次实时决策的结果（引擎 {@code POST /services/v1/upload} 响应对象化）。
 * 引擎响应根级字段与 success/msg/code 平级（AntiFraudProcessResult）：
 * features/strategies/hitsDetail/respTimes 直接属性透出，{@link #raw} 保留全量原始 JSON。
 */
public class DecisionResult {

    private final Map<String, Object> raw;
    private final boolean success;
    private final String msg;
    private final String code;

    DecisionResult(Map<String, Object> raw) {
        this.raw = raw;
        this.success = Boolean.TRUE.equals(raw.get("success"));
        this.msg = String.valueOf(raw.getOrDefault("msg", ""));
        this.code = String.valueOf(raw.getOrDefault("code", "100"));
    }

    public Map<String, Object> raw() {
        return raw;
    }

    public boolean isSuccess() {
        return success;
    }

    public String getMsg() {
        return msg;
    }

    public String getCode() {
        return code;
    }

    /** 特征计算结果（featureName → 值），缺失返回 null。 */
    @SuppressWarnings("unchecked")
    public Map<String, Object> getFeatures() {
        return (Map<String, Object>) raw.get("features");
    }

    /** 策略执行结果（strategyKey → 执行明细），缺失返回 null。 */
    @SuppressWarnings("unchecked")
    public Map<String, Object> getStrategies() {
        return (Map<String, Object>) raw.get("strategies");
    }

    /** 各阶段耗时（毫秒），缺失返回 null。 */
    @SuppressWarnings("unchecked")
    public Map<String, Object> getRespTimes() {
        return (Map<String, Object>) raw.get("respTimes");
    }

    /** 命中规则明细（按策略分组：strategyKey → [HitRule]），缺失返回 null。 */
    @SuppressWarnings("unchecked")
    public Map<String, List<Map<String, Object>>> getHitsDetail() {
        return (Map<String, List<Map<String, Object>>>) raw.get("hitsDetail");
    }

    /** 全部命中规则的扁平列表（跨策略合并，按引擎返回顺序）。 */
    public List<HitRule> hitRules() {
        List<HitRule> flat = new java.util.ArrayList<>();
        Map<String, List<Map<String, Object>>> grouped = getHitsDetail();
        if (grouped != null) {
            for (List<Map<String, Object>> rules : grouped.values()) {
                for (Map<String, Object> rule : rules) {
                    flat.add(HitRule.from(rule));
                }
            }
        }
        return flat;
    }
}
