package com.pgmmers.radar.service.label;

import com.pgmmers.radar.controller.engine.SyncLabelRequest;
import com.pgmmers.radar.service.common.CommonResult;

import java.util.Map;

/**
 * 决策标注服务（v7.4 标签回流 lite）：syncLabel 落库（含决策快照）、
 * 效果报表（模型/策略/规则三层精准率与误杀率）、标注明细分页。
 *
 * <p>指标口径（详见 docs/label-feedback.md）：对规则 R——
 * 精准率 = (命中R ∧ FRAUD_CONFIRMED) / (命中R ∧ 已标注)；
 * 误杀率 = (命中R ∧ FALSE_POSITIVE) / (命中R ∧ 已标注)；
 * 召回率需放行侧也抽样推送标签，报表必须展示标注覆盖率。</p>
 *
 * @since 7.4.0
 */
public interface DecisionLabelService {

    /** 落库（latest wins 覆盖）：决策快照检索失败时 success=false + 可读 msg。 */
    CommonResult saveLabel(SyncLabelRequest request);

    /**
     * 效果报表（三层）：data.model / data.strategies / data.rules / data.coverage。
     * windowDays 缺省 30，按标注 UPDATE_TIME 过滤。
     */
    CommonResult effect(Long scenarioId, Integer windowDays);

    /** 标注明细分页（label 可选过滤）。data.rows + data.total。 */
    CommonResult search(Long scenarioId, String label, int page, int size);

    /** 效果聚合（供规则健康巡检「低效规则」类复用）：key=规则标识，value=[已标注, 欺诈确认, 误报误杀]。 */
    Map<String, long[]> ruleLabelStats(Long scenarioId, int windowDays);
}
