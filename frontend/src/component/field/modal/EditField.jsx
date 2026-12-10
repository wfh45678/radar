import React from 'react';
import {Button, Checkbox, Select, Radio, Switch, Form, Row, Col, Modal, Input, InputNumber, Cascader, Tooltip, message} from 'antd';
import {QuestionCircleOutlined} from '@ant-design/icons';

const FormItem = Form.Item;
const RadioGroup = Radio.Group;

import {FetchUtil} from '../../utils/fetchUtil';
import {trim} from '../../utils/validateUtil';
import {withTranslation} from 'react-i18next';

class EditField extends React.Component{

	constructor(props){
		super(props);

		this.state={
			open:false,

			fieldName:'',
			label:'',
			fieldType:'',

			fieldTypes:[],
			indexed:false
		}

	    FetchUtil('/common/fieldtypes','GET','',
	    	(data) => {
	            this.setState({
	            	fieldTypes:data.data.fields
	            })
	        });
	}

	// 获取表格数据
    fetchData=()=>{
	    FetchUtil('/field/'+this.props.row.id,'GET','',
	    	(data) => {
	            const field=data.data.field;
	        	this.setState({
	        		fieldName:field.fieldName,
	        		label:field.label,
	        		fieldType:field.fieldType,
					indexed:field.indexed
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
        state[name] = trim(value);
        this.setState(state);
    }

	showModal=()=>{
		this.fetchData();
		this.setState({
			open:true
		})
	}

	onCheck=(e)=>{
		const { t } = this.props;
		if(e.target.checked && this.props.indexedAll>=8){
			Modal.warning({
				title: t('field:edit.warnTitle'),
				content: t('field:edit.indexLimit'),
			});
		}else {
			this.setState({
				indexed:e.target.checked
			});
		}		
	};

	handleSubmit=(validated)=>{
		const { t } = this.props;
		if(!validated){
			Modal.error({
			    title: t('field:edit.submitFailedTitle'),
			    content: t('field:edit.submitFailedContent'),
			  });
		}
		else{
			var param = {};
			param.id = this.props.row.id;
			param.scenarioId = this.props.scenarioId;
			param.fieldName = this.state.fieldName;
			param.label = this.state.label;
			param.fieldType = this.state.fieldType;
			param.indexed = this.state.indexed;

			FetchUtil('/field/', 'PUT', JSON.stringify(param),
				(data) => {
					if (data.success) {
						message.success(t('field:edit.saveOk'));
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
			validate.fieldName.help=t('field:edit.fieldNameRequired');
			validate.fieldName.status='warning';
			isValidated=false;
		}else {
			let reg = /^[a-zA-z]\w{1,29}$/;
			let fieldName = this.state.fieldName;
			if(!reg.test(fieldName)){
				validate.fieldName.help=t('field:edit.fieldNameInvalid');
				validate.fieldName.status='error';
				isValidated=false;
			}
		}
		if(!this.state.label){
			validate.label.help=t('field:edit.labelRequired');
			validate.label.status='warning';
			isValidated=false;
		}else {
			let reg = /^[\u4e00-\u9fa5 \w]{2,20}$/;
			let label = this.state.label;
			if(!reg.test(label)){
				validate.label.help=t('field:edit.labelInvalid');
				validate.label.status='error';
				isValidated=false;

			}
		}
        if(!this.state.fieldType){
        	validate.fieldType.help=t('field:edit.fieldTypeRequired');
        	validate.fieldType.status='warning';
        	isValidated=false;
        }

		return (
			<span>
				<Tooltip title={t('field:edit.edit')} onClick={this.showModal}><a>{t('field:edit.edit')}</a></Tooltip>
				<Modal title={t('field:edit.title')} open={this.state.open} onOk={this.handleSubmit.bind(this,isValidated)} onCancel={this.handleCancel}>
                    <Form>
                        <FormItem required={true} {...formItemLayout} label={t('field:edit.fieldNameLabel')} help={validate.fieldName.help} validateStatus={validate.fieldName.status}>
							<Row>
                        		<Col span={20}>
									<Input type="text" name="fieldName" value={this.state.fieldName} onChange={this.handleChange}/>
                            	</Col>
                            	<Col span={2} offset={1}>
		                            <Tooltip placement="right" title={t('field:edit.fieldNameTip')}>
		                            	<QuestionCircleOutlined style={{fontSize:16}}/>
		                            </Tooltip>
                            	</Col>
                            </Row>
                        </FormItem>
						<FormItem required={true} {...formItemLayout} label={t('field:edit.displayLabel')} help={validate.label.help} validateStatus={validate.label.status}>
							<Row>
								<Col span={20}>
									<Input type="text" name="label" value={this.state.label} onChange={this.handleChange}/>
                            	</Col>
                            	<Col span={2} offset={1}>
		                            <Tooltip placement="right" title={t('field:edit.displayTip')}>
		                            	<QuestionCircleOutlined style={{fontSize:16}}/>
		                            </Tooltip>
                            	</Col>
                            </Row>
                        </FormItem>
                        <FormItem required={true} {...formItemLayout} label={t('field:edit.typeLabel')} help={validate.fieldType.help} validateStatus={validate.fieldType.status}>
							<Row>
								<Col span={10}>
									<Select value={this.state.fieldType} onChange={this.handleSelect.bind(this,'fieldType')} options={[{label:t('field:edit.pleaseSelect'), value:''}, ...this.state.fieldTypes.map(x=>({label:x.desc, value:x.name}))]}/>
                            	</Col>
                            	<Col span={2} offset={1}>
		                            <Tooltip placement="right" title={t('field:edit.typeTip')}>
		                            	<QuestionCircleOutlined style={{fontSize:16}}/>
		                            </Tooltip>
                            	</Col>
                            </Row>
                        </FormItem>
						<FormItem {...formItemLayout} label={t('field:edit.indexedLabel')}>
                        	<Row>
								<Col span={1}>
                            		<Checkbox checked={this.state.indexed} onChange={this.onCheck}></Checkbox>
                            	</Col>
                            	<Col span={2} offset={1}>
		                            <Tooltip placement="right" title={t('field:edit.indexedTip')}>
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
export default withTranslation()(EditField);
