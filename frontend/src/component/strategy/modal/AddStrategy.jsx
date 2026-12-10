import React from 'react';
import {withTranslation} from 'react-i18next';
import {Button, Checkbox, Select, Radio, Switch, Form, Row, Col, Modal, Input, InputNumber, Cascader, Tooltip, message} from 'antd';
import {QuestionCircleOutlined} from '@ant-design/icons';

const FormItem = Form.Item;
const RadioGroup = Radio.Group;

import {FetchUtil} from '../../utils/fetchUtil';
import {trim} from '../../utils/validateUtil';
import {STRATEGY_TYPES} from '../strategyTypes';

class AddStrategy extends React.Component{

	constructor(props){
		super(props);

		this.state={
			open:false,

			strategyName:'',
			label:'',
			comment:'',
			bottom:'',
			median:'',
			high:'',
			type:'RULE_SET',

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
        // antd 兼容：Radio.Group/Checkbox onChange 传事件对象，InputNumber/Select 直接传值
        if (value && value.target) {
            value = value.target.value !== undefined ? value.target.value : value.target.checked;
        }
        state[name] = value;
        this.setState(state);
    }


	showModal=()=>{
		this.setState({
			strategyName:'',
			label:'',
			comment:'',
			bottom:'',
			median:'',
			high:'',
			type:'RULE_SET',
			open:true
		})
	}

	handleSubmit=(validated)=>{
		const { t } = this.props;
		if(!validated){
			Modal.error({
			    title: t('strategy:addStrategy.submit.failedTitle'),
			    content: t('strategy:addStrategy.submit.failedContent'),
			  });
		}
		else{
			var param={};
			param.scenarioId=this.props.scenarioId;
			param.strategyName=this.state.strategyName;
			param.label=this.state.label;
			param.comment=this.state.comment;
			param.bottom=this.state.bottom;
			param.median=this.state.median;
			param.high=this.state.high;
			param.type=this.state.type;
			param.status=1;

			FetchUtil('/strategy/','PUT',JSON.stringify(param),
		    	(data) => {
		    		if(data.success){
		    			message.success(t('strategy:addStrategy.msg.added'));
		    		}else{
		    			message.error(data.msg);
		    		}
		            this.setState({
		            	open:false
		            });
		            this.props.reload();
		        });
		}
	}

	handleCancel=()=>{
		this.setState({
			open:false
		})
	}

	render(){
		const { t } = this.props;
		const formItemLayout = {
            labelCol: { span: 6 },
            wrapperCol: { span: 16 },
        };

        let validate={
			label:{
        		help:'',
        		status:'success'
        	},
        	median:{
        		help:'',
        		status:'success'
        	},
        	high:{
        		help:'',
        		status:'success'
        	}
        };
        let isValidated=true;

		if(!this.state.label){
			validate.label.help=t('strategy:addStrategy.validate.labelRequired');
			validate.label.status='warning';
			isValidated=false;
		}else {
			let reg = /^[\u4e00-\u9fa5 \w]{2,20}$/;
			let label = this.state.label;
			if(!reg.test(label)){
				validate.label.help=t('strategy:addStrategy.validate.labelPattern');
				validate.label.status='error';
				isValidated=false;

			}
		}
        if(!this.state.median){
        	validate.median.help=t('strategy:addStrategy.validate.medianRequired');
        	validate.median.status='warning';
        	isValidated=false;
        }else if(!/^\d{1,3}/.test(this.state.median)){
        	validate.median.help=t('strategy:addStrategy.validate.medianNumeric');
        	validate.median.status='error';
        	isValidated=false;
        }
        if(!this.state.high){
        	validate.high.help=t('strategy:addStrategy.validate.highRequired');
        	validate.high.status='warning';
        	isValidated=false;
        }else if(!/^\d{1,3}/.test(this.state.high)){
        	validate.high.help=t('strategy:addStrategy.validate.highNumeric');
        	validate.high.status='error';
        	isValidated=false;
        }

		return (
			<span>
				<Button onClick={this.showModal} type="primary">{t('strategy:addStrategy.btn.add')}</Button>
				<Modal title={t('strategy:addStrategy.title')} open={this.state.open} onOk={this.handleSubmit.bind(this,isValidated)} onCancel={this.handleCancel}>
                    <Form>
							<FormItem required={true} {...formItemLayout} label={t('strategy:addStrategy.form.label')} help={validate.label.help} validateStatus={validate.label.status}>
							<Row>
								<Col span={20}>
									<Input type="text" name="label" value={this.state.label} onChange={this.handleChange}/>
								</Col>
								<Col span={2} offset={1}>
									<Tooltip placement="right" title={t('strategy:addStrategy.tip.label')}>
										<QuestionCircleOutlined style={{fontSize:16}}/>
									</Tooltip>
								</Col>
							</Row>
                        </FormItem>
                        <FormItem {...formItemLayout} label={t('strategy:addStrategy.form.comment')}>
                            <Input type="text" name="comment" value={this.state.comment} onChange={this.handleChange}/>
                        </FormItem>
                        <FormItem {...formItemLayout} label={t('strategy:addStrategy.form.type')}>
                            <RadioGroup value={this.state.type} onChange={this.handleSelect.bind(this,'type')}>
                                {STRATEGY_TYPES.map(x => <Radio key={x.value} value={x.value}>{t('strategy:type.'+x.value)}</Radio>)}
                            </RadioGroup>
                        </FormItem>
                        <FormItem required={true} {...formItemLayout} label={t('strategy:addStrategy.form.median')} help={validate.median.help} validateStatus={validate.median.status}>
							<Row>
								<Col span={6}>
									<InputNumber min={1} max={100} name="median" value={this.state.median} onChange={this.handleSelect.bind(this,'median')}/>
								</Col>
								<Col span={2} offset={1}>
									<Tooltip placement="right" title={t('strategy:addStrategy.tip.median')}>
										<QuestionCircleOutlined style={{fontSize:16}}/>
									</Tooltip>
								</Col>
							</Row>
                        </FormItem>
                        <FormItem required={true} {...formItemLayout} label={t('strategy:addStrategy.form.high')} help={validate.high.help} validateStatus={validate.high.status}>
							<Row>
								<Col span={6}>
									<InputNumber min={1} max={100} name="high" value={this.state.high} onChange={this.handleSelect.bind(this,'high')}/>
								</Col>
								<Col span={2} offset={1}>
									<Tooltip placement="right" title={t('strategy:addStrategy.tip.high')}>
										<QuestionCircleOutlined style={{fontSize:16}}/>
									</Tooltip>
								</Col>
							</Row>
                        </FormItem>
                    </Form>
                </Modal>
            </span>
		);
	}

}

// 范式：withTranslation 包最内层
export default withTranslation()(AddStrategy);
