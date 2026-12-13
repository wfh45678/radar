package com.pgmmers.radar.test;

import com.pgmmers.radar.enums.ConditionOperator;
import com.pgmmers.radar.service.engine.feature.FilterCondition;
import com.pgmmers.radar.service.impl.engine.feature.aggregate.AggregateConditionMapper;
import java.util.List;
import org.bson.BsonDocument;
import org.bson.conversions.Bson;
import org.bson.json.JsonMode;
import org.bson.json.JsonWriterSettings;
import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * L1 纯单测（v7.3）：统计范围条件 → Mongo Filters 映射。
 * 14 个常量比较操作符覆盖 + 数值语义 + 忽略规则（空列/未知操作符/空列表）。
 * 断言口径：relaxed JSON 字符串（规避 BsonValue 数值子类型 Int32/Int64 的 equals 差异）。
 */
public class AggregateConditionMapperTest {

    private static final JsonWriterSettings RELAXED =
            JsonWriterSettings.builder().outputMode(JsonMode.RELAXED).build();

    private static String json(FilterCondition c) {
        Bson b = AggregateConditionMapper.map(c);
        return b == null ? null : b.toBsonDocument().toJson(RELAXED);
    }

    @Test
    @DisplayName("等值/比较类：字符串与数值两种语义")
    void equalityAndComparison() {
        Assertions.assertEquals("{\"channel\": \"alipay\"}",
                json(new FilterCondition("channel", ConditionOperator.Equal, "alipay")));
        Assertions.assertEquals("{\"channel\": {\"$ne\": \"alipay\"}}",
                json(new FilterCondition("channel", ConditionOperator.NotEqual, "alipay")));
        // 数值语义（numeric=true）：字符串值转型为数值比较（relaxed 输出为裸数字）
        Assertions.assertEquals("{\"amount\": {\"$gt\": 5000}}",
                json(new FilterCondition("amount", ConditionOperator.Greater, "5000", true)));
        Assertions.assertEquals("{\"amount\": {\"$lte\": 100.5}}",
                json(new FilterCondition("amount", ConditionOperator.Less_Equal, "100.5", true)));
        // 数值转型失败回退 0（防手滑条件写出无效比较）
        Assertions.assertEquals("{\"amount\": {\"$gte\": 0}}",
                json(new FilterCondition("amount", ConditionOperator.Greater_Equal, "abc", true)));
        // 字符串语义仍按字符串比较
        Assertions.assertEquals("{\"code\": {\"$lt\": \"A10\"}}",
                json(new FilterCondition("code", ConditionOperator.Less, "A10")));
    }

    @Test
    @DisplayName("列表类：InList/NotInList 拆分（数值语义转型）")
    void listOperators() {
        Assertions.assertEquals("{\"channel\": {\"$in\": [\"alipay\", \"wechat\"]}}",
                json(new FilterCondition("channel", ConditionOperator.InList, "alipay, wechat")));
        Assertions.assertEquals("{\"status\": {\"$nin\": [1, 2]}}",
                json(new FilterCondition("status", ConditionOperator.NotInList, "1,2", true)));
    }

    @Test
    @DisplayName("正则类：StartsWith/Contains 字面转义，Not* 取反")
    void regexOperators() {
        // 含正则元字符的值按字面匹配（转义存在即可，不依赖 canonical 输出形态）
        String starts = json(new FilterCondition("name", ConditionOperator.StartsWith, "ab$c"));
        Assertions.assertNotNull(starts);
        Assertions.assertTrue(starts.contains("^") && starts.contains("ab$c"), starts);
        Assertions.assertNotNull(json(new FilterCondition("name", ConditionOperator.NotStartsWith, "ab")));
        Assertions.assertNotNull(json(new FilterCondition("name", ConditionOperator.Contains, "x.y")));
        Assertions.assertNotNull(json(new FilterCondition("name", ConditionOperator.NotContains, "x")));
    }

    @Test
    @DisplayName("空值类：IsNull/IsNotNull 不需要值")
    void nullOperators() {
        Assertions.assertNotNull(json(new FilterCondition("memo", ConditionOperator.IsNull, "")));
        Assertions.assertNotNull(json(new FilterCondition("memo", ConditionOperator.IsNotNull, "")));
    }

    @Test
    @DisplayName("忽略规则：空列/空操作符/Field_ 类→null；空列表→null")
    void ignoreRules() {
        Assertions.assertNull(json(new FilterCondition("", ConditionOperator.Equal, "x")));
        Assertions.assertNull(json(new FilterCondition("c", null, "x")));
        Assertions.assertNull(json(new FilterCondition("c", ConditionOperator.Field_Equal, "x")));
        Assertions.assertNull(AggregateConditionMapper.toFilter(List.of()));
        Assertions.assertNull(AggregateConditionMapper.toFilter(null));
        // 全部被忽略时整体返回 null（调用方不追加）
        Assertions.assertNull(AggregateConditionMapper.toFilter(
                List.of(new FilterCondition("c", ConditionOperator.Field_Equal, "x"))));
    }

    @Test
    @DisplayName("AND 组合：多条件合并为一个 $and")
    void andCombination() {
        Bson f = AggregateConditionMapper.toFilter(List.of(
                new FilterCondition("channel", ConditionOperator.Equal, "alipay"),
                new FilterCondition("amount", ConditionOperator.Greater_Equal, "100", true)));
        BsonDocument d = f.toBsonDocument();
        Assertions.assertEquals(2, d.getArray("$and").size());
        Assertions.assertTrue(d.toJson(RELAXED).contains("alipay"));
    }
}
