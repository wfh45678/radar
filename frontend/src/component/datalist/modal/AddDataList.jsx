import React from 'react';
import {Button, Checkbox, Select, Radio, Switch, Form, Row, Col, Modal, Input, InputNumber, Cascader, Tooltip, message} from 'antd';
import {withTranslation} from 'react-i18next';
import {QuestionCircleOutlined} from '@ant-design/icons';

const FormItem = Form.Item;
const RadioGroup = Radio.Group;

import {FetchUtil} from '../../utils/fetchUtil';
import {trim} from '../../utils/validateUtil';

class AddDataList extends React.Component{

	constructor(props){
		super(props);

		this.state={
			open:false,

			name:'',
			label:'',
			comment:'',
			listType:'',
			status:"1",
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
        state[name] = trim(value);
        this.setState(state);
    }

	showModal=()=>{
		this.setState({
			open:true,

			name:'',
			label:'',
			comment:'',
			listType:'',
			status:"1",
		})
	}

	handleSubmit=(validated)=>{
		const { t } = this.props;
		if(!validated){
			Modal.error({
			    title: t('datalist:add.msg.submitFailed'),
			    content: t('datalist:add.msg.invalidForm'),
			  });
		}
		else{
			var param={};
			param.scenarioId=this.props.scenarioId;
			param.name=this.state.name;
			param.label=this.state.label;
			param.comment=this.state.comment;
			param.listType=this.state.listType;
			param.status=this.state.status;

		    FetchUtil('/datalist/','PUT',JSON.stringify(param),
		    	(data) => {
		    		if(data.success){
			    			message.success(t('datalist:add.msg.addSuccess'));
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
        	listType:{
        		help:'',
        		status:'success'
        	}
        };
        let isValidated=true;
		
		if(!this.state.label){
			validate.label.help=t('datalist:add.validate.nameRequired');
			validate.label.status='warning';
			isValidated=false;
		}else {
			let reg = /^[\u4e00-\u9fa5 \w]{2,20}$/;
			let label = this.state.label;
			if(!reg.test(label)){
				validate.label.help=t('datalist:add.validate.nameInvalid');
				validate.label.status='error';
				isValidated=false;

			}
		}
        if(!this.state.listType){
        	validate.listType.help=t('datalist:add.validate.typeRequired');
        	validate.listType.status='warning';
        	isValidated=false;
        }

		return (
			<span>
				<Button onClick={this.showModal} type="primary">{t('datalist:add.button.add')}</Button>
				<Modal title={t('datalist:add.modal.title')} open={this.state.open} onOk={this.handleSubmit.bind(this,isValidated)} onCancel={this.handleCancel}>
                    <Form>
                        <FormItem {...formItemLayout} label={t('datalist:add.form.name')} help={validate.label.help} validateStatus={validate.label.status}>
							<Row>
								<Col span={20}>
									<Input type="text" name="label" value={this.state.label} onChange={this.handleChange}/>
                            	</Col>
                            	<Col span={2} offset={1}>
		                            <Tooltip placement="right" title={t('datalist:add.form.nameTip')}>
		                            	<QuestionCircleOutlined style={{fontSize:16}}/>
		                            </Tooltip>
                            	</Col>
                            </Row>
                        </FormItem>

                        <FormItem {...formItemLayout} label={t('datalist:add.form.remark')}>
                            <Input type="text" name="comment" value={this.state.comment} onChange={this.handleChange}/>
                        </FormItem>
                        <FormItem {...formItemLayout} label={t('datalist:add.form.type')} help={validate.listType.help} validateStatus={validate.listType.status}>
                            <Select value={this.state.listType} style={{ width: 120 }} onChange={this.handleSelect.bind(this,'listType')} options={[{label:t('datalist:add.option.pleaseSelect'), value:''}, {label:t('datalist:add.option.blacklist'), value:'BLACK'}, {label:t('datalist:add.option.whitelist'), value:'WHITE'}]}/>
                        </FormItem>
                    </Form>
                </Modal>
            </span>    
		);
	}

}

export default withTranslation()(AddDataList);
