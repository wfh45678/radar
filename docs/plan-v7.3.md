# Radar v7.3 实施方案：统计特征事件过滤条件（AGGREGATE Filter）

> 状态：**已实施完成**（2026-12-13，待随 v7.3.0 发布）。D1~D7 拍板执行；端到端三特征对照互验通过。
> 版本目标 v7.3.0；月度 minor 节奏，目标 2027-01 中旬。
> 来源：用户实测反馈（2026-12-13）——"统计指标目前没有过滤条件"：AGGREGATE 特征聚合时
> 只能按 searchField + status + 时间窗圈数据，无法按事件字段切片（如"近 1 天该设备
> **支付宝渠道**交易金额总和"做不出来）。

## 1. 背景与定位

AGGREGATE 特征是 v7.2 基准确认的成本大头（数量级放大器），也是风控里最常用的统计形态
（频次/金额/占比）。当前聚合口径固定为：

```
filter = eq(searchField, 当前事件值) AND eq(status,"1") AND refDate ∈ [窗口]
```

**缺口**：无法限定"统计哪部分事件"——渠道/端型/成败标志等业务维度切片缺失。
典型诉求：
- 近 1 天该设备**指定渠道**交易金额总和（channel=alipay）
- 近 7 天该用户**大额**交易笔数（amount≥5000）
- 近 30 天该 IP 的**失败**次数（eventResult=fail）

与 v7.2 聚合复合索引的协同：过滤条件追加在 `(searchField, status, refDate)` 复合索引之后
仍走同一索引前缀（等值前缀不变，追加条件在索引扫描结果上过滤）——**索引收益保留**。

## 2. 现状盘点（调研实证）

| 项 | 现状 |
|---|---|
| 聚合查询构造 | `AbstractMongoAggregateFunction.filter()`：eq(searchField)+eq(status)+range(refDate)，无扩展位 |
| definition JSON | `{searchField, functionField, searchIntervalType, searchIntervalValue, ...}`——加键向后兼容（缺省无过滤） |
| 条件语义资产 | `ConditionOperator` 20 枚举（规则条件树在用），其中常量比较类可映射 Mongo：Equal/NotEqual/Less/Less_Equal/Greater/Greater_Equal/InList/NotInList/StartsWith/NotStartsWith/Contains/NotContains/IsNull/IsNotNull（14 个）；Field_ 前缀字段对字段类（6 个）**不映射**（聚合过滤是"字段 vs 常量"语义） |
| 前端特征编辑器 | FeatureModal AGGREGATE 表单：searchField/functionField/窗口类型/窗口值——无过滤区 |
| 策略包 | definition 按原样导出/导入（JsonNode 透传），新键自动兼容；导入校验报告不动 |
| 回测 | v7.1 策略层回测不执行特征（用物化值）——**不受影响、无需改动** |

## 3. 技术决策（评审稿，待拍板）

| # | 决策点 | 建议 | 理由 |
|---|--------|------|------|
| D1 | 条件形态 | **扁平条件列表（AND 连接）**：`conditions: [{column, operator, value}]`，复用 ConditionOperator 常量比较 14 枚举；**不上条件树**（无 OR/嵌套诉求） | 聚合过滤语义天然是"多维切片"（全 AND）；条件树编辑器成本高且场景弱 |
| D2 | 值类型 | value 单态（字符串/数字按字段类型自然比较；InList 为逗号分隔列表）——与规则条件树 CONST 同构 | Mongo Filters 按值类型分派 eq/gte/in/regex |
| D3 | 字段范围 | column 限**事件字段**（fields.*，场景字段字典下拉）——不支持 features.*（聚合时特征值不落 Mongo 事件文档） | 事实约束：Mongo entity 文档只有原始事件字段+attach 特征快照……**核实点**：attach 里的特征值在文档中（合并存储），但聚合语义应基于事件原始字段，限 fields 干净明确 |
| D4 | 索引交互 | 过滤条件不进索引（追加在复合索引扫描后过滤）；若某条件列选择率高（如 status 类），用户可将该字段设 indexed 获得单字段索引辅助 | 索引爆炸防护：不为过滤条件自动建索引 |
| D5 | 存量兼容 | definition 无 conditions 键 = 不过滤（行为零变化）；策略包/导入导出/回测全兼容 | 向后兼容红线 |
| D6 | UI 落位 | FeatureModal AGGREGATE 表单加「过滤条件」动态行（字段下拉/操作符下拉/值输入，添加/删除行），与规则条件编辑体验对齐但简化 | 与现有表单范式一致，零新组件库依赖 |
| D7 | 校验 | 保存时：字段必在场景字段字典、操作符在 14 枚举白名单、IsNull/IsNotNull 无值其余必值；非法条件**整体拒绝**（与 NL 起草双闸门同哲学） | 防脏配置进引擎静默失效 |

