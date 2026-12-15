import React from 'react';
import {Button, Form, Modal, Input, Upload, message} from 'antd';
import {UploadOutlined} from '@ant-design/icons';
import {withTranslation} from 'react-i18next';

import ImportResultContent from './ImportResultContent';

const FormItem = Form.Item;

/**
 * 场景策略包导入（v3.2）：上传 json 策略包 → 校验报告 → 导入为新场景（INIT，构建后生效）。
 */
class ImportScenario extends React.Component {

	constructor(props){
		super(props);

		this.state={
			open:false,
			submitting:false,

			file:null,
			label:'',
			merchantCode:'',
			scenarioName:'',
		}
	}

	showModal=()=>{
		this.setState({
			open:true,
			file:null,
			label:'',
			merchantCode:'',
			scenarioName:'',
		});
	}

	handleCancel=()=>{
		if(!this.state.submitting){
			this.setState({open:false});
		}
	}

	// beforeUpload 返回 false 阻止 antd 默认上传，文件暂存 state 提交时打包
	handleFile=(file)=>{
		const { t } = this.props;
		if(!file.name.toLowerCase().endsWith('.json')){
			message.error(t('scenario:import.msg.invalidFile'));
			return false;
		}
		this.setState({file:file});
		return false;
	}

	handleChange=(e)=>{
		var name = e.target.name;
		var state = this.state;
		state[name] = e.target.value;
		this.setState(state);
	}

	handleSubmit=()=>{
		const { t } = this.props;
		const {file, label} = this.state;
		if(!file){
			message.error(t('scenario:import.msg.noFile'));
			return;
		}
		if(!label || !label.trim()){
			message.error(t('scenario:import.msg.noLabel'));
			return;
		}
		this.setState({submitting:true});
		var formData = new FormData();
		formData.append('file', file);
		formData.append('label', label.trim());
		formData.append('merchantCode', this.state.merchantCode.trim());
		formData.append('scenarioName', this.state.scenarioName.trim());
		// FetchUtil 只发 JSON，multipart 单独走 fetch（带同样的鉴权头）
		fetch('/services/v1/scenario/import', {
			method: 'POST',
			credentials: 'include',
			headers: {'x-auth-token': localStorage.getItem('x-auth-token')},
			body: formData
		}).then((res) => res.json()).then((data) => {
			this.setState({submitting:false});
			if(data.success){
				const warnings = (data.data && data.data.warnings) || [];
				this.setState({open:false});
				if(warnings.length > 0){
					Modal.warning({
						title: t('scenario:import.msg.successWithWarnings', {n: warnings.length}),
						content: <ImportResultContent id={data.data.id} warnings={warnings}/>,
						width: 560
					});
				}else{
					message.success(t('scenario:import.msg.success', {id: data.data.id}));
				}
				this.props.reload();
			}else{
				message.error(data.msg || t('scenario:import.msg.failed'));
			}
		}).catch((e) => {
			this.setState({submitting:false});
			message.error(t('scenario:import.msg.failedWithReason', {msg: e.message}));
		});
	}

	render(){
		const { t } = this.props;
		const fileRow = this.state.file ? this.state.file.name : t('scenario:import.form.noFile');
		return (
			<span>
				<Button icon={<UploadOutlined />} onClick={this.showModal}>{t('scenario:import.action.open')}</Button>
				<Modal title={t('scenario:import.title')} open={this.state.open} onOk={this.handleSubmit}
					onCancel={this.handleCancel} confirmLoading={this.state.submitting}
					okText={t('scenario:import.okText')}>
					<Form>
						<FormItem required {...{labelCol:{span:6},wrapperCol:{span:16}}} label={t('scenario:import.form.file')}>
							<Upload beforeUpload={this.handleFile} accept=".json" showUploadList={false}
								disabled={this.state.submitting}>
								<Button icon={<UploadOutlined/>}>{t('scenario:import.form.chooseFile')}</Button>
							</Upload>
							<span style={{marginLeft:8, color:'var(--muted)'}}>{fileRow}</span>
						</FormItem>
						<FormItem required {...{labelCol:{span:6},wrapperCol:{span:16}}} label={t('scenario:import.form.label')}>
							<Input name="label" value={this.state.label} onChange={this.handleChange} maxLength={32}
								placeholder={t('scenario:import.form.labelPlaceholder')}/>
						</FormItem>
						<FormItem {...{labelCol:{span:6},wrapperCol:{span:16}}} label={t('scenario:import.form.merchantCode')}>
							<Input name="merchantCode" value={this.state.merchantCode} onChange={this.handleChange}
								placeholder={t('scenario:import.form.merchantCodePlaceholder')}/>
						</FormItem>
						<FormItem {...{labelCol:{span:6},wrapperCol:{span:16}}} label={t('scenario:import.form.scenarioName')}>
							<Input name="scenarioName" value={this.state.scenarioName} onChange={this.handleChange}
								placeholder={t('scenario:import.form.scenarioNamePlaceholder')}/>
						</FormItem>
					</Form>
				</Modal>
			</span>
		);
	}
}

export default withTranslation()(ImportScenario);
