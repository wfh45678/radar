/**
 * 条件树前端校验工具（v5.3）：条件求值已迁移后端 ConditionEvaluator，
 * 此处仅保留纯前端完整性校验（原 Groovy 生成器 generateScript 已退役）。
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
            return getExpression(expressions[1])&&getExpression(expressions[0]);
        case "IsNull":
        case "IsNotNull":
            return getExpression(expressions[0])&&true;
    }

    return true;
}