## 4. 实施内容

### 4.1 后端

- `AggregateQuery` 增加 `List<FilterCondition> conditions`（新 record/类：column/operator/value）；
- `AggregateExecutor`：解析 `definition.conditions`（缺失=空列表），透传进 AggregateQuery；
- `AbstractMongoAggregateFunction.filter()`：基础过滤后追加 conditions → Mongo Filters 映射：
  Equal→eq / NotEqual→ne / Less→lt / Less_Equal→lte / Greater→gt / Greater_Equal→gte /
  InList→in(拆分) / NotInList→nin / StartsWith→regex(^前缀转义) / Contains→regex / IsNull→
  or(exists false, eq "") / IsNotNull→nor(...)；数值字段按 FieldType 转型比较；
- 校验：FeatureServiceImpl.save 时对 AGGREGATE definition.conditions 做白名单校验
  （D7）；操作符映射工具独立静态方法（可单测）。

### 4.2 前端

- FeatureModal AGGREGATE 区块加「过滤条件」：动态行（Column=场景字段下拉 /
  Operator=14 枚举下拉（复用规则编辑器操作符文案映射）/ Value=Input，IsNull 类隐藏值框）；
- i18n 双语 key（feature 命名空间）+ definition 读写往返。

### 4.3 测试与验收

- L1：操作符→Filters 映射逐个单测（含数值/字符串/列表/转义）；conditions 缺省行为不变；
  非法操作符/字段整体拒绝；
- 测试服务器：场景加"近 1 天该设备 alipay 渠道金额总和"特征（对照：无过滤=总额、
  channel=alipay=渠道额、channel=wechat=另一渠道额，三者数值互验）+ verify-chain 回归。

## 5. 阶段与工作量

| 阶段 | 内容 | 估计 |
|------|------|------|
| T1 | 后端：AggregateQuery/Executor/filter 映射 + 校验 + L1 单测 | 1~1.5 人日 |
| T2 | 前端：FeatureModal 过滤条件区 + i18n + 往返 | 1 人日 |
| T3 | 测试服务器端到端验证 + 收口（CHANGELOG/README/plan） | 0.5 人日 |

合计约 2.5~3 人日。

## 6. 风险与对策

| 风险 | 对策 |
|------|------|
| 过滤条件使聚合更慢（扫描后过滤） | D4：高频过滤字段建议设 indexed；文档写明性能口径 |
| 条件值类型与字段类型不匹配 | 按 FieldType 转型，转型失败按字符串比较（与 ConditionEvaluator 同语义） |
| 脏 definition（手改库/旧包） | 求值端对未知操作符/字段**忽略该条件并 WARN**（管理端保存已有硬校验，双保险） |
| 策略包跨版本 | conditions 缺省兼容（D5），旧版本导入新包时多出的键被忽略 |

## 7. 验收标准

1. `mvn test` 全绿（含新增映射单测）；前端 build 零报错；
2. 端到端：带过滤统计特征数值正确（多渠道对照互验）、无过滤特征行为与 v7.2 完全一致；
3. 校验闭环：非法字段/操作符保存被拒；策略包导出导入往返保留 conditions；
4. 测试服务器 verify-chain 回归通过。
