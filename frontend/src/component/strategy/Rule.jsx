
import React from 'react';

import {withTranslation} from 'react-i18next';
import {Form, Input, InputNumber, Breadcrumb, Row, Col, Card, Select, Button, Cascader, Tooltip, message, Modal} from 'antd';
import {PlusOutlined, QuestionCircleOutlined, RobotOutlined} from '@ant-design/icons';

const FormItem = Form.Item;

import ComplexCondition from '../common/ComplexCondition';

import {validateRules} from '../utils/groovyUtil';
import {FetchUtil} from '../utils/fetchUtil';
import {trim} from '../utils/validateUtil';
import {normalizeDraftCondition} from '../utils/ruleDraftUtil';
import AiDraftModal from '../ai/AiDraftModal';
const { Option } = Select;

export class Rule extends React.Component{

	constructor(props){
		super(props);

		if(props.rule!=undefined){
			const rule=props.rule;

			this.state={
				label:rule.label,
				initScore:rule.initScore,
				baseNum:rule.baseNum,
				operator:rule.operator,
				featureName:rule.featureName,
				rate:rule.rate,
				max:rule.max,
				ruleDefinition:rule.ruleDefinition==undefined?null:rule.ruleDefinition
			}
		}
		else{
			this.state={
				label:'',
				initScore:'0',
				baseNum:'0',
				operator:'NONE',
				featureName:'',
				rate:'100',
				max:'0',
				ruleDefinition:null
			}
		}

	}

	handleChange=(e)=>{
        var name = e.target.name;
        var value = e.target.value;
        var state = this.state;
        state[name] = trim(value);
        this.setState(state);
    }

    handleSelect=(name,value)=>{
    	var state = this.state;
		//state[name] = trim(value);
        state[name] = value;

        if(name=='operator'&&value=='NONE'){
        	state['featureName']='';
        }
        this.setState(state);
    }

    handleChangeCondition=(condition,index)=>{
		let ruleDefinition=this.state.ruleDefinition;

		if(condition==null){
			ruleDefinition=null;
		}
		else{
			ruleDefinition=condition;
		}
		this.setState({
			ruleDefinition:ruleDefinition
		})
	}

    handleAddCondition=()=>{
		let ruleDefinition=this.state.ruleDefinition;

		if(ruleDefinition==null){
			ruleDefinition={
			    "class": "PDCT",
			    "enabled": true,
			    "linking": "All",
			    "conditions": [
			        {
			            "class": "SMPL",
			            "enabled": true,
			            "operator": "",
			            "expressions": [
			                {
			                    "class": "ENTATTR",
			                    "type": "",
			                    "column": ""
			                }
			            ]
			        }
			    ]
			}
		}

		this.setState({
			ruleDefinition:ruleDefinition
		})
	}

