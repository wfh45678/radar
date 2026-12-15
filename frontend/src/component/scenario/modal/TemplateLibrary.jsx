import React from 'react';
import {Button, Input, Modal, Tag, Tooltip, message, Spin} from 'antd';
import {ApartmentOutlined} from '@ant-design/icons';
import {withTranslation} from 'react-i18next';

import {FetchUtil} from '../../utils/fetchUtil';
import ImportResultContent from './ImportResultContent';

/**
 * 官方模板库（v3.4）：浏览内置+在线模板卡片，一键创建为可编辑副本。
 * 顶部细字标注在线源状态；卡片含来源徽标与规则/特征/字段统计。
 */
class TemplateLibrary extends React.Component {

	constructor(props){
		super(props);

		this.state={
			open:false,
			loading:false,
			creating:null,

			templates:[],
			sourceStatus:'',
			createdLabel:'',
			createdId:null,
			createdWarnings:[]
		}
	}

	showModal=()=>{
		this.setState({
			open:true,
			loading:true,
			creating:null,
			createdId:null,
			createdWarnings:[]
		});
		FetchUtil('/scenario/templates','GET','',
			(data) => {
				this.setState({
					templates:data.data.templates||[],
					sourceStatus:data.data.sourceStatus||'DISABLED',
					loading:false
				});
			},
			() => this.setState({loading:false}));
	}

	handleCancel=()=>{
		this.setState({open:false});
	}

	sourceBadge=(status)=>{
		const { t } = this.props;
		if(status==='CONNECTED'){
			return <Tag color="green">{t('scenario:library.badge.connected')}</Tag>;
		}
		if(status==='UNAVAILABLE'){
			return <Tag color="orange">{t('scenario:library.badge.unavailable')}</Tag>;
		}
		return <Tag>{t('scenario:library.badge.disabled')}</Tag>;
	}

	sourceTagOf=(source)=>{
		const { t } = this.props;
		return source==='REMOTE' ? <Tag color="blue">{t('scenario:library.tag.remote')}</Tag> : <Tag color="default">{t('scenario:library.tag.builtin')}</Tag>;
	}

	handleCreate=(tpl, label)=>{
		const { t } = this.props;
		if(!label || !label.trim()){
			message.error(t('scenario:library.msg.noLabel'));
			return;
		}
		const key = tpl.key;
		this.setState({creating:key});
		var param=new URLSearchParams();
		param.append('label', label.trim());
		FetchUtil('/scenario/templates/'+encodeURIComponent(key)+'/import?'+param.toString(),'POST','',
			(data) => {
				this.setState({creating:null});
				const warnings=(data.data&&data.data.warnings)||[];
				this.setState({
					createdId:data.data.id,
					createdWarnings:warnings,
					createdLabel:label.trim()
				});
				this.props.reload();
			},
			() => this.setState({creating:null}));
	}

	render(){
		const { t } = this.props;
		return (
			<span>
				<Button onClick={this.showModal} icon={<ApartmentOutlined />}>{t('scenario:library.action.open')}</Button>
				<Modal title={t('scenario:library.title')} open={this.state.open} onCancel={this.handleCancel}
					footer={null} width={680}>
					<div style={{marginBottom:10, color:'var(--muted)', fontSize:12}}>
						{this.sourceBadge(this.state.sourceStatus)}
						<span style={{marginLeft:8}}>{t('scenario:library.intro')}</span>
					</div>
					{this.state.createdId ? (
							<Modal title={t('scenario:library.created.title', {label: this.state.createdLabel})} open={true}
								onOk={()=>this.setState({createdId:null})} onCancel={()=>this.setState({createdId:null})}
								okText={t('scenario:library.created.ok')}>
							<ImportResultContent id={this.state.createdId} warnings={this.state.createdWarnings}/>
						</Modal>
					) : null}
					<Spin spinning={this.state.loading}>
						{this.state.templates.map((tpl)=>{
							return (
								<div key={tpl.key} style={{border:'1px solid var(--line)', borderRadius:6, padding:'10px 12px', marginBottom:10}}>
									<div>
										<span style={{fontWeight:'bold', marginRight:8}}>{tpl.name}</span>
										{this.sourceTagOf(tpl.source)}
										{(tpl.tags||[]).map((t,i)=><Tag key={i} color="purple">{t}</Tag>)}
										<Tooltip title={t('scenario:library.tip.key', {key: tpl.key, version: (tpl.minRadarVersion || '3.2.0')})}>
											<span style={{color:'var(--muted)', fontSize:12}}>{tpl.key}</span>
										</Tooltip>
									</div>
									<div style={{color:'var(--muted)', margin:'6px 0', fontSize:12, lineHeight:'18px'}}>{tpl.description}</div>
									<div style={{display:'flex', gap:8, flexWrap:'wrap', alignItems:'center'}}>
										<span style={{color:'var(--muted)', fontSize:12, flex:1}}>
											{t('scenario:library.stats', {rules: tpl.stats?.rules || 0, features: tpl.stats?.features || 0, fields: tpl.stats?.fields || 0})}
										</span>
										<span style={{width:300, maxWidth:'100%', display:'inline-flex', alignItems:'center'}}>
											<span style={{color:'var(--muted)', marginRight:6, whiteSpace:'nowrap', flexShrink:0}}>{t('scenario:library.card.label')}</span>
											<Input id={'tpl-label-' + tpl.key} size="small" style={{flex:1, minWidth:0}} maxLength={32}
												placeholder={tpl.name}/>
											<Button size="small" type="primary" style={{marginLeft:6}}
												loading={this.state.creating===tpl.key}
												onClick={()=>{
													const input=document.getElementById('tpl-label-'+tpl.key);
													this.handleCreate(tpl, input?input.value:'');
												}}>{t('scenario:library.card.create')}</Button>
										</span>
									</div>
								</div>
							);
						})}
						{!this.state.loading && this.state.templates.length===0 ? (
							<div style={{color:'var(--muted)', textAlign:'center', padding:'30px 0'}}>{t('scenario:library.empty')}</div>
						) : null}
					</Spin>
				</Modal>
			</span>
		);
	}
}

export default withTranslation(undefined, { withRef: true })(TemplateLibrary);
