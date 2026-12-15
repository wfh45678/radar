import React,{Component} from 'react';
import {Row,Col,Card,InputNumber,Button,Table,Alert,Statistic,Tooltip,message} from 'antd';
import {ExperimentOutlined,QuestionCircleOutlined} from '@ant-design/icons';
import {withTranslation} from 'react-i18next';
import {FetchUtil} from '../utils/fetchUtil';
import {withOutletCtx} from '../utils/routerUtil';

const ratioRender=(v)=>{
    if(v==null||v===-1){ return '-'; }
    const pct=v;
    const color=pct>=50?'var(--danger)':(pct>=20?'var(--warning)':'var(--success)');
    return <span style={{fontWeight:'bold',color:color}}>{pct}%</span>;
};

/**
 * 效果评估（v7.4 标签回流 lite）：业务系统经 /services/v1/syncLabel 推送最终处置真值后，
 * 本页输出模型/策略/规则三层的精准率、误杀率与标注覆盖率。
 * 口径：精准率 = 命中 ∧ FRAUD_CONFIRMED / 命中 ∧ 已标注；误杀率 = 命中 ∧ FALSE_POSITIVE / 命中 ∧ 已标注；
 * 模型级取主策略（快照 strategies 首个策略）的决策档；覆盖率低时召回类结论不可靠（见页内提示）。
 */
class LabelEffect extends Component{

	constructor(props){
		super(props);
		this.state={
			windowDays:30,
			loading:false,
			loaded:false,
			effect:null
		};
	}

	handleState=(name,value)=>{
		this.setState({[name]:value});
	}

	fetchEffect=()=>{
		const s=this.state;
		const { t } = this.props;
		if(!this.props.scenarioId){ message.warn(t('report:layout.selectScenario')); return; }
		this.setState({loading:true});
		FetchUtil('/label/effect','POST',JSON.stringify({
			scenarioId:Number(this.props.scenarioId),
			windowDays:Number(s.windowDays)||30
		}),(data)=>{
			this.setState({loading:false,loaded:true});
			if(data.success){
				this.setState({effect:data.data});
			}else{
				this.setState({effect:null});
				this.setState({loadError:data.msg, loaded:true});
			}
		});
	}

	ratioText=(key,obj)=>{
		const { t } = this.props;
		const v=obj?obj[key]:null;
		if(v==null||v===-1){ return t('report:labelEffect.unknown'); }
		return v+'%';
	}

	renderModelCards=()=>{
		const { t } = this.props;
		const m=this.state.effect?.model||{};
		return (
			<Row gutter={12}>
				<Col xs={24} sm={12} lg={5}><Card size="small"><Statistic title={t('report:labelEffect.stat.labelled')} value={m.labelled==null?'-':m.labelled}/></Card></Col>
				<Col xs={24} sm={12} lg={5}><Card size="small"><Statistic title={t('report:labelEffect.stat.coverage')}
					value={m.coverage==null||m.coverage===-1?t('report:labelEffect.unknown'):m.coverage+'%'}
					suffix={m.totalDecisions!=null?<span style={{fontSize:12,color:'var(--muted)'}}>/ {m.totalDecisions}</span>:null}/></Card></Col>
				<Col xs={24} sm={12} lg={5}><Card size="small"><Statistic title={<span>{t('report:labelEffect.stat.precision')}<Tooltip title={t('report:labelEffect.tip.precision')}><QuestionCircleOutlined style={{fontSize:12,color:'var(--muted)',marginLeft:4}}/></Tooltip></span>}
					valueRender={(v)=>ratioRender(v)} value={m.precision==null?null:m.precision}/></Card></Col>
				<Col xs={24} sm={12} lg={5}><Card size="small"><Statistic title={<span>{t('report:labelEffect.stat.fpRate')}<Tooltip title={t('report:labelEffect.tip.fpRate')}><QuestionCircleOutlined style={{fontSize:12,color:'var(--muted)',marginLeft:4}}/></Tooltip></span>}
					valueRender={(v)=>ratioRender(v)} value={m.falsePositiveRate==null?null:m.falsePositiveRate}/></Card></Col>
				<Col xs={24} sm={12} lg={4}><Card size="small"><Statistic title={t('report:labelEffect.stat.decisionSplit')}
					value={m.rejected==null?'-':`${m.rejected}/${m.reviewed}/${m.passed}`}
					suffix={<span style={{fontSize:12,color:'var(--muted)'}}>{m.primaryStrategy||''}</span>}/></Card></Col>
			</Row>
		);
	}

