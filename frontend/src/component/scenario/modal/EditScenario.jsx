import React from 'react';
import {Button,Form,Row,Col,Modal,Input,Tooltip,message,Radio } from 'antd';
import {QuestionCircleOutlined} from '@ant-design/icons';
import {withTranslation} from 'react-i18next';

const FormItem = Form.Item;

import {FetchUtil} from '../../utils/fetchUtil';
import {trim} from '../../utils/validateUtil';

class EditScenario extends React.Component{

	constructor(props){
		super(props);

		this.state={
			open:false,

			scenarioName:'',
			label:'',
			entityName:'',
			entryName:'',
			guid:'',
			referenceDate:'',
			degradePolicy:'FAIL_CLOSED',
			status:'',
		}
	}

	// 获取表格数据
    fetchData=()=>{
	    FetchUtil('/scenario/'+this.props.row.id,'GET',null,
	    	(data) => {
	            const model=data.data.model;
	        	this.setState({
	        		scenarioName:model.scenarioName,
	        		label:model.label,
					entityName:model.entityName,
					entryName:model.entryName,
					guid:model.guid,
					referenceDate:model.referenceDate,
				degradePolicy:model.degradePolicy||'FAIL_CLOSED',
					status:model.status+''
	        	});
	        }
	    )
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
				title: t('scenario:edit.msg.duplicateTitle'),
				content: t('scenario:edit.msg.duplicate'),
			});
		}

        var name = e.target.name;
        var value = e.target.value;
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

	handleSubmit=(validated)=>{
		const { t } = this.props;
		if(!validated){
			Modal.error({
			    title: t('scenario:edit.msg.submitFailedTitle'),
			    content: t('scenario:edit.msg.submitFailedContent'),
			  });
		}
		else{
			var param={};
			param.id=this.props.row.id;
	        param.scenarioName=this.state.scenarioName;
	        param.label=this.state.label;
	        param.entityName=this.state.entityName;
	        param.entryName=this.state.entryName;
	        param.guid=this.state.guid;
	        param.referenceDate=this.state.referenceDate;
	        param.degradePolicy=this.state.degradePolicy;
	        param.status=this.state.status;

		    FetchUtil('/scenario/','PUT',JSON.stringify(param),
		    	(data) => {
		    		if(data.success){
		    			message.success(t('scenario:edit.msg.success'));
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
			validate.label.help=t('scenario:edit.validate.label.required');
			validate.label.status='warning';
			isValidated=false;
		}else {
			let reg = /^[\u4e00-\u9fa5 \w]{2,20}$/;
			let label = this.state.label;
			if(!reg.test(label)){
				validate.label.help=t('scenario:edit.validate.label.pattern');
				validate.label.status='error';
				isValidated=false;

			}
		}

		return (
			<span>
				<Tooltip title={t('scenario:edit.action.open')}><button type="button" className="text-action" onClick={this.showModal}>{t('scenario:edit.action.open')}</button></Tooltip>
				<Modal title={t('scenario:edit.title')} open={this.state.open} onOk={this.handleSubmit.bind(this,isValidated)} onCancel={this.handleCancel}>
                    <Form>
						<FormItem required={true} {...formItemLayout} label={t('scenario:edit.form.scenarioName')} help={validate.label.help} validateStatus={validate.label.status}>
							<Row>
								<Col span={20}>
                            		<Input size="large" type="text" name="label" value={this.state.label} onChange={this.handleChange}/>
                            	</Col>
                            	<Col span={2} offset={1}>
		                            <Tooltip placement="right" title={t('scenario:edit.tip.scenarioName')}>
		                            	<QuestionCircleOutlined style={{fontSize:16}} />
		                            </Tooltip>
                            	</Col>
                            </Row>
                        </FormItem>
						<FormItem {...formItemLayout} label={t('scenario:edit.form.degradePolicy')}
							help={this.state.degradePolicy==='FAIL_OPEN'?t('scenario:edit.tip.degradeOpenHelp'):''}>
							<Radio.Group value={this.state.degradePolicy}
								onChange={(e)=>this.setState({degradePolicy:e.target.value})}>
								<Radio value="FAIL_CLOSED">{t('scenario:edit.option.failClosed')}</Radio>
								<Radio value="FAIL_OPEN">{t('scenario:edit.option.failOpen')}</Radio>
							</Radio.Group>
						</FormItem>
                    </Form>
                </Modal>
            </span>
		);
	}

}

export default withTranslation()(EditScenario);
