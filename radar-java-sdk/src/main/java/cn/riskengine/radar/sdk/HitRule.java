package cn.riskengine.radar.sdk;

import java.util.Map;

/** 单条命中规则明细（引擎响应 hitsDetail 的元素）。 */
public class HitRule {

    private final String key;
    private final Double value;
    private final String desc;

    HitRule(String key, Double value, String desc) {
        this.key = key;
        this.value = value;
        this.desc = desc;
    }

    static HitRule from(Map<String, Object> raw) {
        Object value = raw.get("value");
        return new HitRule(
                String.valueOf(raw.getOrDefault("key", "")),
                value instanceof Number number ? number.doubleValue() : null,
                String.valueOf(raw.getOrDefault("desc", "")));
    }

    public String getKey() {
        return key;
    }

    public Double getValue() {
        return value;
    }

    public String getDesc() {
        return desc;
    }
}
