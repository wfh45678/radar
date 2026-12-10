import React from 'react';
import {Button,Modal,Tree,Tooltip} from 'antd';

const TreeNode = Tree.TreeNode;

import {fetchVersion} from '../../utils/fetchUtil';

export default class ExportField extends React.Component{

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
		if(this.state.selectedKeys.length==0){
			Modal.error({
				title: '请选择需要导出的字段'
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
				Modal.error({title:'导出失败',content:'请检查查询条件后重试'});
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
		return (
			<span>
			{/*	{this.props.disabled?
				<Tooltip title="导出前请先执行查询！">
				<Button disabled type="primary" loading={this.state.loading} onClick={this.showModal}>导出</Button>
				</Tooltip>
				:<Button type="primary" loading={this.state.loading} onClick={this.showModal}>导出</Button>
				}*/}
                <Modal title="选择需要导出的字段" open={this.state.open} maskClosable={false} closable={false} onOk={this.handleOk} okText={'导出报表'} confirmLoading={this.state.loading} onCancel={this.handleCancel}>
					{this.props.eventFieldList.length==0?'该场景无字段可选':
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