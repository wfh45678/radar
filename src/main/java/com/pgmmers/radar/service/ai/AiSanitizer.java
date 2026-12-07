package com.pgmmers.radar.service.ai;

import com.pgmmers.radar.enums.ValidateType;
import com.pgmmers.radar.model.vo.model.FieldVO;
import org.springframework.stereotype.Service;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * AI 脱敏器（v6.0 基座）：按 engine_field.VALIDATE_TYPE 识别敏感类字段，
 * 值打码后进 prompt——身份证/手机前 3 后 4、银行卡后 4、邮箱保留首字符与域名。
 * 规则定义/阈值/label 等非 PII 不处理。受 MASK_SENSITIVE 开关控制（调用方判断）。
 *
 * <p>识别口径：MOBILE/EMAIL 直接按类型；身份证/银行卡在开源版字段字典中常以
 * REGEX 校验类型承载（VALIDATE_ARGS 含典型位数码形），按参数形态识别。</p>
 *
 * @since 6.0.0
 */
@Service
public class AiSanitizer {

    /** 身份证正则形（\d{15} / \d{17}[0-9Xx] / \d{18} 三种规范写法；先判避免 17 位区间被误归银行卡） */
    private static final Pattern ID_CARD_ARGS = Pattern.compile("d\\{15\\}|d\\{17\\}[^,}]{0,10}|d\\{18\\}");
    /** 银行卡正则形（16-19 位数字，含 {16,19} 区间写法） */
    private static final Pattern BANK_CARD_ARGS = Pattern.compile("d\\{1[6-9]([,][0-9]{1,2})?\\}");

    /** 脱敏字段值（可变副本，原 Map 不动）。maskSensitive=0 时原样返回副本。 */
    public Map<String, Object> maskFields(Map<String, Object> fields, List<FieldVO> fieldMetas, boolean maskSensitive) {
        Map<String, Object> out = new HashMap<>(fields == null ? Map.of() : fields);
        if (!maskSensitive || out.isEmpty()) {
            return out;
        }
        if (fieldMetas != null) {
            for (FieldVO field : fieldMetas) {
                String name = field.getFieldName();
                Object value = out.get(name);
                if (!(value instanceof String text) || text.isEmpty()) {
                    continue;
                }
                String masked = maskByType(field, text);
                if (masked != null) {
                    out.put(name, masked);
                }
            }
        }
        return out;
    }

    /** 单值脱敏（按字段元数据类型）；非敏感字段返回 null 表示不处理。 */
    public String maskByType(FieldVO field, String text) {
        // 字典中大量字段 VALIDATE_TYPE 为 NULL（deviceId/os 等无校验字段），
        // Enum.valueOf(null) 会抛 NullPointerException("Name is null")——先判空跳过
        String raw = field.getValidateType();
        if (raw == null || raw.isBlank()) {
            return null;
        }
        ValidateType type;
        try {
            type = ValidateType.valueOf(raw);
        } catch (IllegalArgumentException unknownType) {
            return null;
        }
        switch (type) {
        case MOBILE:
            return maskKeepEdges(text, 3, 4);
        case EMAIL:
            return maskEmail(text);
        case REGEX:
            String args = field.getValidateArgs() == null ? "" : field.getValidateArgs();
            if (ID_CARD_ARGS.matcher(args).find()) {
                return maskKeepEdges(text, 3, 4);
            }
            if (BANK_CARD_ARGS.matcher(args).find()) {
                return text.length() <= 4 ? "****" : "****" + text.substring(text.length() - 4);
            }
            return null;
        default:
            return null;
        }
    }

    /** 保留前 keepHead 后 keepTail，中段以 * 替换。 */
    private String maskKeepEdges(String text, int keepHead, int keepTail) {
        if (text.length() <= keepHead + keepTail) {
            return "****";
        }
        int starCount = Math.min(text.length() - keepHead - keepTail, 8);
        return text.substring(0, keepHead) + "*".repeat(starCount) + text.substring(text.length() - keepTail);
    }

    /** 邮箱：保留首字符与域名，其余打码。 */
    private String maskEmail(String text) {
        int at = text.indexOf('@');
        if (at <= 0) {
            return "****";
        }
        return text.charAt(0) + "***" + text.substring(at);
    }
}
