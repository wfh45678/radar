package com.pgmmers.radar.service.ai;

/**
 * 决策解释服务（v6.0 T2）：组装单笔决策全上下文（ES 决策文档 + MySQL 规则字典），
 * 生成材料封闭的 LLM 解释。全部现读、无新表、无回写。
 *
 * @since 6.0.0
 */
public interface DecisionExplainService {

    /**
     * 组装解释材料（供单测断言裁剪/脱敏/渲染）。
     *
     * @param scenarioId    场景 id
     * @param reqId         事件唯一键（entryName 字段值）
     * @param maskSensitive 是否脱敏（来自 AI 配置 MASK_SENSITIVE）
     * @return 材料结构化载体（含 system prompt 与用户材料 JSON 文本）
     */
    ExplainMaterial buildMaterial(Long scenarioId, String reqId, boolean maskSensitive);

    /**
     * 解释材料：system prompt + 用户材料 + 元信息（命中规则数等）。
     */
    record ExplainMaterial(String systemPrompt, String userMaterial, int hitRuleCount) {
    }
}
