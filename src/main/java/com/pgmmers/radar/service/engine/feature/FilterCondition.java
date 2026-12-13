package com.pgmmers.radar.service.engine.feature;

import com.pgmmers.radar.enums.ConditionOperator;

/**
 * 统计特征的事件过滤条件（v7.3）：聚合数据圈选——追加在 searchField+status+时间窗基础口径
 * 之后（AND 连接），限定"统计哪部分历史事件"（如 channel=alipay 的金额总和）。
 *
 * <p>与 definition.filter（条件树，特征是否计算的开关，不命中输出 -1）语义互补：
 * filter 决定"算不算"，conditions 决定"算哪些"。</p>
 *
 * <p>形态：扁平条件列表（无 OR/嵌套）；operator 取 ConditionOperator 常量比较类
 * 14 枚举（Field_ 前缀字段对字段类不适用）。</p>
 *
 * @since 7.3.0
 */
public record FilterCondition(String column, ConditionOperator operator, String value, boolean numeric) {

    /** 便捷构造（非数值语义，单测/默认用）。 */
    public FilterCondition(String column, ConditionOperator operator, String value) {
        this(column, operator, value, false);
    }

    /** InList/NotInList 的列表拆分（逗号分隔）。 */
    public String[] valueList() {
        return value == null ? new String[0] : value.split("\\s*,\\s*");
    }
}
