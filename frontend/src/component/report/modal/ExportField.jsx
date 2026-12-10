import React from 'react';
import {Button,Modal,Tree,Tooltip} from 'antd';
import {withTranslation,Trans} from 'react-i18next';

const TreeNode = Tree.TreeNode;

import {fetchVersion} from '../../utils/fetchUtil';

class ExportField extends React.Component{

	constructor(props){
		super(props);

		this.state={
			loading:false,
			open:false,

			selectedKeys:[]
		};

		console.log(this.props.eventFieldList);
	}
	

	showModal=()=>{
		this.setState({
			open:true
		});
	}

	handleOk=()=>{
		const { t } = this.props;
		if(this.state.selectedKeys.length==0){
			Modal.error({
				title: t('report:exportField.noFieldSelected')
			});
			return;
		}

		let param={
			fields:[],
			preItems:[],
			strategies:[],
			rules:[],
			term:this.props.getTerm&&this.props.getTerm()
		};
		this.state.selectedKeys.forEach((info)=>{
			if(info&&info.indexOf('.')!=-1){
				let arr=info.split('.');
				param[arr[0]].push(arr[1]);
			}
		});
		// 单接口直出文件流(blob):替代原 export 存 session + download 读 session 的三段式(多实例不共享 session 会丢条件)
		this.setState({loading:true});
		fetch(fetchVersion+'/event/export',{credentials: 'include',method: 'POST',
			headers:{'Content-Type':'application/json','x-auth-token':localStorage.getItem('x-auth-token')},
			body:JSON.stringify(param)})
			.then((res)=>{
				if(res.ok){ return res.blob(); }
				throw new Error('export failed');
			})
			.then((blob)=>{
				this.setState({loading:false});
				const url=URL.createObjectURL(blob);
				const a=document.createElement('a');
				a.href=url;
				a.download='event-export.xlsx';
				a.click();
				URL.revokeObjectURL(url);
			})
			.catch(()=>{
				this.setState({loading:false});
				Modal.error({title:t('report:exportField.failedTitle'),content:t('report:exportField.failedContent')});
			});
	}

	handleCancel=()=>{
		this.setState({
			selectedKeys:[],
			open:false
		})
	}

	onSelect=(selectedKeys)=>{
		this.setState({ selectedKeys });
	}

	render(){
		const { t } = this.props;
		return (
			<span>
			{/*	{this.props.disabled?
				<Tooltip title="导出前请先执行查询！">
				<Button disabled type="primary" loading={this.state.loading} onClick={this.showModal}>导出</Button>
				</Tooltip>
				:<Button type="primary" loading={this.state.loading} onClick={this.showModal}>导出</Button>
				}*/}
                <Modal title={t('report:exportField.title')} open={this.state.open} maskClosable={false} closable={false} onOk={this.handleOk} okText={t('report:exportField.ok')} confirmLoading={this.state.loading} onCancel={this.handleCancel}>
					{this.props.eventFieldList.length==0?t('report:exportField.noFields'):
					<Tree checkable onCheck={this.onSelect} selectedKeys={this.state.selectedKeys}>
						{this.props.eventFieldList.map((info,i)=>{
							return (
								<TreeNode key={info.value} title={info.label}>
									{info.children.map((child,i)=>{
										return <TreeNode key={info.value+'.'+child.value} title={child.label}/>
									})}
								</TreeNode>
							);
						})}
					</Tree>
					}
                </Modal>
			</span>
		)
	}

}

// withTranslation 包最内层（全站范式，T2 照抄）；本组件无业务 HOC
export default withTranslation()(ExportField);