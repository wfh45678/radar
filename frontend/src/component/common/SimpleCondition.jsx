import React from 'react';

import {Form, Input, Row, Col, Card, Select, Button, Cascader, Tooltip} from 'antd';
import {DeleteOutlined} from '@ant-design/icons';
import {withTranslation} from 'react-i18next';

const FormItem = Form.Item;
const OptGroup = Select.OptGroup;

import {Operator,operatorMap} from '../utils/operatorUtil';

class SimpleCondition extends React.Component{

	constructor(props){
		super(props);
	}

	handleConditionColumn=(name,value,selectedOptions)=>{
		let type=selectedOptions[selectedOptions.length-1].type;
		let condition=this.props.condition;
		let index=this.props.index;
		if(name=='expression'){
			condition.operator='';
			condition.expressions=condition.expressions.slice(0,1);
			condition.expressions[0]={
				class: "ENTATTR", 
				type: type, 
				column: value.join('.')
			}
		}
		else if(name=='expressionOption'){
			if(condition.expressions.length<=1){
				condition.expressions.push({
					class: "ENTATTR", 
					type: type, 
					column: value.join('.')
				})
			}
			else{
				condition.expressions[1]={
					class: "ENTATTR", 
					type: type, 
					column: value.join('.')
				}
			}
		}

		this.props.changeParentCondition(condition,index);
	}

	handleOperator=(value)=>{
		let condition=this.props.condition;
		let index=this.props.index;

		condition.operator=value;
		condition.expressions=condition.expressions.slice(0,1);

		this.props.changeParentCondition(condition,index);
	}

	handleDataList=(value)=>{
		let condition=this.props.condition;
		let index=this.props.index;

		if(condition.expressions.length<=1){
			condition.expressions.push({
				class: "CONST", 
				type: "LIST", 
				value: value
			})
		}
		else{
			condition.expressions[1]={
				class: "CONST", 
				type: "LIST", 
				value: value
			}
		}
		this.props.changeParentCondition(condition,index);
	}

	handleInput=(e)=>{
		var name = e.target.name;
        var value = e.target.value;

        let condition=this.props.condition;
		let index=this.props.index;
		const type=condition.expressions[0].type;
		if(condition.expressions.length<=1){
			condition.expressions.push({
				class: "CONST", 
				type: type, 
				value: value
			})
		}
		else{
			condition.expressions[1]={
				class: "CONST", 
				type: type, 
				value: value
			}
		}
		this.props.changeParentCondition(condition,index);
	}

	handleDelete=()=>{
		this.props.changeParentCondition(null,this.props.index);
	}

	// selectedOptions 中可能存在 null（value 路径在 fieldList 中匹配不到：字段树未加载完成或字段已变更），需判空防止白屏
	displayRender = (labels, selectedOptions) => labels.map((label, i) => {
	  const option = selectedOptions && selectedOptions[i];
	  const key = (option ? option.value : label) + i;
	  if (i === labels.length - 1) {
	    return (
	      <span key={key}>
	        {label}
	      </span>
	    );
	  }
	  return <span key={key}>{label} / </span>;
	})

	render(){
		const { t } = this.props;
		let condition=this.props.condition;
		let expression=condition.expressions[0];
		let expressionOption=condition.expressions[1];
		// 字典防御：AI 起草填充路径的 type/operator 可能不在字典（LLM 直出无 type），取空兜底防白屏
		let operatorOptions=operatorMap[expression.type]||[];
		let nextType=(Operator[condition.operator]||{}).nextType;
		return (
			<div className="condition-row" style={{marginLeft:20}}>
  					<Cascader
					    options={this.props.fieldList}
					    allowClear={false}
					    value={expression.column.split('.')}
					    displayRender={this.displayRender}
					    onChange={this.handleConditionColumn.bind(this,'expression')}
						readOnly={this.props.readOnly}

					  />
					<Select dropdownMatchSelectWidth={false} readOnly={this.props.readOnly} value={condition.operator} onChange={this.handleOperator} options={[...operatorOptions.map(op=>({label:t('common:operator.'+op.value), value:op.value}))]}/>
				{condition.operator==''?'':
					nextType=='input'?(
						<Input style={{width:200}} type="text" readOnly={this.props.readOnly} value={expressionOption==undefined?'':expressionOption.value} onChange={this.handleInput}/>):
					nextType=='list'?(
						<Select dropdownMatchSelectWidth={false} readOnly={this.props.readOnly} value={expressionOption==undefined?'':expressionOption.value} onChange={this.handleDataList} options={[...(this.props.dataList||[]).map(op=>({label:op.label, value:op.name}))]}/>
					):
					nextType=='field'?(
						<Cascader
						    options={this.props.fieldList}
						    allowClear={false}
						    value={expressionOption&&expressionOption.column?expressionOption.column.split('.'):[]}
						    displayRender={this.displayRender}
						    onChange={this.handleConditionColumn.bind(this,'expressionOption')}
							readOnly={this.props.readOnly}
						  />
					):''
				}
				{this.props.readOnly!=true?<Tooltip title={t('common:condition.delete')} onClick={this.handleDelete}><DeleteOutlined style={{fontSize:16,lineHeight:"22px"}}/></Tooltip>:''}
			</div>
		);
	}
}

export default withTranslation()(SimpleCondition);