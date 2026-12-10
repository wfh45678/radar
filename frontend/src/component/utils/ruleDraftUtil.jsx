/**
 * AI 起草草稿 → 规则表单的归一化工具（RuleList 工具栏入口与 Rule 表单内入口共用）。
 * LLM 草稿的 ENTATTR 无 type 字段（prompt 不要求输出），而操作符下拉按 operatorMap[type] 渲染——
 * 填充时按字段树反查补齐 type；反查不到则留空，由 SimpleCondition 的字典防御兜底（空下拉防白屏）。
 */

// column 可能无组前缀（LLM 直出特征名如 reg_ip_1_day_qty），按全路径与叶子 value 双重匹配
export const findTypeByColumn=(nodes,column)=>{
    if(!nodes||!column){ return null; }
    for(let i=0;i<nodes.length;i++){
        const n=nodes[i];
        if(n.children&&n.children.length>0){
            const hit=findTypeByColumn(n.children,column);
            if(hit){ return hit; }
        }
        else if(n.value===column || n.value===String(column).split('.').pop()){
            return n.type||null;
        }
    }
    return null;
}

export const normalizeDraftCondition=(fieldList,node)=>{
    if(!node){ return node; }
    if(node.class=='PDCT'&&node.conditions){
        node.conditions.forEach(c=>normalizeDraftCondition(fieldList,c));
    }
    else if(node.class=='SMPL'&&node.expressions){
        node.expressions.forEach(exp=>{
            if(exp.class=='ENTATTR'&&!exp.type){
                exp.type=findTypeByColumn(fieldList,exp.column)||'';
            }
        });
    }
    return node;
}
