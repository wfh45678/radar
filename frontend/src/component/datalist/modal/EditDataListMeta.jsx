import React from 'react';
import {Button, Checkbox, Select, Radio, Switch, Form, Row, Col, Modal, Input, InputNumber, Cascader, Tooltip} from 'antd';
import {withTranslation} from 'react-i18next';
import {PlusOutlined, QuestionCircleOutlined} from '@ant-design/icons';

const FormItem = Form.Item;
const RadioGroup = Radio.Group;
const OptGroup = Select.OptGroup;
const InputGroup = Input.Group;

import {FetchUtil} from '../../utils/fetchUtil';
import {trim} from '../../utils/validateUtil';

class EditDataListMeta extends React.Component{

	constructor(props){
		super(props);

		this.state={
			open:false,

			metaList:[],
			initialList:[]
		}
	}

	// 获取数据
    fetchData=()=>{
	    FetchUtil('/datalistmeta/list/'+this.props.row.id,'GET','',
	    	(data) => {
				let initialData = data.data.list.map((item)=>{
					return item.label
				});
				this.setState({
					metaList:data.data.list,
					initialList:initialData
				})
	        });
    }

    handleChange=(index,e)=>{
		var name = e.target.name;
		var value = e.target.value;

        var metaList=this.state.metaList;
        metaList[index][name]=trim(value);
        this.setState({
        	metaList:metaList
        });
    }

    addField=()=>{
    	let metaList=this.state.metaList;
    	metaList.push({
    		dataListId:this.props.row.id,
    		fieldName:'',
    		label:'',
    		seqNum:1
    	});
    	this.setState({
    		metaList:metaList
    	})
    }

    deleteField=(index)=>{
    	let metaList=this.state.metaList;
    	metaList.splice(index,1);
    	this.setState({
    		metaList:metaList
    	})
    }

	showModal=()=>{
		this.fetchData();
		this.setState({
			open:true
		})
	}

	handleSubmit=()=>{
		const { t } = this.props;
		let labelIsNull = this.state.metaList.some((item)=>{
			if(!item.label){
				return true;
			}
		});
		let labelIsChange = this.state.metaList.some((item,index,array)=>{
			if( (array.length > this.state.initialList.length) || (item.label !== this.state.initialList[index]) ){
				return true;
			}
		});

		let reg = /^[\u4e00-\u9fa5 \w]{2,10}$/;
		let labelReg = this.state.metaList.every((item,index,array)=>{
			if(reg.test(item.label)){
				return true;
			}
		});

		if(this.state.metaList.length==0){
			Modal.error({
		    	title: t('datalist:editMeta.msg.submitFailed'),
		    	content: t('datalist:editMeta.msg.fieldRequired')
		  	});
		  	return false;
		}else if(labelIsNull){
			Modal.error({
				title: t('datalist:editMeta.msg.submitFailed'),
				content: t('datalist:editMeta.msg.fieldEmpty')
			});
			return false;
		}else if(!labelReg){
			Modal.error({
				title: t('datalist:editMeta.msg.submitFailed'),
				content: t('datalist:editMeta.msg.fieldInvalid')
			});
			return false;
		}else if(labelIsChange){
			FetchUtil('/datalistmeta/','PUT',JSON.stringify(this.state.metaList),
				(data) => {
					this.setState({
						open:false
					});
				});
		}else {
			this.setState({
				open:false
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
		return (
			<span>
				<Tooltip title={t('datalist:editMeta.trigger.tip')} onClick={this.showModal}><a>{t('datalist:editMeta.trigger.text')}</a></Tooltip>
				<Modal title={t('datalist:editMeta.modal.title')} open={this.state.open} onOk={this.handleSubmit} onCancel={this.handleCancel}>
					<Row>
						{this.state.initialList.length ?'':<Col span={6} offset={10}>
							<span className="addRule" style={{display:"block",marginBottom:10}} onClick={this.addField}><PlusOutlined />&nbsp;{t('datalist:editMeta.modal.addField')}</span>
						</Col>
						}
						{this.state.initialList.length ?<Col span={25} offset={2} style={{fontSize:14,marginBottom:10,color:'var(--danger)'}}><span >{t('datalist:editMeta.modal.limitTip')}</span></Col>:<Col span={1} offset={1}>
							<Tooltip placement="right" title={t('datalist:editMeta.modal.limitTip')}>
								<QuestionCircleOutlined style={{fontSize:16,marginBottom:10}}/>
							</Tooltip>
						</Col>}
			      	</Row>
                    <Form>
	                    {this.state.metaList.map(function(info,i){
	                    	return (
	                    		<FormItem key={i+'meta'} label={t('datalist:editMeta.form.fieldLabel')} labelCol={{span:10}}>
									<Col span={4} offset={1}>
										<Input name="label" value={info.label} placeholder={t('datalist:editMeta.form.fieldPlaceholder')} onChange={this.handleChange.bind(this,i)}/>
									</Col>
									<Col span={2} offset={1}>
										<Tooltip placement="right" title={t('datalist:editMeta.form.fieldTip')}>
											<QuestionCircleOutlined style={{fontSize:16}}/>
										</Tooltip>
									</Col>
									<Col span={1} offset={1}>
										<i onClick={this.deleteField.bind(this,i)} className="fa fa-trash" style={{fontSize:16}}/>
									</Col>
		                        </FormItem>
	                    	);
	                    }.bind(this))}	                                                                                      
                    </Form>
                </Modal>
            </span>    
		);
	}

}

export default withTranslation()(EditDataListMeta);