	handleSubmit=(validated)=>{
		const { t } = this.props;
		if(!validated){
			Modal.error({
			    title: t('strategy:rule.submit.failedTitle'),
			    content: t('strategy:rule.submit.failedContent'),
			  });
		}
		else{
			if(!this.state.ruleDefinition){
				Modal.error({
					title:t('strategy:rule.submit.needCondition')
				});
				return false;
			}
			if(!validateRules(this.state.ruleDefinition)){
				Modal.error({
					title:t('strategy:rule.submit.conditionIncomplete')
				});
				return false;
			}

			var param={};
			if(this.props.rule.id!=0){
				param.id=this.props.rule.id;
			}
			param.scenarioId=this.props.scenarioId;
			param.strategyId=this.props.strategyId;
			param.label=this.state.label;
			param.initScore=this.state.initScore,
			param.baseNum=this.state.baseNum,
			param.operator=this.state.operator,
			param.featureName=this.state.featureName,
			param.rate=this.state.rate,
			param.max=this.state.max,
			param.ruleDefinition=this.state.ruleDefinition;
			param.status=1;

			    FetchUtil('/rule/','PUT',JSON.stringify(param),
			    	(data) => {
			            if(data.success==true){
			            	if(this.props.rule.id==0){
			            		message.success(t('strategy:rule.msg.added'));
			            	}
			            	else{
		                		message.success(t('strategy:rule.msg.updated'));
		                	}
		            	}
		            	else{
		            		message.error(t('strategy:rule.msg.updateFailed'));
		            	}
		            	this.props.reload();
			        });
		}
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

	handleConditionColumn=(name,value,selectedOptions)=>{
		var state = this.state;
		let index=this.props.index;
		let param = "";
		console.log("select:", name, value);
		if(name=='expression'){
			param = value[0] + "." + value[1];
			console.log("param:", param);
			state['featureName'] = param;
		}
		this.setState(state);
	}

	render(){
		const { t } = this.props;
		const formItemLayout = {
            labelCol: { span: 4 },
            wrapperCol: { span: 18 },
        };

        let abstractionList=[];
        if(this.props.fieldList.length>0){
            // v4.1 变量树：fields + features 两组（v3 为 fields/preItems/abstractions 三组）
            const group = this.props.fieldList.find(x=>x.value=='features')
                || this.props.fieldList.find(x=>x.value=='abstractions')
                || {children:[]};
            abstractionList = group.children || [];
	    }

        let validate={
        	label:{
        		help:'',
        		status:'success'
        	},
        	initScore:{
        		help:'',
        		status:'success'
        	},
        	baseNum:{
        		help:'',
        		status:'success'
        	},
        	featureName:{
        		help:'',
        		status:'success'
        	},
        	rate:{
        		help:'',
        		status:'success'
        	},
        	max:{
        		help:'',
        		status:'success'
        	}
        };
        let isValidated=true;

		if(!this.state.label){
			validate.label.help=t('strategy:rule.validate.labelRequired');
			validate.label.status='warning';
			isValidated=false;
		}else {
			let reg = /^[\u4e00-\u9fa5 \w]{2,20}$/;
			let label = this.state.label;
			if(!reg.test(label)){
				validate.label.help=t('strategy:rule.validate.labelPattern');
				validate.label.status='error';
				isValidated=false;

			}
		}
        if(!this.state.initScore){
        	validate.initScore.help=t('strategy:rule.validate.initScoreRequired');
        	validate.initScore.status='warning';
        	isValidated=false;
        }
        if(this.state.baseNum < 0){
        	validate.baseNum.help=t('strategy:rule.validate.baseNumRequired');
        	validate.baseNum.status='warning';
        	isValidated=false;
        }
        if(this.state.operator!='NONE'&&!this.state.featureName){
        	validate.featureName.help=t('strategy:rule.validate.featureNameRequired');
        	validate.featureName.status='warning';
        	isValidated=false;
        }
        if(this.state.rate < 0 ){
        	validate.rate.help=t('strategy:rule.validate.rateRequired');
        	validate.rate.status='warning';
        	isValidated=false;
        }
        if(this.state.max < 0 ){
        	validate.max.help=t('strategy:rule.validate.maxNegative');
        	validate.max.status='warning';
        	isValidated=false;
        }
        // if(!/^[0-9]+$/.test(this.state.initScore)){
        // 	validate.initScore.help='initScore必须为数字';
        // 	validate.initScore.status='error';
        // 	isValidated=false;
        // }
        // if(!/^[0-9]+$/.test(this.state.baseNum)){
        // 	validate.baseNum.help='baseNum必须为数字';
        // 	validate.baseNum.status='error';
        // 	isValidated=false;
        // }
        // if(!/^[0-9]+$/.test(this.state.rate)){
        // 	validate.rate.help='rate必须为数字';
        // 	validate.rate.status='error';
        // 	isValidated=false;
        // }

		return (
			<div>
				<div style={{width:750}}>	                
				<Form>
                    <FormItem required={true} {...formItemLayout} label={t('strategy:rule.form.label')} help={validate.label.help} validateStatus={validate.label.status}>
						<Row>
							<Col span={20}>
								<Input type="text" name="label" value={this.state.label} onChange={this.handleChange}/>
							</Col>
							<Col span={2} offset={1}>
								<Tooltip placement="right" title={t('strategy:rule.tip.label')}>
									<QuestionCircleOutlined style={{fontSize:16}}/>
								</Tooltip>
							</Col>
						</Row>
                    </FormItem>

                    <FormItem required={true} {...formItemLayout} label={t('strategy:rule.form.initScore')} help={validate.initScore.help} validateStatus={validate.initScore.status}>
						<Row>
							<Col span={4}>
								<InputNumber name="initScore" value={this.state.initScore} onChange={this.handleSelect.bind(this,'initScore')}/>
							</Col>
							<Col span={2} offset={1}>
								<Tooltip placement="right" title={t('strategy:rule.tip.initScore')}>
									<QuestionCircleOutlined style={{fontSize:16}}/>
								</Tooltip>
							</Col>
						</Row>
                    </FormItem>

                    <FormItem required={true} {...formItemLayout} label={t('strategy:rule.form.baseNum')} help={validate.baseNum.help} validateStatus={validate.baseNum.status}>
						<Row>
							<Col span={4}>
								<InputNumber name="baseNum" value={this.state.baseNum} onChange={this.handleSelect.bind(this,'baseNum')}/>
							</Col>
							<Col span={2} offset={1}>
								<Tooltip placement="right" title={t('strategy:rule.tip.baseNum')}>
									<QuestionCircleOutlined style={{fontSize:16}}/>
								</Tooltip>
							</Col>
						</Row>
                    </FormItem>

                    <FormItem {...formItemLayout} label={t('strategy:rule.form.operator')}>
                        <Select value={this.state.operator} onChange={this.handleSelect.bind(this,'operator')} options={[{label:t('strategy:rule.operator.NONE'), value:'NONE'}, {label:t('strategy:rule.operator.ADD'), value:'ADD'}, {label:t('strategy:rule.operator.SUB'), value:'SUB'}, {label:t('strategy:rule.operator.MUL'), value:'MUL'}, {label:t('strategy:rule.operator.DIV'), value:'DIV'}]}/>
                    </FormItem>

                    <FormItem {...formItemLayout} label={t('strategy:rule.form.featureName')} help={validate.featureName.help} validateStatus={validate.featureName.status}>
                    {/* 
                        <Select disabled={this.state.operator=='NONE'} value={this.state.featureName} onChange={this.handleSelect.bind(this,'featureName')}> 
                              {abstractionList==undefined?null:abstractionList.map((x,index)=><Option key={x.value+index} value={x.value}>{x.label}</Option>)}  
                        <Select>
                    */}
                        
                    <Cascader
					    options={this.props.fieldList}
					    allowClear={false}
	                    disabled={this.state.operator=='NONE'}
					    displayRender={this.displayRender}
					    
					    defaultValue={this.state.featureName.split('.')}
					    onChange={this.handleConditionColumn.bind(this,'expression')}
						readOnly={this.props.readOnly}

					/>
                    </FormItem>

                    <FormItem required={true} {...formItemLayout} label={t('strategy:rule.form.rate')} help={validate.rate.help} validateStatus={validate.rate.status}>
						<Row>
							<Col span={4}>
								<InputNumber name="rate" value={this.state.rate} onChange={this.handleSelect.bind(this,'rate')}/>
							</Col>
							<Col span={2} offset={1}>
								<Tooltip placement="right" title={t('strategy:rule.tip.rate')}>
									<QuestionCircleOutlined style={{fontSize:16}}/>
								</Tooltip>
							</Col>
						</Row>
                    </FormItem>
                    <FormItem required={true} {...formItemLayout} label={t('strategy:rule.form.max')} help={validate.max.help} validateStatus={validate.max.status}>
						<Row>
							<Col span={4}>
								<InputNumber name="max" value={this.state.max}   onChange={this.handleSelect.bind(this,'max')}/>
							</Col>
							<Col span={2} offset={1}>
								<Tooltip placement="right" title={t('strategy:rule.tip.max')}>
									<QuestionCircleOutlined style={{fontSize:16}}/>
								</Tooltip>
							</Col>
						</Row>
                    </FormItem>
                </Form>
                </div>
                <div>
                	<div>
				    <Tooltip title={t('strategy:rule.condition.add')} onClick={this.handleAddCondition}><span className="addRule"><PlusOutlined />&nbsp;{t('strategy:rule.condition.add')}</span></Tooltip>
                </div>
                <ComplexCondition fieldList={this.props.fieldList} dataList={this.props.dataList} condition={this.state.ruleDefinition} changeParentCondition={this.handleChangeCondition} index={0}/>

					<div className="separate"></div>
					<Row>
				      	<Col span={4} offset={4}>
                        	{this.state.aiEnabled
                        		? <Button ghost type="primary" icon={<RobotOutlined/>} style={{marginRight:8}}
                        			onClick={()=>this.setState({aiDraftOpen:true})}>{t('strategy:rule.btn.aiDraft')}</Button>
                        		: null}
                        	<Button type="primary" onClick={this.handleSubmit.bind(this,isValidated)}>{t('strategy:rule.btn.save')}</Button>{' '}
                        	<Button type="primary" onClick={this.props.delete}>{t('strategy:rule.btn.delete')}</Button>
                        </Col>
                    </Row>
                </div>
				{this.state.aiDraftOpen
					? <AiDraftModal open={this.state.aiDraftOpen} scenarioId={this.props.scenarioId}
						onClose={()=>this.setState({aiDraftOpen:false})}
						onFill={(draft)=>{
							this.setState({
								label:draft.label||'',
								initScore:String(draft.initScore==null?'0':draft.initScore),
								baseNum:String(draft.baseNum==null?'0':draft.baseNum),
								operator:draft.operator||'ADD',
								featureName:draft.featureName||'',
								rate:String(draft.rate==null?'100':draft.rate),
								max:String(draft.max==null?'0':draft.max),
								ruleDefinition:draft.ruleDefinition?normalizeDraftCondition(this.props.fieldList,draft.ruleDefinition):null
							});
						}}/>
					: null}
        	</div>
		);
	}

	componentDidMount(){
		// v6.1：AI 起草入口降级判定（未配置 AI 时按钮不渲染）
		FetchUtil('/ai/config/status','GET','',
				(data)=>{ this.setState({aiEnabled:data.data.enabled===true}); });
	}
}

// 范式：withTranslation 包最内层
export default withTranslation()(Rule);