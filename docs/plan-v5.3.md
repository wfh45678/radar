# Radar v5.3 实施方案：规则集条件求值迁移到后端（Groovy 通路整体退役）

> 状态：**已实施完成**（随 v5.3.0 发布）。本文档为方案存档。

## 1. 背景与定位

规则集（RULE_SET）的条件求值是全仓最后一个 Groovy 消费者：前端 groovyUtil.jsx 生成
Groovy 脚本 → engine_rule.SCRIPTS 列存储 → GroovyScriptUtil 编译缓存执行。v4.1 建成的
ConditionEvaluator（20 操作符全量覆盖、语义对齐 Groovy 生成器、12 例单测基线）可直接接管。迁移后：

- 引擎执行只认条件树 JSON（RULE_DEFINITION 转正为唯一条件载体），SCRIPTS 列随基线退役
  （v4.1 DROP 先例 + v5.0「init.sql 基线、无升级 SQL」政策）；
- pom 移除 groovy-all 依赖（依赖瘦身）；
- 顺手修 RuleSetExecutor 打分取值前缀 bug（只认 fields./abstractions. 前缀，features.
  引用比例分静默归零——真 bug，v4.1 迁移起潜伏）。

## 2. 技术决策（已确认）

| 决策点 | 结论 | 理由 |
|--------|------|------|
| 求值入口 | ConditionEvaluator.evaluate(ruleDefinition, data, lists) | 20 操作符全覆盖、语义对齐前端校验、12 例单测基线 |
| 打分取值 | ConditionEvaluator.resolveColumn 统一解析 | 修 features. 前缀静默归零 bug |
| SCRIPTS 列 | 随基线退役（init.sql 删列 + 种子行删值） | v5.0 无升级 SQL 政策 + v4.1 DROP 先例 |
| 策略包 | 读端忽略旧包 scripts 键（FAIL_ON_UNKNOWN 已禁用）；写端不再输出；formatVersion 不 bump | 字段删除属内容收敛 |
| validate | Groovy 预编译告警 → ruleDefinition JSON 可解析校验 | 与条件树唯一载体对齐 |
| 指标 | radar_groovy_compiles_total / radar_groovy_compile_seconds 退役 | Groovy 编译通路消失 |
| 版本 | v5.3.0（NotInList 名单缺失翻转等语义演进） | minor 语义演进，v5.2.2 已被远端 ENRICH OUTPUT 修复占用 |

## 3. 验收标准（已达成）

1. `mvn test` 81 例全绿（Groovy4SeedScriptTest 2 例/GroovyScriptUtilTest 5 例退役 →
   SeedRuleDefinitionTest 3 例接管；FilterCountsParsingTest 2 例保留）；
2. `grep` 零残留：GroovyScriptUtil/generateScript/SCRIPTS 列/scripts 字段/groovy 依赖；
3. 种子规则 85（features.tran_ip_1_day_qty ≥ 30 → MUL 比例分）打分取值 bug 修复回归；
4. 三内置模板 scripts 字段清零；TemplateRedLineTest 零告警断言通过；
5. CI：L3 Testcontainers + Playwright + TemplateRedLineTest 随流水线回归；发布 tag v5.3.0 并推送 Gitee。
