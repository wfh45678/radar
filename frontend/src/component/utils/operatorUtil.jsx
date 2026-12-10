// 显示名经 i18n：渲染点用 t('common:operator.' + op.value)（label 字段仅为结构占位，勿直接渲染）；
// 语言切换后下拉需重开才会取到新值——label 静态常量无法响应 languageChanged，渲染时取 t 是唯一正确姿势
export var Operator = {
    StartsWith:{value:'StartsWith',nextType:'input'},
    Contains:{value:'Contains',nextType:'input'},
    Equal : {value:'Equal',nextType:'input'},
    Less : {value:'Less',nextType:'input'},
    Less_Equal : {value:'Less_Equal',nextType:'input'},
    Greater : {value:'Greater',nextType:'input'},
    Greater_Equal : {value:'Greater_Equal',nextType:'input'},
    InList : {value:'InList',nextType:'list'},
    NotStartsWith : {value:'NotStartsWith',nextType:'input'},
    NotContains : {value:'NotContains',nextType:'input'},
    NotEqual : {value:'NotEqual',nextType:'input'},
    NotInList : {value:'NotInList',nextType:'list'},
    IsNull : {value:'IsNull',nextType:'empty'},
    IsNotNull : {value:'IsNotNull',nextType:'empty'},
    Field_Greater : {value:'Field_Greater',nextType:'field'},
    Field_Less : {value:'Field_Less',nextType:'field'},
    Field_Greater_Equal : {value:'Field_Greater_Equal',nextType:'field'},
    Field_Less_Equal : {value:'Field_Less_Equal',nextType:'field'},
    Field_Equal : {value:'Field_Equal',nextType:'field'},
    Field_Not_Equal : {value:'Field_Not_Equal',nextType:'field'}
};

/*nextType:{
	input,list,empty,field	
}
*/

export var operatorMap={
	'STRING':[
		Operator.StartsWith,
		Operator.NotStartsWith,
		Operator.Contains,
		Operator.NotContains,
		Operator.Equal,
		Operator.NotEqual,
		Operator.InList,		
		Operator.NotInList,
		Operator.IsNull,
		Operator.IsNotNull,
		Operator.Field_Equal,
		Operator.Field_Not_Equal
	],
	'INTEGER':[
		Operator.Equal,
		Operator.NotEqual,
		Operator.InList,		
		Operator.NotInList,
		Operator.Less,
		Operator.Less_Equal,
		Operator.Greater,
		Operator.Greater_Equal,
		Operator.IsNull,
		Operator.IsNotNull,
		Operator.Field_Greater,
		Operator.Field_Less,
		Operator.Field_Greater_Equal,
		Operator.Field_Less_Equal,
		Operator.Field_Equal,
		Operator.Field_Not_Equal
	],
	'DOUBLE':[
		Operator.Equal,
		Operator.NotEqual,
		Operator.InList,		
		Operator.NotInList,
		Operator.Less,
		Operator.Less_Equal,
		Operator.Greater,
		Operator.Greater_Equal,
		Operator.IsNull,
		Operator.IsNotNull,
		Operator.Field_Greater,
		Operator.Field_Less,
		Operator.Field_Greater_Equal,
		Operator.Field_Less_Equal,
		Operator.Field_Equal,
		Operator.Field_Not_Equal
	],
	'LONG':[
		Operator.Equal,
		Operator.NotEqual,
		Operator.InList,		
		Operator.NotInList,
		Operator.Less,
		Operator.Less_Equal,
		Operator.Greater,
		Operator.Greater_Equal,
		Operator.IsNull,
		Operator.IsNotNull,
		Operator.Field_Greater,
		Operator.Field_Less,
		Operator.Field_Greater_Equal,
		Operator.Field_Less_Equal,
		Operator.Field_Equal,
		Operator.Field_Not_Equal
	],
	'':[]
};
