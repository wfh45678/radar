package com.pgmmers.radar.test;

import com.pgmmers.radar.model.vo.model.FieldVO;
import com.pgmmers.radar.service.ai.AiSanitizer;
import com.pgmmers.radar.service.ai.ConditionTextRenderer;
import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.HashMap;
import java.util.Map;

/**
 * L1 纯单测（v6.0）：AiSanitizer 脱敏规则 + ConditionTextRenderer 条件树中文渲染。
 */
public class AiSanitizeRenderTest {

    // ===== AiSanitizer =====

    private FieldVO field(String name, String validateType, String validateArgs) {
        FieldVO vo = new FieldVO();
        vo.setFieldName(name);
        vo.setValidateType(validateType);
        vo.setValidateArgs(validateArgs);
        vo.setLabel(name);
        return vo;
    }

    @Test
    @DisplayName("手机号：前 3 后 4")
    public void maskMobile() {
        AiSanitizer s = new AiSanitizer();
        Assertions.assertEquals("185****9909", s.maskByType(field("mobile", "MOBILE", null), "18516249909"));
    }

    @Test
    @DisplayName("邮箱：保留首字符与域名")
    public void maskEmail() {
        AiSanitizer s = new AiSanitizer();
        Assertions.assertEquals("z***@example.com", s.maskByType(field("email", "EMAIL", null), "zhnx6@example.com"));
    }

    @Test
    @DisplayName("身份证（REGEX 参数形态识别）：前 3 后 4（中段星号上限 8）")
    public void maskIdCard() {
        AiSanitizer s = new AiSanitizer();
        Assertions.assertEquals("310********1234",
                s.maskByType(field("idcard", "REGEX", "^\\d{17}[0-9Xx]$"), "310101199001011234"));
    }

    @Test
    @DisplayName("银行卡（REGEX 参数形态识别）：后 4")
    public void maskBankCard() {
        AiSanitizer s = new AiSanitizer();
        String masked = s.maskByType(field("bankCard", "REGEX", "^\\d{16,19}$"), "6222021234567890123");
        Assertions.assertEquals("****0123", masked);
    }

    @Test
    @DisplayName("普通字符串字段：不处理；开关关闭：原样副本")
    public void plainFieldUntouched() {
        AiSanitizer s = new AiSanitizer();
        Assertions.assertNull(s.maskByType(field("userId", "STRING", null), "u123"));
        Map<String, Object> fields = new HashMap<>();
        fields.put("mobile", "18516249909");
        fields.put("amount", 500.0);
        Map<String, Object> out = s.maskFields(fields,
                java.util.List.of(field("mobile", "MOBILE", null), field("amount", "DOUBLE", null)), false);
        Assertions.assertEquals("18516249909", out.get("mobile"));
        Assertions.assertEquals(500.0, out.get("amount"));
    }

    @Test
    @DisplayName("VALIDATE_TYPE 为 NULL/未知值：跳过不炸（默认模板 deviceId/os 等即 NULL，v6.2.1 修复守卫）")
    public void nullOrUnknownValidateTypeSkipped() {
        AiSanitizer s = new AiSanitizer();
        // 修复前：Enum.valueOf(null) 抛 NullPointerException("Name is null") → 决策解释 400
        Assertions.assertNull(s.maskByType(field("deviceId", null, null), "IT-AI-DEVICE"));
        Assertions.assertNull(s.maskByType(field("os", "", null), "ios"));
        Assertions.assertNull(s.maskByType(field("foo", "NOT_A_TYPE", null), "bar"));
        // maskFields 整链路：NULL 类型字段与敏感字段混排，仅敏感字段被打码
        Map<String, Object> fields = new HashMap<>();
        fields.put("deviceId", "IT-AI-DEVICE");
        fields.put("mobile", "18516249909");
        Map<String, Object> out = s.maskFields(fields,
                java.util.List.of(field("deviceId", null, null), field("mobile", "MOBILE", null)), true);
        Assertions.assertEquals("IT-AI-DEVICE", out.get("deviceId"));
        Assertions.assertEquals("185****9909", out.get("mobile"));
    }

    // ===== ConditionTextRenderer =====

    private String smpl(String op, String column, String value, String valueClass) {
        String left = column == null ? "null" : "{\"class\":\"ENTATTR\",\"column\":\"" + column + "\"}";
        String right = value == null ? "" : ",{\"class\":\"CONST\",\"type\":\"STRING\",\"value\":\"" + value + "\"}";
        return "{\"class\":\"SMPL\",\"operator\":\"" + op + "\",\"expressions\":[" + left + right + "]}";
    }

    @Test
    @DisplayName("SMPL：字段 label + 操作符中文 + 常量")
    public void renderSmpl() {
        com.fasterxml.jackson.databind.JsonNode node = com.pgmmers.radar.test.TestSupport.json(smpl("Equal", "amount", "500", "STRING"));
        String text = ConditionTextRenderer.render(node, Map.of("amount", "交易金额"));
        Assertions.assertEquals("交易金额 等于 500", text);
    }

    @Test
    @DisplayName("PDCT：linking 且/或 组合子条件")
    public void renderPdct() {
        String json = "{\"class\":\"PDCT\",\"linking\":\"All\",\"conditions\":["
                + smpl("InList", "userIP", "blackIp", "STRING") + ","
                + smpl("IsNotNull", "deviceId", null, "STRING") + "]}";
        String text = ConditionTextRenderer.render(com.pgmmers.radar.test.TestSupport.json(json), Map.of());
        Assertions.assertEquals("userIP 命中名单 blackIp 且 deviceId 不为空", text);
    }

    @Test
    @DisplayName("单操作数（IsNull/IsNotNull）")
    public void renderSingleOperand() {
        Assertions.assertEquals("手机 不为空",
                ConditionTextRenderer.render(com.pgmmers.radar.test.TestSupport.json(smpl("IsNotNull", "mobile", null, null)), Map.of("mobile", "手机")));
        Assertions.assertEquals("手机 为空",
                ConditionTextRenderer.render(com.pgmmers.radar.test.TestSupport.json(smpl("IsNull", "mobile", null, null)), Map.of("mobile", "手机")));
    }

    @Test
    @DisplayName("无条件与未知操作符回退（原样展示操作符，便于发现新增枚举未翻译）")
    public void renderEdge() {
        Assertions.assertEquals("（无条件）", ConditionTextRenderer.render(null, Map.of()));
        Assertions.assertEquals("a FutureOp b",
                ConditionTextRenderer.render(com.pgmmers.radar.test.TestSupport.json(smpl("FutureOp", "a", "b", "STRING")), Map.of()));
    }
}