	render(){
		const { t } = this.props;
		const s=this.state;
		const eff=s.effect;
		const strategyCols=[
			{title:t('report:labelEffect.col.strategy'),dataIndex:'strategy'},
			{title:t('report:labelEffect.col.labelled'),dataIndex:'labelled',width:90},
			{title:t('report:labelEffect.col.rejected'),dataIndex:'rejected',width:90},
			{title:t('report:labelEffect.col.reviewed'),dataIndex:'reviewed',width:90},
			{title:t('report:labelEffect.col.rejectPrecision'),dataIndex:'rejectPrecision',width:120,render:ratioRender},
			{title:t('report:labelEffect.col.rejectFpRate'),dataIndex:'rejectFalsePositiveRate',width:120,render:ratioRender},
			{title:t('report:labelEffect.col.reviewPrecision'),dataIndex:'reviewPrecision',width:120,render:ratioRender},
			{title:t('report:labelEffect.col.reviewFpRate'),dataIndex:'reviewFalsePositiveRate',width:120,render:ratioRender}
		];
		const ruleCols=[
			{title:t('report:labelEffect.col.rule'),dataIndex:'rule'},
			{title:t('report:labelEffect.col.labelledHits'),dataIndex:'labelledHits',width:110},
			{title:t('report:labelEffect.col.precision'),dataIndex:'precision',width:110,render:ratioRender},
			{title:t('report:labelEffect.col.fpRate'),dataIndex:'falsePositiveRate',width:110,render:ratioRender}
		];
		return (
			<div className="ant-layout-content">
				<div style={{marginBottom:12}}>
					<span>{t('report:labelEffect.window')}</span>
					<InputNumber min={1} max={365} value={s.windowDays} style={{width:90,margin:'0 8px'}}
						onChange={(v)=>this.handleState('windowDays',v)}/>
					<span style={{color:'var(--muted)',marginRight:8}}>{t('report:labelEffect.days')}</span>
					<Button type="primary" loading={s.loading} onClick={this.fetchEffect}>{t('report:labelEffect.query')}</Button>
					<Tooltip title={t('report:labelEffect.tip.source')}><QuestionCircleOutlined style={{color:'var(--muted)',marginLeft:8}}/></Tooltip>
				</div>
				{s.loadError&&!eff?<Alert type="warning" showIcon style={{marginBottom:12}} message={s.loadError}/>:null}
				{eff?(
					<div>
						{eff.model&&eff.model.coverage!==-1&&eff.model.coverage!=null&&eff.model.coverage<10?(
							<Alert type="warning" showIcon style={{marginBottom:12}}
								message={t('report:labelEffect.lowCoverage',{coverage:eff.model.coverage})}/>
						):null}
						{this.renderModelCards()}
						<Card size="small" title={t('report:labelEffect.strategyTitle')} style={{marginTop:12}}>
							<Table size="small" rowKey="strategy" columns={strategyCols}
								dataSource={eff.strategies||[]} pagination={false}/>
						</Card>
						<Card size="small" title={t('report:labelEffect.ruleTitle')} style={{marginTop:12}}>
							<Table size="small" rowKey="rule" columns={ruleCols}
								dataSource={eff.rules||[]} pagination={false}/>
						</Card>
					</div>
				):(s.loaded&&!s.loadError?<Alert type="info" showIcon message={t('report:labelEffect.empty')}/>:null)}
			</div>
		);
	}
}

// HOC 顺序（全站范式）：withTranslation 最内层，业务 HOC 在外
export default withOutletCtx(withTranslation()(LabelEffect));
