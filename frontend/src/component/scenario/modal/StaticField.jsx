import React from 'react';
import {Button,Select,Form,Row,Col,Modal,Input,Tooltip,message } from 'antd';
import {QuestionCircleOutlined} from '@ant-design/icons';
import {withTranslation} from 'react-i18next';

const FormItem = Form.Item;

import {FetchUtil} from '../../utils/fetchUtil';
import {trim} from '../../utils/validateUtil';

class StaticField extends React.Component{
	constructor(props){
		super(props);

		this.state={
			entityName:'',
			entityType:'',
			entityLabel:'',

			entryName:'',
			entryType:'',
			entryLabel:'',

			referenceDate:'',
			referenceDateType:'LONG',
			referenceDateLabel:'',

			open:false,
			fieldTypes:[]
		}


	}

	showModal=()=>{
		FetchUtil('/common/fieldtypes','GET','',
	    	(data) => {
	            this.setState({
	            	fieldTypes:data.data.fields
	            })
	        });

		this.setState({
			open:true,

			entityName:'',
			entityType:'',
			entityLabel:'',
			entryName:'',
			entryType:'',
			entryLabel:'',
			referenceDate:'',
			referenceDateType:'LONG',
			referenceDateLabel:'',
		})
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

    handleSubmit=(validated)=>{
		const { t } = this.props;
		if(!validated){
			Modal.error({
			    title: t('scenario:staticField.msg.submitFailedTitle'),
			    content: t('scenario:staticField.msg.submitFailedContent'),
			  });
		}
		else{
            let model=this.props.row;
            model.entityName=this.state.entityName;
            model.entryName=this.state.entryName;
            model.referenceDate=this.state.referenceDate;
	        
			FetchUtil('/scenario/','PUT',JSON.stringify(model),
	    	(data) => {
                this.setState({
                    open:false
                });
                this.props.reload();
            });

            var entity={};
            entity.scenarioId=this.props.row.id;
            entity.fieldName=this.state.entityName;
            entity.label=this.state.entityLabel;
            entity.fieldType=this.state.entityType;
            entity.indexed=true;
            FetchUtil('/field/','PUT',JSON.stringify(entity),() => {});

            var entry={};
            entry.scenarioId=this.props.row.id;
            entry.fieldName=this.state.entryName;
            entry.label=this.state.entryLabel;
            entry.fieldType=this.state.entryType;
            entry.indexed=true;
            FetchUtil('/field/','PUT',JSON.stringify(entry),() => {});

            var referenceDate={};
            referenceDate.scenarioId=this.props.row.id;
            referenceDate.fieldName=this.state.referenceDate;
            referenceDate.label=this.state.referenceDateLabel;
            referenceDate.fieldType=this.state.referenceDateType;
            referenceDate.indexed=true;
            FetchUtil('/field/','PUT',JSON.stringify(referenceDate),() => {});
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
            labelCol: { span: 5 },
            wrapperCol: { span: 19 },
        };

        let validate={
        	entityName:{
        		help:'',
        		status:'success'
        	},
        	entityLabel:{
        		help:'',
        		status:'success'
        	},
        	entityType:{
        		help:'',
        		status:'success'
        	},
        	entryName:{
        		help:'',
        		status:'success'
        	},
        	entryLabel:{
        		help:'',
        		status:'success'
        	},
        	entryType:{
        		help:'',
        		status:'success'
        	},
        	referenceDate:{
        		help:'',
        		status:'success'
        	},
        	referenceDateLabel:{
        		help:'',
        		status:'success'
        	}
        };
        let isValidated=true;

		if(!this.state.entityName){
			validate.entityName.help=t('scenario:staticField.validate.entityName.required');
			validate.entityName.status='warning';
			isValidated=false;
		}else {
			let reg = /^[a-zA-z]\w{1,29}$/;
			let entityName = this.state.entityName;
			if(!reg.test(entityName)){
				validate.entityName.help=t('scenario:staticField.validate.entityName.pattern');
				validate.entityName.status='error';
				isValidated=false;
			}
		}
		if(!this.state.entityLabel){
			validate.entityLabel.help=t('scenario:staticField.validate.entityLabel.required');
			validate.entityLabel.status='warning';
			isValidated=false;
		}else {
			let reg = /^[\u4e00-\u9fa5 \w]{2,20}$/;
			let entityLabel = this.state.entityLabel;
			if(!reg.test(entityLabel)){
				validate.entityLabel.help=t('scenario:staticField.validate.entityLabel.pattern');
				validate.entityLabel.status='error';
				isValidated=false;

			}
		}
        if(!this.state.entityType){
            validate.entityType.help=t('scenario:staticField.validate.entityType.required');
            validate.entityType.status='warning';
            isValidated=false;
        }
		if(!this.state.entryName){
			validate.entryName.help=t('scenario:staticField.validate.entryName.required');
			validate.entryName.status='warning';
			isValidated=false;
		}else {
			let reg = /^[a-zA-z]\w{1,29}$/;
			let entryName = this.state.entryName;
			if(!reg.test(entryName)){
				validate.entryName.help=t('scenario:staticField.validate.entryName.pattern');
				validate.entryName.status='error';
				isValidated=false;
			}
		}
        if(this.state.entityName&&(this.state.entityName==this.state.entryName)){
            validate.entryName.help=t('scenario:staticField.validate.entryName.duplicateEntity');
            validate.entryName.status='error';
            isValidated=false;
        }
		if(!this.state.entryLabel){
			validate.entryLabel.help=t('scenario:staticField.validate.entryLabel.required');
			validate.entryLabel.status='warning';
			isValidated=false;
		}else {
			let reg = /^[\u4e00-\u9fa5 \w]{2,20}$/;
			let entryLabel = this.state.entryLabel;
			if(!reg.test(entryLabel)){
				validate.entryLabel.help=t('scenario:staticField.validate.entryLabel.pattern');
				validate.entryLabel.status='error';
				isValidated=false;

			}
		}
        if(!this.state.entryType){
            validate.entryType.help=t('scenario:staticField.validate.entryType.required');
            validate.entryType.status='warning';
            isValidated=false;
        }
        if(this.state.entityName&&(this.state.entityName==this.state.referenceDate)){
            validate.referenceDate.help=t('scenario:staticField.validate.referenceDate.duplicateEntity');
            validate.referenceDate.status='error';
            isValidated=false;
        }
        if(this.state.entryName&&(this.state.entryName==this.state.referenceDate)){
            validate.referenceDate.help=t('scenario:staticField.validate.referenceDate.duplicateEntry');
            validate.referenceDate.status='error';
            isValidated=false;
        }
		if(!this.state.referenceDate){
			validate.referenceDate.help=t('scenario:staticField.validate.referenceDate.required');
			validate.referenceDate.status='warning';
			isValidated=false;
		}else {
			let reg = /^[a-zA-z]\w{1,29}$/;
			let referenceDate = this.state.referenceDate;
			if(!reg.test(referenceDate)){
				validate.referenceDate.help=t('scenario:staticField.validate.referenceDate.pattern');
				validate.referenceDate.status='error';
				isValidated=false;
			}
		}
		if(!this.state.referenceDateLabel){
			validate.referenceDateLabel.help=t('scenario:staticField.validate.referenceDateLabel.required');
			validate.referenceDateLabel.status='warning';
			isValidated=false;
		}else {
			let reg = /^[\u4e00-\u9fa5 \w]{2,20}$/;
			let referenceDateLabel = this.state.referenceDateLabel;
			if(!reg.test(referenceDateLabel)){
				validate.referenceDateLabel.help=t('scenario:staticField.validate.referenceDateLabel.pattern');
				validate.referenceDateLabel.status='error';
				isValidated=false;

			}
		}

		return (
			<span>
				<Tooltip title={t('scenario:staticField.action.create')}><button type="button" className="text-action" onClick={this.showModal}>{t('scenario:staticField.action.create')}</button></Tooltip>
				<Modal title={t('scenario:staticField.title')} open={this.state.open} onOk={this.handleSubmit.bind(this,isValidated)} onCancel={this.handleCancel}>
                    <Form>
                        <FormItem required={true} {...formItemLayout} label={t('scenario:staticField.form.entityName')} help={validate.entityName.help} validateStatus={validate.entityName.status}>
                        	<Row>
                        		<Col span={20}>
                            		<Input size="large" style={{marginTop:2}} type="text" name="entityName" value={this.state.entityName} onChange={this.handleChange}/>
                            	</Col>                           
                            	<Col span={2} offset={1}>
		                            <Tooltip placement="right" title={t('scenario:staticField.tip.entityName')}>
		                            	<QuestionCircleOutlined style={{fontSize:16}} />
		                            </Tooltip>
                            	</Col>
                            </Row>
                        </FormItem>
                        <FormItem required={true} {...formItemLayout} label={t('scenario:staticField.form.entityLabel')} help={validate.entityLabel.help} validateStatus={validate.entityLabel.status}>
                        	<Row>
                        		<Col span={20}>
                            		<Input size="large" style={{marginTop:2}} type="text" name="entityLabel" value={this.state.entityLabel} onChange={this.handleChange}/>
                            	</Col>                           
                            	<Col span={2} offset={1}>
		                            <Tooltip placement="right" title={t('scenario:staticField.tip.entityLabel')}>
		                            	<QuestionCircleOutlined style={{fontSize:16}} />
		                            </Tooltip>
                            	</Col>
                            </Row>
                        </FormItem>
                        <FormItem required={true} {...formItemLayout} label={t('scenario:staticField.form.entityType')} help={validate.entityType.help} validateStatus={validate.entityType.status}>
                        	<Row>
                        		<Col span={20}>
	                            		<Select size="large" name="entityType" value={this.state.entityType} onChange={this.handleSelect.bind(this,'entityType')}
	                            			options={[{label:t('scenario:staticField.option.pleaseSelect'), value:''}, ...this.state.fieldTypes.map(x=>({label:x.desc, value:x.name}))]}
	                            		/>
                            	</Col>                           
                            	<Col span={2} offset={1}>
		                            <Tooltip placement="right" title={t('scenario:staticField.tip.entityType')}>
		                            	<QuestionCircleOutlined style={{fontSize:16}} />
		                            </Tooltip>
                            	</Col>
                            </Row>
                        </FormItem>
                        <FormItem required={true} {...formItemLayout} label={t('scenario:staticField.form.entryName')} help={validate.entryName.help} validateStatus={validate.entryName.status}>
                        	<Row>
                        		<Col span={20}>
                            		<Input size="large" style={{marginTop:2}} type="text" name="entryName" value={this.state.entryName} onChange={this.handleChange}/>
                            	</Col>                           
                            	<Col span={2} offset={1}>
		                            <Tooltip placement="right" title={t('scenario:staticField.tip.entryName')}>
		                            	<QuestionCircleOutlined style={{fontSize:16}} />
		                            </Tooltip>
                            	</Col>
                            </Row>
                        </FormItem>
                        <FormItem required={true} {...formItemLayout} label={t('scenario:staticField.form.entryLabel')} help={validate.entryLabel.help} validateStatus={validate.entryLabel.status}>
                        	<Row>
                        		<Col span={20}>
                            		<Input size="large" style={{marginTop:2}} type="text" name="entryLabel" value={this.state.entryLabel} onChange={this.handleChange}/>
                            	</Col>                           
                            	<Col span={2} offset={1}>
		                            <Tooltip placement="right" title={t('scenario:staticField.tip.entityLabel')}>
		                            	<QuestionCircleOutlined style={{fontSize:16}} />
		                            </Tooltip>
                            	</Col>
                            </Row>
                        </FormItem>
                        <FormItem required={true} {...formItemLayout} label={t('scenario:staticField.form.entryType')} help={validate.entryType.help} validateStatus={validate.entryType.status}>
                        	<Row>
                        		<Col span={20}>
	                            		<Select size="large" name="entryType" value={this.state.entryType} onChange={this.handleSelect.bind(this,'entryType')}
	                            			options={[{label:t('scenario:staticField.option.pleaseSelect'), value:''}, ...this.state.fieldTypes.map(x=>({label:x.desc, value:x.name}))]}
	                            		/>
                            	</Col>                           
                            	<Col span={2} offset={1}>
		                            <Tooltip placement="right" title={t('scenario:staticField.tip.entityType')}>
		                            	<QuestionCircleOutlined style={{fontSize:16}} />
		                            </Tooltip>
                            	</Col>
                            </Row>
                        </FormItem>
                        <FormItem required={true} {...formItemLayout} label={t('scenario:staticField.form.referenceDate')} help={validate.referenceDate.help} validateStatus={validate.referenceDate.status}>
                        	<Row>
                        		<Col span={20}>
                            		<Input size="large" style={{marginTop:2}} type="text" name="referenceDate" value={this.state.referenceDate} onChange={this.handleChange}/>
                            	</Col>                           
                            	<Col span={2} offset={1}>
		                            <Tooltip placement="right" title={t('scenario:staticField.tip.referenceDate')}>
		                            	<QuestionCircleOutlined style={{fontSize:16}} />
		                            </Tooltip>
                            	</Col>
                            </Row>
                        </FormItem>
                        <FormItem required={true} {...formItemLayout} label={t('scenario:staticField.form.referenceDateLabel')} help={validate.referenceDateLabel.help} validateStatus={validate.referenceDateLabel.status}>
                        	<Row>
                        		<Col span={20}>
                            		<Input size="large" style={{marginTop:2}} type="text" name="referenceDateLabel" value={this.state.referenceDateLabel} onChange={this.handleChange}/>
                            	</Col>                           
                            	<Col span={2} offset={1}>
		                            <Tooltip placement="right" title={t('scenario:staticField.tip.referenceDateLabel')}>
		                            	<QuestionCircleOutlined style={{fontSize:16}} />
		                            </Tooltip>
                            	</Col>
                            </Row>
                        </FormItem>
                        <FormItem required={true} {...formItemLayout} label={t('scenario:staticField.form.referenceDateType')}>
                        	<Row>
                        		<Col span={20}>
                            		<Select disabled size="large" value={this.state.referenceDateType} options={[{label:t('scenario:staticField.option.long'), value:'LONG'}]} />
                            	</Col>                           
                            	<Col span={2} offset={1}>
		                            <Tooltip placement="right" title={t('scenario:staticField.tip.referenceDateType')}>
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

export default withTranslation()(StaticField);