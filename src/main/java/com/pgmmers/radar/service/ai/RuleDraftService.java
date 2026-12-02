package com.pgmmers.radar.service.ai;

import com.fasterxml.jackson.databind.JsonNode;

import java.util.List;

/**
 * NL 起草规则服务（v6.1 T5，简化版）：一句话业务描述 → LLM 结构化规则 JSON →
 * 双闸门校验（结构 + 字典）→ 通过则返回可填充草稿（由前端填充 Rule 表单人工编辑保存），
 * 失败则逐条返回原因。LLM 输出不存在任何绕过人工保存的落库路径。
 *
 * @since 6.1.0
 */
public interface RuleDraftService {

    /**
     * 起草规则草稿。
     *
     * @param scenarioId  场景 id（决定字典上下文：字段/特征/名单）
     * @param description 一句话业务描述（如"同一 IP 1 天内登录超过 5 次则加 30 分"）
     * @return 起草结果（闸门全过 success=true 且 draft 非空；否则 violations 非空且 draft 为 null）
     */
    DraftResult draft(Long scenarioId, String description);

    record DraftResult(boolean success, JsonNode draft, List<String> violations) {
    }
}
