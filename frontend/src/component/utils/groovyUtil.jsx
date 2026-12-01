/**
 * 条件树前端校验工具（v5.3）：条件求值已迁移后端 ConditionEvaluator，
 * 此处仅保留纯前端完整性校验（原 Groovy 生成器 generateScript 已退役）。
 *
 * v5.5.1 修复：v5.3 退役生成器时 validateRule 的操作符分支仍残留对已删除
 * getExpression 的调用 → 保存含操作符的条件时 ReferenceError（构建期不检查
 * 未定义标识符，E2E 未覆盖保存路径故漏网）。此处按原语义复原为纯完整性判定：
 * 表达式存在且操作数完备（ENTATTR 须选字段、CONST 须填值）返回真值。
 */
export let validateRules = function(jsonObject) {
    if(jsonObject==null){
        return true;
    }

    let conditions = jsonObject["conditions"];
    for (let i in conditions) {
        if(!validateRule(conditions[i])){
            return false;
        }
    }
    return true;
}

/** 表达式操作数完整性：ENTATTR 需已选列、CONST 需已填值（完整返回真值，否则 null）。 */
function getExpression(expreObject) {
    if(!expreObject){
        return null;
    }
    var className = expreObject["class"];
    if (className == "ENTATTR") {
        return expreObject["column"] ? expreObject["column"] : null;
    }
    if (className == "CONST") {
        var value = expreObject["value"];
        return (value==null || value==='') ? null : String(value);
    }
    return null;
}

function validateRule(ruleObject){
    var className = ruleObject["class"];
    var operator = ruleObject["operator"];
    var expressions = ruleObject["expressions"];
    if (className == "PDCT") {
        return validateRules(ruleObject);
    }

    if(!operator){
        return false;
    }

    switch (operator) {
        case "StartsWith":
        case "NotStartsWith":
        case "Contains":
        case "NotContains":
        case "Equal":
        case "Field_Equal":
        case "NotEqual":
        case "Field_Not_Equal":
        case "Less":
        case "Field_Less":
        case "Less_Equal":
        case "Field_Less_Equal":
        case "Greater":
        case "Field_Greater":
        case "Greater_Equal":
        case "Field_Greater_Equal":
        case "InList":
        case "NotInList":
            return !!(getExpression(expressions[1])&&getExpression(expressions[0]));
        case "IsNull":
        case "IsNotNull":
            return !!(getExpression(expressions[0])&&true);
    }

    return true;
}
