package com.pgmmers.radar.test;

import com.fasterxml.jackson.databind.JsonNode;
import com.pgmmers.radar.model.vo.model.DataListsVO;
import com.pgmmers.radar.model.vo.model.FeatureVO;
import com.pgmmers.radar.model.vo.model.FieldVO;
import com.pgmmers.radar.service.ai.RuleDraftValidator;
import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Set;

/**
 * L1 纯单测（v6.1 T5）：NL 起草双闸门校验器全套边界——
 * 合法草稿 / 操作符越界 / 未知字段 / 未知名单 / 计分参数缺失 / 坏条件树 / 常量为空。
 */
public class RuleDraftValidatorTest {

    private static final Set<String> FIELDS = Set.of("userId", "mobile", "amount", "userIP");
    private static final Set<String> FEATURES = Set.of("tran_ip_1_day_qty", "tran_amt_1_day_sum");
    private static final Set<String> LISTS = Set.of("blackIp", "whiteUser");

    private FieldVO field(String name) {
        FieldVO vo = new FieldVO();
        vo.setFieldName(name);
        return vo;
    }

    private FeatureVO feature(String name) {
        FeatureVO vo = new FeatureVO();
        vo.setFeatureName(name);
        return vo;
    }

    private DataListsVO list(String name) {
        DataListsVO vo = new DataListsVO();
        vo.setName(name);
        return vo;
    }

    private JsonNode legalDraft() {
        return TestSupport.json("{\"label\":\"IP高频登录\",\"comment\":\"\",\"initScore\":20,\"baseNum\":1,"
                + "\"operator\":\"ADD\",\"rate\":100,\"max\":0,\"featureName\":\"features.tran_ip_1_day_qty\","
                + "\"ruleDefinition\":{\"class\":\"PDCT\",\"linking\":\"All\",\"conditions\":["
                + "{\"class\":\"SMPL\",\"operator\":\"Greater\",\"expressions\":["
                + "{\"class\":\"ENTATTR\",\"column\":\"userIP\"},{\"class\":\"CONST\",\"type\":\"DOUBLE\",\"value\":\"5\"}]},"
                + "{\"class\":\"SMPL\",\"operator\":\"InList\",\"expressions\":["
                + "{\"class\":\"ENTATTR\",\"column\":\"userIP\"},{\"class\":\"CONST\",\"type\":\"STRING\",\"value\":\"blackIp\"}]}"
                + "]}}");
    }

    @Test
    @DisplayName("合法草稿： violations 为空")
    public void legalDraftPasses() {
        Assertions.assertTrue(RuleDraftValidator.validate(legalDraft(), FIELDS, FEATURES, LISTS).isEmpty());
    }

    @Test
    @DisplayName("featureName 带 features. 前缀或裸名均可；不在字典则拒绝")
    public void featureNameDict() {
        JsonNode bare = TestSupport.json(String.valueOf(legalDraft()).replace("features.tran_ip_1_day_qty", "tran_ip_1_day_qty"));
        Assertions.assertTrue(RuleDraftValidator.validate(bare, FIELDS, FEATURES, LISTS).isEmpty());
        JsonNode unknown = TestSupport.json(String.valueOf(legalDraft()).replace("tran_ip_1_day_qty", "not_exist_feature"));
        Assertions.assertFalse(RuleDraftValidator.validate(unknown, FIELDS, FEATURES, LISTS).isEmpty());
    }

    @Test
    @DisplayName("条件操作符越界（20 枚举白名单外）拒绝；计分运算符越界拒绝")
    public void operatorWhitelist() {
        JsonNode badCondition = TestSupport.json(String.valueOf(legalDraft())
                .replace("\"operator\":\"Greater\"", "\"operator\":\"RegexMatch\""));
        Assertions.assertFalse(RuleDraftValidator.validate(badCondition, FIELDS, FEATURES, LISTS).isEmpty());
        JsonNode badScoring = TestSupport.json(String.valueOf(legalDraft()).replace("\"operator\":\"ADD\"", "\"operator\":\"POW\""));
        Assertions.assertFalse(RuleDraftValidator.validate(badScoring, FIELDS, FEATURES, LISTS).isEmpty());
    }

    @Test
    @DisplayName("ENTATTR 未知字段拒绝；InList 未知名单拒绝")
    public void dictChecks() {
        JsonNode unknownField = TestSupport.json(String.valueOf(legalDraft())
                .replace("\"column\":\"userIP\"", "\"column\":\"hackerField\""));
        Assertions.assertFalse(RuleDraftValidator.validate(unknownField, FIELDS, FEATURES, LISTS).isEmpty());
        JsonNode unknownList = TestSupport.json(String.valueOf(legalDraft())
                .replace("\"value\":\"blackIp\"", "\"value\":\"ghostList\""));
        Assertions.assertFalse(RuleDraftValidator.validate(unknownList, FIELDS, FEATURES, LISTS).isEmpty());
    }

    @Test
    @DisplayName("计分参数缺失 / 条件树缺失拒绝")
    public void requiredParts() {
        JsonNode noRate = TestSupport.json(String.valueOf(legalDraft()).replace("\"rate\":100,", ""));
        Assertions.assertFalse(RuleDraftValidator.validate(noRate, FIELDS, FEATURES, LISTS).isEmpty());
        JsonNode noTree = TestSupport.json("{\"label\":\"x\",\"initScore\":1,\"baseNum\":1,\"operator\":\"ADD\","
                + "\"rate\":100,\"max\":0,\"featureName\":\"tran_ip_1_day_qty\"}");
        Assertions.assertFalse(RuleDraftValidator.validate(noTree, FIELDS, FEATURES, LISTS).isEmpty());
    }

    @Test
    @DisplayName("CONST 常量值为空拒绝")
    public void emptyConst() {
        JsonNode emptyConst = TestSupport.json(String.valueOf(legalDraft())
                .replace("\"value\":\"5\"", "\"value\":\"\""));
        Assertions.assertFalse(RuleDraftValidator.validate(emptyConst, FIELDS, FEATURES, LISTS).isEmpty());
    }

    @Test
    @DisplayName("非对象草稿 / 空 label 拒绝")
    public void shapeChecks() {
        Assertions.assertFalse(RuleDraftValidator.validate(TestSupport.json("[1,2]"), FIELDS, FEATURES, LISTS).isEmpty());
        JsonNode noLabel = TestSupport.json(String.valueOf(legalDraft()).replace("\"label\":\"IP高频登录\",", ""));
        Assertions.assertFalse(RuleDraftValidator.validate(noLabel, FIELDS, FEATURES, LISTS).isEmpty());
    }

    @Test
    @DisplayName("extractJson：剥离 markdown fence 与解释文本")
    public void extractJsonToleratesFence() {
        String fenced = "好的，以下是草稿：\n```json\n" + legalDraft() + "\n```\n请核对。";
        JsonNode node = com.pgmmers.radar.service.impl.ai.RuleDraftServiceImpl.extractJson(fenced);
        Assertions.assertNotNull(node);
        Assertions.assertEquals("IP高频登录", node.path("label").asText());
        Assertions.assertNull(com.pgmmers.radar.service.impl.ai.RuleDraftServiceImpl.extractJson("没有大括号"));
    }
}
