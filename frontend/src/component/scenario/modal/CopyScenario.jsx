import React from 'react';
import {Button,Form,Row,Col,Modal,Input,Tooltip,message } from 'antd';
import {QuestionCircleOutlined} from '@ant-design/icons';
import {withTranslation} from 'react-i18next';

const FormItem = Form.Item;

import {FetchUtil} from '../../utils/fetchUtil';
import {trim} from '../../utils/validateUtil';

class CopyScenario extends React.Component{

	constructor(props){
		super(props);

		this.state={
			open:false,

			scenarioName:'',
			label:'',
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
				title: t('scenario:copy.msg.duplicateTitle'),
				content: t('scenario:copy.msg.duplicate'),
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

			scenarioName:'',
			label:'',
		});
	}

	handleSubmit=(validated)=>{
		const { t } = this.props;
		if(!validated){
			Modal.error({
			    title: t('scenario:copy.msg.submitFailedTitle'),
			    content: t('scenario:copy.msg.submitFailedContent'),
			  });
		}
		else{
			var param={};
			param.id=this.props.row.id;
	        param.scenarioName='';
	        param.label=this.state.label;

			FetchUtil('/scenario/copy','POST',JSON.stringify(param),
		    	(data) => {
		    		if(data.success){
		    			message.success(t('scenario:copy.msg.success'));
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
			validate.label.help=t('scenario:copy.validate.label.required');
			validate.label.status='warning';
			isValidated=false;
		}else {
			let reg = /^[\u4e00-\u9fa5 \w]{2,20}$/;
			let label = this.state.label;
			if(!reg.test(label)){
				validate.label.help=t('scenario:copy.validate.label.pattern');
				validate.label.status='error';
				isValidated=false;
			}
		}

		return (
			<span>
				<Tooltip title={t('scenario:copy.action.tip')}><button type="button" className="text-action" onClick={this.showModal}>{t('scenario:copy.action.open')}</button></Tooltip>
				<Modal title={t('scenario:copy.title')} open={this.state.open} onOk={this.handleSubmit.bind(this,isValidated)} onCancel={this.handleCancel}>
                    <Form>
                    	<FormItem {...formItemLayout} label={t('scenario:copy.form.origin')}>
                        	<label>{this.props.row.label}</label>
                        </FormItem>
						<FormItem required={true} {...formItemLayout} label={t('scenario:copy.form.newName')} help={validate.label.help} validateStatus={validate.label.status}>
							<Row>
								<Col span={20}>
                            		<Input size="large" type="text" name="label" value={this.state.label} onChange={this.handleChange}/>
                            	</Col>
                            	<Col span={2} offset={1}>
		                            <Tooltip placement="right" title={t('scenario:copy.tip.newName')}>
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

export default withTranslation()(CopyScenario);
