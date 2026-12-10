// 特征类型（v4.1，v5.4 增 MODEL）——与后端 enums/FeatureType 对齐
// 显示名经 i18n（v6.4 T2 批4，仿 operatorUtil 模式）：label 属静态常量、无法响应 languageChanged，
// 故常量只保留 value 等非显示字段，渲染点用 t('feature:type.' + value) / t('feature:fn.' + value) 取显示名
// （zh/en 见 src/locales/feature.*.json）
export const FEATURE_TYPES = [
    { value: 'ENRICH', color: 'blue' },
    { value: 'DERIVED', color: 'gold' },
    { value: 'AGGREGATE', color: 'purple' },
    { value: 'RATIO', color: 'green' },
    { value: 'MODEL', color: 'cyan' }
];

export function featureTypeOf(type) {
    return FEATURE_TYPES.find(t => t.value === type) || { value: type, color: 'default' };
}

/** 特征所属阶段（用于展示）——值为阶段 key，显示名渲染点用 t('feature:stage.' + key) */
export const FEATURE_STAGES = {
    ENRICH: 'preStorage', DERIVED: 'preStorage', AGGREGATE: 'analysis', RATIO: 'analysis', MODEL: 'analysis'
};

// 衍生表达式可用函数（与后端 StandardDerivedFunctions 对齐）
export const DERIVED_FUNCTIONS = [
    { value: 'ADD', arity: [2, 2] },
    { value: 'SUB', arity: [2, 2] },
    { value: 'MUL', arity: [2, 2] },
    { value: 'DIV', arity: [2, 2] },
    { value: 'ABS', arity: [1, 1] },
    { value: 'ROUND', arity: [1, 2] },
    { value: 'CONCAT', arity: [1, 9] },
    { value: 'SUBSTRING', arity: [2, 3] },
    { value: 'UPPER', arity: [1, 1] },
    { value: 'LOWER', arity: [1, 1] },
    { value: 'REGEX_EXTRACT', arity: [2, 2] },
    { value: 'MAPPING', arity: [2, 9] },
    { value: 'COALESCE', arity: [1, 9] }
];
