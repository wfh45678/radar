package com.pgmmers.radar.controller.admin;

import com.pgmmers.radar.service.common.CommonResult;
import com.pgmmers.radar.service.label.DecisionLabelService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/**
 * 标签效果报表 API（v7.4 标签回流 lite，管理端 JWT 保护）：
 * 三层效果（模型/策略/规则精准率与误杀率）+ 标注明细分页。
 * 数据源 = engine_decision_label 决策快照（ES 决策日志清理后仍可完整计算）。
 *
 * @since 7.4.0
 */
@RestController
@RequestMapping("/services/v1/label")
@Tag(name = "标签效果(管理端)", description = "标签回流效果报表与标注明细")
public class LabelApiController {

    @Autowired
    private DecisionLabelService decisionLabelService;

    @PostMapping("/effect")
    @Operation(summary = "效果报表：模型/策略/规则三层精准率与误杀率（windowDays 缺省 30）")
    public CommonResult effect(@RequestBody Map<String, Object> body) {
        Long scenarioId = body.get("scenarioId") == null ? null : Long.valueOf(String.valueOf(body.get("scenarioId")));
        Integer windowDays = body.get("windowDays") == null ? null : Integer.valueOf(String.valueOf(body.get("windowDays")));
        CommonResult result = decisionLabelService.effect(scenarioId, windowDays);
        return result;
    }

    @PostMapping("/search")
    @Operation(summary = "标注明细分页（label 可选过滤）")
    public CommonResult search(@RequestBody Map<String, Object> body) {
        Long scenarioId = body.get("scenarioId") == null ? null : Long.valueOf(String.valueOf(body.get("scenarioId")));
        String label = body.get("label") == null ? null : String.valueOf(body.get("label"));
        int page = body.get("page") == null ? 1 : Integer.parseInt(String.valueOf(body.get("page")));
        int size = body.get("size") == null ? 20 : Integer.parseInt(String.valueOf(body.get("size")));
        return decisionLabelService.search(scenarioId, label, page, size);
    }
}
