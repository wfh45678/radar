import React from 'react';
import {Button, Checkbox, Select, Radio, Switch, Form, Row, Col, Modal, Input, InputNumber, Cascader, Tooltip, Upload, message} from 'antd';
import {withTranslation} from 'react-i18next';
import {UploadOutlined} from '@ant-design/icons';

const FormItem = Form.Item;
const RadioGroup = Radio.Group;

import {FetchUtil} from '../../utils/fetchUtil';
import {trim} from '../../utils/validateUtil';

class AddDataListRecord extends React.Component{

	constructor(props){
		super(props);

		this.state={
			open:false,
			importVisible: false,
			dataRecord:'',
			fieldNum:this.props.metaList.length
		}

	}

	componentDidMount() {
		console.log(this.props);
	}

    handleChange=(index,e)=>{
    	var value=e.target.value;
    	var valueArr=this.state.dataRecord.split(',');
    	if(valueArr.length<this.state.fieldNum){
    		var newArr=new Array(this.state.fieldNum);
    		for(var i=0;i<this.state.fieldNum;i++){
    			newArr[i]=valueArr[i]!=undefined?valueArr[i]:'';
    		}

    		valueArr=newArr;
    	}

    	valueArr[index]=trim(value);
    	this.setState({
    		dataRecord:valueArr.join(',')
    	});
    }

    handleSelect=(name,value)=>{
    	var state = this.state;
        state[name] = trim(value);
        this.setState(state);
    }

	showModal=()=>{
		this.setState({
			dataRecord: '',
			open: true
		})
	}

	showModal2=()=>{
		this.setState({
			
			importVisible:true
		})
	}

	handleSubmit=()=>{
		var param={};
		param.dataListId=this.props.dataListId;
		param.dataRecord=this.state.dataRecord;

	    FetchUtil('/datalistrecord/','PUT', JSON.stringify(param),
	    	(data) => {
	            this.setState({
	            	open:false
	            });
	            this.props.reload();
	        });
	}

	handleCancel=()=>{
		this.setState({
			open:false
		})
	}

	handleCancel2=()=>{
		this.setState({
			importVisible:false
		})
	}
	render(){
		const { t } = this.props;
		const formItemLayout = {
            labelCol: { span: 6 },
            wrapperCol: { span: 16 },
        };
        const uploadProps = {
			  name: 'file',
			  data: {"dataListId": this.props.dataListId},
			  action: '/services/v1/datalistrecord/batchImportDataRecord',
			  headers: {
			    "x-auth-token": localStorage.getItem('x-auth-token'),
			  },
			  onChange(info) {
			    if (info.file.status !== 'uploading') {
			      console.log(info.file, info.fileList);
			    }
			    if (info.file.status === 'done') {
			      message.success(`${info.file.name} file uploaded successfully`);
			    } else if (info.file.status === 'error') {
			      message.error(`${info.file.name} file upload failed.`);
			    }
			  },
		};
        let valueArr=this.state.dataRecord.split(',');
		return (
			<span>
				<Button onClick={this.showModal} type="primary">{t('datalist:recordAdd.button.add')}</Button> &nbsp;&nbsp;
				<Button onClick={this.showModal2} type="primary">{t('datalist:recordAdd.button.import')}</Button>
				<span>&nbsp;&nbsp;</span> <a href="/res/dataRecord_temp.xlsx">{t('datalist:recordAdd.button.downloadTemplate')}</a>
				<Modal title={t('datalist:recordAdd.modal.addTitle')} open={this.state.open} onOk={this.handleSubmit} onCancel={this.handleCancel}>
                    <Form>
                    	{this.props.metaList.map(function(info,i){
                    		return (
                    			<FormItem {...formItemLayout} key={'meta'+info.id} label={info.label}>
		                            <Input type="text" value={valueArr[i]} onChange={this.handleChange.bind(this,i)}/>
		                        </FormItem>
                    		);
                    	}.bind(this))}                                                                
                    </Form>
                </Modal>
                <Modal title={t('datalist:recordAdd.modal.importTitle')} open={this.state.importVisible} onCancel={this.handleCancel2} onOk={this.handleCancel2}>
					<Upload {...uploadProps}>
					    <Button>
					      <UploadOutlined /> Click to Upload
					    </Button>
				  	</Upload>
                </Modal>
            </span>    
		);
	}

}

export default withTranslation()(AddDataListRecord);
