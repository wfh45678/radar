package com.pgmmers.radar.service.engine.backtest;

import java.util.List;

/**
 * 策略回测（v7.1）：以历史事件离线重放策略配置，产出沙箱 vs 生产决策对比报告。
 *
 * <p>回测四军规：零写入（不碰 Mongo/Redis/ES/MySQL）、零外呼（不执行任何插件）、
 * 对照同源（生产决策读同一 ES 事件文档，不重算）、结果即抛（报告不落库）。</p>
 *
 * <p>范围=策略层：features 取事件文档物化值（ENRICH/AGGREGATE/MODEL 不重算），
 * 只重放五类策略执行器；名单按当前内容回放（历史名单形态不可回溯，报告标注）。
 * 逐规则命中对比的 join 键=策略名+规则 label（副本规则 id 经 copy 重映射，id 不可跨侧对齐）。</p>
 *
 * @since 7.1.0
 */
public interface BacktestService {

    /** 回测请求：事件源=生产场景（读其 ES 事件文档），配置源=被测场景（读其策略配置，通常为副本）。毫秒时间戳。 */
    record BacktestRequest(Long sourceScenarioId, Long targetScenarioId,
                           Long beginTime, Long endTime, Integer limit) {
    }

    /** 决策分布（pass/review/reject 计数）。 */
    record Dist(long pass, long review, long reject) {
        public long total() {
            return pass + review + reject;
        }
    }

    /** 逐规则命中对比；comparable=false 表示对侧无同 label 规则（单侧计数）。 */
    record RuleCompare(String strategy, String ruleLabel, Long prodHits, Long sandHits, boolean comparable) {
    }

    /** 逐策略对比；comparable=false 表示生产文档无同名策略（新增/改名，无生产对照）。 */
    record StrategyCompare(String strategy, boolean comparable, Dist prod, Dist sand,
                           List<RuleCompare> rules) {
    }

    /** 报告提示：code 由前端 i18n 映射（report:backtest.note.&lt;code&gt;），args 为插值参数。 */
    record Note(String code, List<String> args) {
    }

    /** 回测报告：total=窗口内事件文档数，sampled=实际回放数，truncated=触达上限截断。 */
    record BacktestReport(Long sourceScenarioId, Long targetScenarioId,
                          long beginTime, long endTime, long total, long sampled, boolean truncated,
                          long elapsedMs, List<StrategyCompare> strategies, List<Note> notes) {
    }

    /**
     * 执行回测（同步纯 CPU，读旁路零写入）。
     *
     * @throws IllegalArgumentException 场景不存在 / 索引未建 / 时间窗非法等参数错误
     * @throws IllegalStateException    ES 访问失败
     */
    BacktestReport backtest(BacktestRequest request);
}
