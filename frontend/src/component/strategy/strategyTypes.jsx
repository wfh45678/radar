// 策略类型（v4.0，v5.1 补全）——与后端 enums/StrategyType 对齐
// 显示名经 i18n：渲染点用 t('strategy:type.' + x.value)（label 静态常量无法响应 languageChanged，勿在顶层调 t）
export const STRATEGY_TYPES = [
    { value: 'RULE_SET', color: 'blue' },
    { value: 'SCORECARD', color: 'gold' },
    { value: 'DECISION_TREE', color: 'purple' },
    { value: 'DECISION_TABLE', color: 'orange' },
    { value: 'LIST_MATCH', color: 'cyan' }
];

export function strategyTypeOf(type) {
    return STRATEGY_TYPES.find(t => t.value === type) || STRATEGY_TYPES[0];
}
