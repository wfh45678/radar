package com.pgmmers.radar.service.ai;

import com.fasterxml.jackson.databind.JsonNode;
import com.pgmmers.radar.enums.ConditionOperator;
import com.pgmmers.radar.enums.Operator;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * NL 起草规则双闸门校验器（v6.1 T5，纯静态可单测）：
 * ① 结构闸门——条件树递归形态 + 操作符 ∈ ConditionOperator 20 枚举白名单 + 操作数完备；
 * ② 字典闸门——ENTATTR.column ∈ 字段∪特征字典，InList/NotInList 常量 ∈ 名单字典。
 * 任一失败即整体拒绝（violations 非空），绝不放行半成品草稿。
 *
 * @since 6.1.0
 */
public final class RuleDraftValidator {

    private RuleDraftValidator() {
    }

    /**
     * 校验草稿完整性。
     *
     * @param draft       LLM 草稿 JSON（label/comment/initScore/baseNum/operator/rate/max/featureName/ruleDefinition）
     * @param fieldNames  字段字典（裸名）
     * @param featureNames 特征字典（裸名，不含 features. 前缀）
     * @param listNames   名单字典（名单名）
     * @return violations（空列表 = 通过）
     */
    public static List<String> validate(JsonNode draft, Set<String> fieldNames,
                                        Set<String> featureNames, Set<String> listNames) {
        List<String> violations = new ArrayList<>();
        if (draft == null || !draft.isObject()) {
            violations.add("草稿不是 JSON 对象");
            return violations;
        }
        if (draft.path("label").asText("").isBlank()) {
            violations.add("缺少规则名称（label）");
        }
        for (String p : new String[]{"initScore", "baseNum", "rate", "max"}) {
            JsonNode v = draft.path(p);
            if (!v.isNumber() && !(v.isTextual() && v.asText("").matches("-?\\d+(\\.\\d+)?"))) {
                violations.add("计分参数 " + p + " 缺失或不是数值");
            }
        }
        String operator = draft.path("operator").asText("");
        if (!isScoringOperator(operator)) {
            violations.add("计分运算符 " + operator + " 不在白名单（ADD/SUB/MUL/DIV）");
        }
        String featureName = draft.path("featureName").asText("");
        String bareFeature = featureName.startsWith("features.") ? featureName.substring("features.".length()) : featureName;
        if (bareFeature.isBlank() || !(featureNames.contains(bareFeature) || featureNames.contains(featureName))) {
            violations.add("得分操作数 " + featureName + " 不在特征字典（引用特征须已存在）");
        }
        JsonNode ruleDefinition = draft.path("ruleDefinition");
        if (!ruleDefinition.isObject()) {
            violations.add("缺少条件树（ruleDefinition）");
        } else {
            validateCondition(ruleDefinition, fieldNames, featureNames, listNames, violations);
        }
        return violations;
    }

    /** 条件树递归校验：PDCT{linking,conditions[]} / SMPL{operator∈白名单, expressions, 操作数完备}。 */
    private static void validateCondition(JsonNode node, Set<String> fieldNames, Set<String> featureNames,
                                          Set<String> listNames, List<String> violations) {
        String className = node.path("class").asText("");
        if ("PDCT".equals(className)) {
            String linking = node.path("linking").asText("");
            if (!"All".equalsIgnoreCase(linking) && !"Any".equalsIgnoreCase(linking)) {
                violations.add("组合条件 linking 非法（仅 All/Any）: " + linking);
            }
            JsonNode children = node.path("conditions");
            if (!children.isArray() || children.isEmpty()) {
                violations.add("组合条件（PDCT）缺少子条件");
                return;
            }
            for (JsonNode child : children) {
                validateCondition(child, fieldNames, featureNames, listNames, violations);
            }
            return;
        }
        if (!"SMPL".equals(className)) {
            violations.add("条件节点 class 非法（仅 PDCT/SMPL）: " + className);
            return;
        }
        String operator = node.path("operator").asText("");
        if (!isConditionOperator(operator)) {
            violations.add("条件操作符 " + operator + " 不在白名单（20 枚举，见文档）");
            return;
        }
        JsonNode expressions = node.path("expressions");
        if (!expressions.isArray() || expressions.isEmpty() || expressions.size() > 2) {
            violations.add("条件操作数数量非法（1~2 个）");
            return;
        }
        for (int i = 0; i < expressions.size(); i++) {
            JsonNode operand = expressions.get(i);
            String operandClass = operand.path("class").asText("");
            if ("ENTATTR".equals(operandClass)) {
                String column = operand.path("column").asText("");
                if (column.isBlank()) {
                    violations.add("第 " + (i + 1) + " 个操作数未选字段");
                } else if (!fieldNames.contains(column) && !featureNames.contains(column)
                        && !featureNames.contains(stripFeaturePrefix(column))) {
                    violations.add("操作数字段 " + column + " 不在字段/特征字典");
                }
            } else if ("CONST".equals(operandClass)) {
                JsonNode value = operand.path("value");
                if (value.isMissingNode() || value.isNull() || value.asText("").isBlank()) {
                    violations.add("第 " + (i + 1) + " 个操作数常量值为空");
                } else if ("InList".equals(operator) || "NotInList".equals(operator)) {
                    if (!listNames.contains(value.asText())) {
                        violations.add("名单 " + value.asText() + " 不在名单字典（InList/NotInList 引用名单须已存在）");
                    }
                }
            } else {
                violations.add("第 " + (i + 1) + " 个操作数 class 非法（仅 ENTATTR/CONST）: " + operandClass);
            }
        }
    }

    /** 条件操作符白名单：ConditionOperator 枚举（20 个）机器判定。 */
    public static boolean isConditionOperator(String operator) {
        return ConditionOperator.of(operator) != null;
    }

    /** 计分运算符白名单：Operator 枚举（ADD/SUB/MUL/DIV）。 */
    public static boolean isScoringOperator(String operator) {
        try {
            Operator.valueOf(operator);
            return true;
        } catch (IllegalArgumentException e) {
            return false;
        }
    }

    private static String stripFeaturePrefix(String name) {
        return name.startsWith("features.") ? name.substring("features.".length()) : name;
    }
}
