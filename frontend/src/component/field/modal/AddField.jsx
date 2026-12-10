import React from 'react';
import {Button, Checkbox, Select, Radio, Switch, Form, Row, Col, Modal, Input, InputNumber, Cascader, Tooltip, message} from 'antd';
import {QuestionCircleOutlined} from '@ant-design/icons';

const FormItem = Form.Item;
const RadioGroup = Radio.Group;

import {FetchUtil} from '../../utils/fetchUtil';
import {trim} from '../../utils/validateUtil';
import {withTranslation} from 'react-i18next';

class AddField extends React.Component{

	constructor(props){
		super(props);

		this.state={
			open:false,

			fieldName:'',
			label:'',
			fieldType:'',
			indexed:false,

			fieldTypes:[]
		}

		FetchUtil('/common/fieldtypes','GET','',
	    	(data) => {
	            this.setState({
	            	fieldTypes:data.data.fields
	            })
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
        state[name] = trim(value);
        this.setState(state);
    }

	onCheck=(e)=>{
		const { t } = this.props;
		if(e.target.checked && this.props.indexedAll>=8){
			Modal.warning({
				title: t('field:add.warnTitle'),
				content: t('field:add.indexLimit'),
			});
		}else {
			this.setState({
				indexed:e.target.checked
			});
		}
	};

	showModal=()=>{
		this.setState({
			open:true,

			fieldName:'',
			label:'',
			fieldType:''
		})
	}

	handleSubmit=(validated)=>{
		const { t } = this.props;

		if(!validated){
			Modal.error({
			    title: t('field:add.submitFailedTitle'),
			    content: t('field:add.submitFailedContent'),
			  });
		}
		else{
			var param = {};
			param.scenarioId = this.props.scenarioId;
			param.fieldName = this.state.fieldName;
			param.label = this.state.label;
			param.fieldType = this.state.fieldType;
			param.indexed = this.state.indexed;

			FetchUtil('/field/', 'PUT', JSON.stringify(param),
				(data) => {
					if (data.success) {
						message.success(t('field:add.saveOk'));
					} else {
						message.error(data.msg);
					}
					this.setState({
						open: false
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
        	fieldName:{
        		help:'',
        		status:'success'
        	},
			label:{
        		help:'',
        		status:'success'
        	},
        	fieldType:{
        		help:'',
        		status:'success'
        	}
        };
        let isValidated=true;
		
		if(!this.state.fieldName){
			validate.fieldName.help=t('field:add.fieldNameRequired');
			validate.fieldName.status='warning';
			isValidated=false;
		}else {
			let reg = /^[a-zA-z]\w{1,29}$/;
			let fieldName = this.state.fieldName;
			if(!reg.test(fieldName)){
				validate.fieldName.help=t('field:add.fieldNameInvalid');
				validate.fieldName.status='error';
				isValidated=false;
			}
		}
		if(!this.state.label){
			validate.label.help=t('field:add.labelRequired');
			validate.label.status='warning';
			isValidated=false;
		}else {
			let reg = /^[\u4e00-\u9fa5 \w]{2,20}$/;
			let label = this.state.label;
			if(!reg.test(label)){
				validate.label.help=t('field:add.labelInvalid');
				validate.label.status='error';
				isValidated=false;
			}
		}
        if(!this.state.fieldType){
        	validate.fieldType.help=t('field:add.fieldTypeRequired');
        	validate.fieldType.status='warning';
        	isValidated=false;
        }

		return (
			<span>
				<Button onClick={this.showModal} type="primary">{t('field:add.addBtn')}</Button>
				<Modal title={t('field:add.title')} open={this.state.open} onOk={this.handleSubmit.bind(this,isValidated)} onCancel={this.handleCancel}>
                    <Form>
                        <FormItem required={true} {...formItemLayout} label={t('field:add.fieldNameLabel')} help={validate.fieldName.help} validateStatus={validate.fieldName.status}>
							<Row>
                        		<Col span={20}>
									<Input type="text" name="fieldName" value={this.state.fieldName} onChange={this.handleChange}/>
                            	</Col>
                            	<Col span={2} offset={1}>
		                            <Tooltip placement="right" title={t('field:add.fieldNameTip')}>
		                            	<QuestionCircleOutlined style={{fontSize:16}}/>
		                            </Tooltip>
                            	</Col>
                            </Row>
                        </FormItem>
						<FormItem required={true} {...formItemLayout} label={t('field:add.displayLabel')} help={validate.label.help} validateStatus={validate.label.status}>
							<Row>
								<Col span={20}>
									<Input type="text" name="label" value={this.state.label} onChange={this.handleChange}/>
                            	</Col>
                            	<Col span={2} offset={1}>
		                            <Tooltip placement="right" title={t('field:add.displayTip')}>
		                            	<QuestionCircleOutlined style={{fontSize:16}}/>
		                            </Tooltip>
                            	</Col>
                            </Row>
                        </FormItem>
                        <FormItem required={true} {...formItemLayout} label={t('field:add.typeLabel')} help={validate.fieldType.help} validateStatus={validate.fieldType.status}>
							<Row>
								<Col span={10}>
									<Select value={this.state.fieldType} onChange={this.handleSelect.bind(this,'fieldType')} options={[{label:t('field:add.pleaseSelect'), value:''}, ...this.state.fieldTypes.map(x=>({label:x.desc, value:x.name}))]}/>
                            	</Col>
                            	<Col span={2} offset={1}>
		                            <Tooltip placement="right" title={t('field:add.typeTip')}>
		                            	<QuestionCircleOutlined style={{fontSize:16}}/>
		                            </Tooltip>
                            	</Col>
                            </Row>
                        </FormItem>

						<FormItem {...formItemLayout} label={t('field:add.indexedLabel')}>
                        	<Row>
								<Col span={1}>
                            		<Checkbox checked={this.state.indexed} onChange={this.onCheck}></Checkbox>
                            	</Col>
                            	<Col span={2} offset={1}>
		                            <Tooltip placement="right" title={t('field:add.indexedTip')}>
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

// HOC 顺序（全站范式，T2 照抄）：withTranslation 包最内层
export default withTranslation()(AddField);
