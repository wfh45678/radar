import React from 'react';
import {withTranslation} from 'react-i18next';
import {Button, Checkbox, Select, Radio, Switch, Form, Row, Col, Modal, Input, InputNumber, Cascader, Tooltip, message} from 'antd';
import {QuestionCircleOutlined} from '@ant-design/icons';

const FormItem = Form.Item;
const RadioGroup = Radio.Group;

import {FetchUtil} from '../../utils/fetchUtil';
import {trim} from '../../utils/validateUtil';

class EditStrategy extends React.Component{

	constructor(props){
		super(props);

		this.state={
			open:false,

			strategyName:'',
			label:'',
			comment:'',
			bottom:'0',
			median:'',
			high:'',
		}

	}

	// 获取表格数据
    fetchData=()=>{
	    FetchUtil('/strategy/'+this.props.row.id,'GET','',
	    	(data) => {
	            const strategy=data.data.strategy;
	        	this.setState({
	        		strategyName:strategy.strategyName,
	        		label:strategy.label,
					comment:strategy.comment,
					bottom:strategy.bottom,
					median:strategy.median,
					high:strategy.high,
	        	});
	        });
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
        state[name] = value;
        this.setState(state);
    }

	showModal=()=>{
		this.fetchData();
		this.setState({
			open:true
		})
	}

	handleSubmit=(validated)=>{
		const { t } = this.props;
		if(!validated){
			Modal.error({
			    title: t('strategy:editStrategy.submit.failedTitle'),
			    content: t('strategy:editStrategy.submit.failedContent'),
			  });
		}
		else{
			var param={};
			param.id=this.props.row.id;
			param.scenarioId=this.props.scenarioId;
			param.strategyName=this.state.strategyName;
			param.label=this.state.label;
			param.comment=this.state.comment;
			param.bottom='0';
			param.median=this.state.median;
			param.high=this.state.high;
			param.status=1;

		    FetchUtil('/strategy/','PUT',JSON.stringify(param),
		    	(data) => {
		    		if(data.success){
		    			message.success(t('strategy:editStrategy.msg.updated'));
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
        	strategyName:{
        		help:'',
        		status:'success'
        	},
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

		if(!this.state.strategyName){
			validate.strategyName.help=t('strategy:editStrategy.validate.strategyNameRequired');
			validate.strategyName.status='warning';
			isValidated=false;
		}else {
			let reg = /^[a-zA-z]\w{1,29}$/;
			let strategyName = this.state.strategyName;
			if(!reg.test(strategyName)){
				validate.strategyName.help=t('strategy:editStrategy.validate.strategyNamePattern');
				validate.strategyName.status='error';
				isValidated=false;
			}
		}
		if(!this.state.label){
			validate.label.help=t('strategy:editStrategy.validate.labelRequired');
			validate.label.status='warning';
			isValidated=false;
		}else {
			let reg = /^[\u4e00-\u9fa5 \w]{2,20}$/;
			let label = this.state.label;
			if(!reg.test(label)){
				validate.label.help=t('strategy:editStrategy.validate.labelPattern');
				validate.label.status='error';
				isValidated=false;

			}
		}
        if(!this.state.median){
        	validate.median.help=t('strategy:editStrategy.validate.medianRequired');
        	validate.median.status='warning';
        	isValidated=false;
        }else if(!/^\d{1,3}/.test(this.state.median)){
        	validate.median.help=t('strategy:editStrategy.validate.medianNumeric');
        	validate.median.status='error';
        	isValidated=false;
        }
        if(!this.state.high){
        	validate.high.help=t('strategy:editStrategy.validate.highRequired');
        	validate.high.status='warning';
        	isValidated=false;
        }else if(!/^\d{1,3}/.test(this.state.high)){
        	validate.high.help=t('strategy:editStrategy.validate.highNumeric');
        	validate.high.status='error';
        	isValidated=false;
        }

		return (
			<span>
				<Tooltip title={t('strategy:editStrategy.btn.edit')} onClick={this.showModal}><a>{t('strategy:editStrategy.btn.edit')}</a></Tooltip>
				<Modal title={t('strategy:editStrategy.title')} open={this.state.open} onOk={this.handleSubmit.bind(this,isValidated)} onCancel={this.handleCancel}>
                    <Form>
							<FormItem required={true} {...formItemLayout} label={t('strategy:editStrategy.form.label')} help={validate.label.help} validateStatus={validate.label.status}>
							<Row>
								<Col span={20}>
									<Input type="text" name="label" value={this.state.label} onChange={this.handleChange}/>
								</Col>
								<Col span={2} offset={1}>
									<Tooltip placement="right" title={t('strategy:editStrategy.tip.label')}>
										<QuestionCircleOutlined style={{fontSize:16}}/>
									</Tooltip>
								</Col>
							</Row>
                        </FormItem>
                        <FormItem {...formItemLayout} label={t('strategy:editStrategy.form.comment')}>
                            <Input type="text" name="comment" value={this.state.comment} onChange={this.handleChange}/>
                        </FormItem>
                        <FormItem required={true} {...formItemLayout} label={t('strategy:editStrategy.form.median')} help={validate.median.help} validateStatus={validate.median.status}>
							<Row>
								<Col span={6}>
									<InputNumber min={1} max={100} name="median" value={this.state.median} onChange={this.handleSelect.bind(this,'median')}/>
								</Col>
								<Col span={2} offset={1}>
									<Tooltip placement="right" title={t('strategy:editStrategy.tip.median')}>
										<QuestionCircleOutlined style={{fontSize:16}}/>
									</Tooltip>
								</Col>
							</Row>
                        </FormItem>
                        <FormItem required={true} {...formItemLayout} label={t('strategy:editStrategy.form.high')} help={validate.high.help} validateStatus={validate.high.status}>
							<Row>
								<Col span={6}>
									<InputNumber min={1} max={100} name="high" value={this.state.high} onChange={this.handleSelect.bind(this,'high')}/>
								</Col>
								<Col span={2} offset={1}>
									<Tooltip placement="right" title={t('strategy:editStrategy.tip.high')}>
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
export default withTranslation()(EditStrategy);
