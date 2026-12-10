import React from 'react';
import {Button,Select,Form,Row,Col,Modal,Input,Tooltip,message } from 'antd';
import {QuestionCircleOutlined} from '@ant-design/icons';
import {withTranslation} from 'react-i18next';

const FormItem = Form.Item;

import {FetchUtil} from '../../utils/fetchUtil';
import {trim} from '../../utils/validateUtil';

class AddScenario extends React.Component{

	constructor(props){
		super(props);

		this.state={
			open:false,

			label:'',

			templateList:[],
			templateId:''
		}
	}

    handleChange=(e)=>{
        const { t } = this.props;
		var tData = this.props.tData.some((item)=>{
			if(item.label===e.target.value){
				return true;
			};
		});
		if(tData){
			Modal.error({
				title: t('scenario:add.msg.duplicateTitle'),
				content: t('scenario:add.msg.duplicate'),
			});
		}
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
			label:'',
		});
		FetchUtil('/scenario/list/template','GET','',
	    	(data) => {
	            this.setState({
	            	templateList:data.data.scenarioList
	            })
	        });
	}

	handleSubmit=(validated)=>{
		const { t } = this.props;
		if(!validated){
			Modal.error({
			    title: t('scenario:add.msg.submitFailedTitle'),
			    content: t('scenario:add.msg.submitFailedContent'),
			  });
		}
		else if(this.state.templateId !="-999"){
			var param={};
			param.id=this.state.templateId;
	        param.scenarioName='';
	        param.label=this.state.label;
	        param.entityName='';
	        param.entryName='';
	        param.referenceDate='';

			FetchUtil('/scenario/copy','POST',JSON.stringify(param),
		    	(data) => {
		    		if(data.success){
		    			message.success(t('scenario:add.msg.success'));
		    		}else{
		    			message.error(data.msg);
		    		}
	            this.setState({
	            	open:false
	            });
	            this.props.reload();
	        });
	}
	else{
			var param={};
	        param.scenarioName='';
	        param.label=this.state.label;
	        param.entityName='';
	        param.entryName='';
	        param.referenceDate='';
	        
			FetchUtil('/scenario/','PUT',JSON.stringify(param),
		    	(data) => {
		    		if(data.success){
		    			message.success(t('scenario:add.msg.success'));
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
			}
        };
        let isValidated=true;

		if(!this.state.label){
			validate.label.help=t('scenario:add.validate.label.required');
			validate.label.status='warning';
			isValidated=false;
		}else {
			let reg = /^[\u4e00-\u9fa5 \w]{2,20}$/;
			let label = this.state.label;
			if(!reg.test(label)){
				validate.label.help=t('scenario:add.validate.label.pattern');
				validate.label.status='error';
				isValidated=false;
			}
		}

		return (
			<span>
				<Button onClick={this.showModal} type="primary">{t('scenario:add.action.open')}</Button>
				<Modal title={t('scenario:add.title')} open={this.state.open} onOk={this.handleSubmit.bind(this,isValidated)} onCancel={this.handleCancel}>
                    <Form>
						<FormItem required={true} {...formItemLayout} label={t('scenario:add.form.scenarioName')} help={validate.label.help} validateStatus={validate.label.status}>
							<Row>
								<Col span={20}>
                            		<Input size="large" type="text" name="label" value={this.state.label} onChange={this.handleChange}/>
                            	</Col>
                            	<Col span={2} offset={1}>
		                            <Tooltip placement="right" title={t('scenario:add.tip.scenarioName')}>
		                            	<QuestionCircleOutlined style={{fontSize:16}} />
		                            </Tooltip>
                            	</Col>
                            </Row>
                        </FormItem>

                        <FormItem required={true} {...formItemLayout} label={t('scenario:add.form.template')}>
                        	<Row>
								<Col span={20}>
                            		<Select value={this.state.templateId} onChange={this.handleSelect.bind(this,'templateId')}
                            			options={[
                            				...this.state.templateList.map((info)=>({label:t('scenario:add.option.systemTemplate', {label: info.label}), value:info.id+''})),
                            				{label:t('scenario:add.option.newScenario'), value:'-999'}
                            			]}
                            		/>
                            	</Col>
                            	<Col span={2} offset={1}>
		                            <Tooltip placement="right" title={t('scenario:add.tip.template')}>
		                            	<QuestionCircleOutlined style={{fontSize:16}} />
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

export default withTranslation()(AddScenario);
