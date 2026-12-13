package com.pgmmers.radar.service.impl.engine.feature.aggregate;

import com.mongodb.client.model.Filters;
import com.pgmmers.radar.enums.ConditionOperator;
import com.pgmmers.radar.enums.FieldType;
import com.pgmmers.radar.service.engine.feature.FilterCondition;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;
import org.bson.conversions.Bson;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * 统计范围过滤条件 → Mongo Filters 映射（v7.3）。
 *
 * <p>操作符映射（ConditionOperator 常量比较类 14 个）：Equal→eq / NotEqual→ne /
 * Less→lt / Less_Equal→lte / Greater→gt / Greater_Equal→gte / InList→in /
 * NotInList→nin / StartsWith→regex(^) / NotStartsWith→not regex(^) / Contains→regex /
 * NotContains→not regex / IsNull→空语义（不存在或空串/空集合）/ IsNotNull→非空。
 * Field_ 前缀类不适用（聚合过滤是字段 vs 常量语义）。</p>
 *
 * <p>数值字段（LONG/DOUBLE/FLOAT）按字段类型转型比较；转型失败回退字符串比较
 * （与 ConditionEvaluator 同语义）。未知操作符/空列忽略该条件并 WARN（求值端宽容，
 * 管理端保存另有白名单硬校验）。</p>
 */
public final class AggregateConditionMapper {

    private static final Logger logger = LoggerFactory.getLogger(AggregateConditionMapper.class);

    private AggregateConditionMapper() {
    }

    /** 把条件列表映射为 Mongo 过滤（AND 连接）；空列表/全部忽略时返回 null（调用方不追加）。 */
    public static Bson toFilter(List<FilterCondition> conditions) {
        if (conditions == null || conditions.isEmpty()) {
            return null;
        }
        List<Bson> parts = new ArrayList<>();
        for (FilterCondition c : conditions) {
            Bson part = mapOne(c, null);
            if (part != null) {
                parts.add(part);
            }
        }
        return parts.isEmpty() ? null : Filters.and(parts);
    }

    /** 单条件映射；忽略（返回 null）= 列空/操作符空或未知。 */
    static Bson mapOne(FilterCondition c, FieldType type) {
        if (c == null || c.column() == null || c.column().isEmpty() || c.operator() == null) {
            return null;
        }
        String column = c.column();
        String value = c.value() == null ? "" : c.value().trim();
        boolean numeric = c.numeric();
        switch (c.operator()) {
            case Equal:
                return Filters.eq(column, numeric ? numeric(value, value) : value);
            case NotEqual:
                return Filters.ne(column, numeric ? numeric(value, value) : value);
            case Less:
                return Filters.lt(column, typed(value, numeric));
            case Less_Equal:
                return Filters.lte(column, typed(value, numeric));
            case Greater:
                return Filters.gt(column, typed(value, numeric));
            case Greater_Equal:
                return Filters.gte(column, typed(value, numeric));
            case InList: {
                List<Object> values = new ArrayList<>();
                for (String v : c.valueList()) {
                    values.add(numeric ? numeric(v, v) : v);
                }
                return Filters.in(column, values);
            }
            case NotInList: {
                List<Object> values = new ArrayList<>();
                for (String v : c.valueList()) {
                    values.add(numeric ? numeric(v, v) : v);
                }
                return Filters.nin(column, values);
            }
            case StartsWith:
                return Filters.regex(column, "^" + Pattern.quote(value));
            case NotStartsWith:
                return Filters.not(Filters.regex(column, "^" + Pattern.quote(value)));
            case Contains:
                return Filters.regex(column, Pattern.quote(value));
            case NotContains:
                return Filters.not(Filters.regex(column, Pattern.quote(value)));
            case IsNull:
                return Filters.or(Filters.exists(column, false), Filters.eq(column, ""),
                        Filters.eq(column, null), Filters.size(column, 0));
            case IsNotNull:
                return Filters.not(Filters.or(Filters.exists(column, false), Filters.eq(column, ""),
                        Filters.eq(column, null), Filters.size(column, 0)));
            default:
                logger.warn("aggregate condition operator not mappable, ignore: column={} operator={}",
                        column, c.operator());
                return null;
        }
    }

    /** 数值转型；失败回退原字符串（与 ConditionEvaluator 的字符串回退语义一致）。 */
    private static Object numeric(String value, String fallback) {
        if (value == null || value.isEmpty()) {
            return fallback;
        }
        try {
            return Long.parseLong(value);
        } catch (NumberFormatException e) {
            try {
                return Double.parseDouble(value);
            } catch (NumberFormatException e2) {
                return fallback;
            }
        }
    }

    /** 按语义分派：数值字段转型（失败回退 0），字符串字段原样。 */
    private static Object typed(String value, boolean numeric) {
        if (!numeric) {
            return value;
        }
        Object n = numeric(value, value);
        return n instanceof String ? 0L : n;
    }

    /** 单条件渲染（忽略返回 null）；包外单测用。 */
    public static Bson map(FilterCondition c) {
        return mapOne(c, null);
    }
}
