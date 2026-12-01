package com.pgmmers.radar.service.ai;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 条件树中文渲染器（v6.0 决策解释用）：RULE_DEFINITION JSON → 面向客服/新人可读的条件行。
 * 操作符 20 枚举封闭映射；操作数 ENTATTR 按字段 label（未命中回退裸列名）、CONST 原值。
 * 纯静态工具，供 DecisionExplainService 与单测复用。
 *
 * @since 6.0.0
 */
public final class ConditionTextRenderer {

    private static final Map<String, String> OPERATORS = new LinkedHashMap<>();

    static {
        OPERATORS.put("Equal", "等于");
        OPERATORS.put("Field_Equal", "等于字段");
        OPERATORS.put("NotEqual", "不等于");
        OPERATORS.put("Field_Not_Equal", "不等于字段");
        OPERATORS.put("Less", "小于");
        OPERATORS.put("Field_Less", "小于字段");
        OPERATORS.put("Less_Equal", "小于等于");
        OPERATORS.put("Field_Less_Equal", "小于等于字段");
        OPERATORS.put("Greater", "大于");
        OPERATORS.put("Field_Greater", "大于字段");
        OPERATORS.put("Greater_Equal", "大于等于");
        OPERATORS.put("Field_Greater_Equal", "大于等于字段");
        OPERATORS.put("Contains", "包含");
        OPERATORS.put("NotContains", "不包含");
        OPERATORS.put("StartsWith", "前缀为");
        OPERATORS.put("NotStartsWith", "前缀不为");
        OPERATORS.put("InList", "命中名单");
        OPERATORS.put("NotInList", "不在名单");
        OPERATORS.put("IsNull", "为空");
        OPERATORS.put("IsNotNull", "不为空");
    }

    private ConditionTextRenderer() {
    }

    /**
     * 渲染条件树为中文可读行（多条件以括号+连接词组合）。
     *
     * @param condition 条件树 JSON（PDCT/SMPL）
     * @param fieldLabels 列名 → 字段显示名（label），可为空 Map
     */
    public static String render(JsonNode condition, Map<String, String> fieldLabels) {
        if (condition == null || condition.isNull()) {
            return "（无条件）";
        }
        return renderNode(condition, fieldLabels == null ? Map.of() : fieldLabels);
    }

    private static String renderNode(JsonNode node, Map<String, String> labels) {
        String className = node.path("class").asText("");
        if ("PDCT".equals(className)) {
            JsonNode children = node.path("conditions");
            if (!children.isArray() || children.isEmpty()) {
                return "（无条件）";
            }
            boolean all = "All".equalsIgnoreCase(node.path("linking").asText("All"));
            String join = all ? " 且 " : " 或 ";
            String prefix = node.path("enabled").asBoolean(true) || !node.has("enabled") ? "" : "非(";
            StringBuilder sb = new StringBuilder();
            if (!prefix.isEmpty()) {
                sb.append(prefix);
            }
            for (int i = 0; i < children.size(); i++) {
                if (i > 0) {
                    sb.append(join);
                }
                sb.append(renderNode(children.get(i), labels));
            }
            if (prefix.contains("(")) {
                sb.append(")");
            }
            return sb.toString();
        }
        // SMPL：操作数 + 操作符 + 操作数
        String operator = OPERATORS.getOrDefault(node.path("operator").asText(""), node.path("operator").asText("未知"));
        JsonNode expressions = node.path("expressions");
        String left = renderOperand(expressions.path(0), labels);
        String right = expressions.size() > 1 ? renderOperand(expressions.path(1), labels) : null;
        return right == null ? left + " " + operator : left + " " + operator + " " + right;
    }

    private static String renderOperand(JsonNode operand, Map<String, String> labels) {
        if (operand == null || operand.isMissingNode() || operand.isNull()) {
            return "（缺失）";
        }
        String className = operand.path("class").asText("");
        if ("ENTATTR".equals(className)) {
            String column = operand.path("column").asText("");
            return labels.getOrDefault(column, column);
        }
        if ("CONST".equals(className)) {
            JsonNode value = operand.path("value");
            return value.isMissingNode() || value.isNull() ? "（空）" : value.asText();
        }
        return "（未知操作数）";
    }
}
