import React,{Component} from 'react';
import {Row,Col,Card,Select,InputNumber,Button,Table,Empty,Alert,message,Tag,Tooltip,DatePicker} from 'antd';
import {ExperimentOutlined,QuestionCircleOutlined} from '@ant-design/icons';
import {withTranslation} from 'react-i18next';
import dayjs from 'dayjs';
import {FetchUtil} from '../utils/fetchUtil';
import {withParams,withOutletCtx} from '../utils/routerUtil';

const RangePicker=DatePicker.RangePicker;

/**
 * 策略回测（v7.1）：以历史事件离线重放被测配置（通常为场景副本）的策略集，
 * 与生产决策同源对比（逐策略分布 + 逐规则命中 Δ）。策略层回测——特征取事件物化值，
 * 全程零写入零外呼；名单按当前内容回放；报告即抛不落库。
 */
class Backtest extends Component{

	constructor(props){
		super(props);
		this.state={
			scenarioList:[],
			targetScenarioId:'',
			beginTime:dayjs().add(-7,'days'),
			endTime:dayjs(),
			limit:10000,
			loading:false,
			report:null
		};
	}

	componentDidMount(){
		FetchUtil('/scenario/list','GET',{},
			(data)=>{ this.setState({scenarioList:data.data.scenarioList||[]}); });
	}

	handleState=(name,value)=>{
		this.setState({[name]:value});
	}

	handleCalendar=(dates)=>{
		if(dates&&dates.length===2){
			this.setState({beginTime:dates[0],endTime:dates[1]});
		}
	}

	runBacktest=()=>{
		const s=this.state;
		const { t } = this.props;
		if(!this.props.scenarioId){ message.warning(t('report:layout.selectScenario')); return; }
		if(!s.targetScenarioId){ message.warning(t('report:backtest.msg.selectTarget')); return; }
		this.setState({loading:true,report:null});
		const body={
			sourceScenarioId:Number(this.props.scenarioId),
			targetScenarioId:Number(s.targetScenarioId),
			beginTime:s.beginTime.valueOf(),
			endTime:s.endTime.valueOf(),
			limit:s.limit
		};
		FetchUtil('/backtest','POST',JSON.stringify(body),
			(data)=>{
				this.setState({loading:false});
				if(data.success){
					this.setState({report:data.data.report});
				}else{
					message.error(data.msg);
				}
			});
	}

	renderNote=(note)=>{
		const { t } = this.props;
		const opts={};
		(note.args||[]).forEach((a,i)=>{ opts['arg'+(i+1)]=a; });
		return t('report:backtest.note.'+note.code,opts);
	}

	deltaRender=(prod,sand)=>{
		if(prod==null||sand==null){ return '-'; }
		const d=sand-prod;
		if(d>0){ return <span style={{color:'var(--danger)'}}>+{d}</span>; }
		if(d<0){ return <span style={{color:'var(--success)'}}>{d}</span>; }
		return '0';
	}

	renderStrategy=(s)=>{
		const { t } = this.props;
		const distRows=['pass','review','reject'].map((risk)=>({
			key:s.strategy+'_'+risk,
			risk:risk,
			prod:s.prod[risk]==null?0:s.prod[risk],
			sand:s.sand[risk]==null?0:s.sand[risk]
		}));
		const distCols=[
			{title:t('report:backtest.col.risk'),dataIndex:'risk',width:110,
				render:(v)=>{ const color=v==='reject'?'red':(v==='review'?'orange':'green');
					return <Tag color={color}>{t('report:backtest.dist.'+v)}</Tag>; }},
			{title:t('report:backtest.col.prod'),dataIndex:'prod',width:110,
				render:(v)=><span style={{fontWeight:'bold'}}>{v}</span>},
			{title:t('report:backtest.col.sand'),dataIndex:'sand',width:110,
				render:(v)=><span style={{fontWeight:'bold'}}>{v}</span>},
			{title:'Δ',key:'delta',width:90,
				render:(_,r)=>this.deltaRender(r.prod,r.sand)}
		];
		const ruleCols=[
			{title:t('report:backtest.col.rule'),dataIndex:'ruleLabel'},
			{title:t('report:backtest.col.prodHits'),dataIndex:'prodHits',width:110,
				render:(v)=>v==null?'-':v},
			{title:t('report:backtest.col.sandHits'),dataIndex:'sandHits',width:110,
				render:(v)=>v==null?'-':v},
			{title:'Δ',key:'delta',width:90,
				render:(_,r)=>this.deltaRender(r.prodHits,r.sandHits)},
			{title:t('report:backtest.col.compare'),dataIndex:'comparable',width:110,
				render:(v)=>v
					? <Tag color="green">{t('report:backtest.result.matched')}</Tag>
					: <Tag>{t('report:backtest.result.singleSide')}</Tag>}
		];
		return (
			<Card key={s.strategy} size="small" style={{marginBottom:12}}
				title={<span>{s.strategy}
					{s.comparable
						? <Tag color="blue" style={{marginLeft:8}}>{t('report:backtest.result.comparable')}</Tag>
						: <Tag color="warning" style={{marginLeft:8}}>{t('report:backtest.result.noComparable')}</Tag>}
				</span>}>
				<Row gutter={12}>
					<Col span={11}>
						<div style={{marginBottom:6,fontWeight:'bold'}}>{t('report:backtest.result.distTitle')}</div>
						<Table rowKey="risk" size="small" bordered pagination={false}
							dataSource={distRows} columns={distCols}/>
					</Col>
					<Col span={13}>
						<div style={{marginBottom:6,fontWeight:'bold'}}>{t('report:backtest.result.rulesTitle')}</div>
						<Table rowKey="ruleLabel" size="small" bordered pagination={false}
							dataSource={s.rules||[]}
							columns={ruleCols}
							locale={{emptyText:<Empty image={Empty.PRESENTED_IMAGE_SIMPLE}
								description={t('report:backtest.result.emptyRules')}/>}}/>
					</Col>
				</Row>
			</Card>
		);
	}

	render(){
		const s=this.state;
		const { t } = this.props;
		const model=this.props.model;
		const report=s.report;
		return (
			<Card size="small" title={<span><ExperimentOutlined/> {t('report:backtest.title')}</span>}
				extra={
					<span>
						<span>{t('report:backtest.form.sourceLabel')}</span>
						{' '}<Tag color="processing">{model?model.label:this.props.scenarioId}</Tag>
						{' '}<span>{t('report:backtest.form.targetLabel')}</span>
						{' '}<Select size="small" style={{width:200}} dropdownMatchSelectWidth={false}
							value={s.targetScenarioId} placeholder={t('report:backtest.form.targetPlaceholder')}
							onChange={(v)=>this.handleState('targetScenarioId',v)}
							options={s.scenarioList.map((info)=>({label:info.label,value:info.id+''}))}/>
						{' '}<RangePicker size="small" showTime format="YYYY/MM/DD HH:mm:ss"
							value={[s.beginTime,s.endTime]} onChange={this.handleCalendar}/>
						{' '}<span>{t('report:backtest.form.limitLabel')}</span>
						{' '}<InputNumber size="small" min={100} max={50000} step={1000} value={s.limit}
							onChange={(v)=>this.handleState('limit',v)}/>
						<Tooltip title={t('report:backtest.form.limitTip')}><QuestionCircleOutlined style={{marginLeft:4}}/></Tooltip>
						{' '}<Button type="primary" size="small" loading={s.loading} onClick={this.runBacktest}>
							{t('report:backtest.form.run')}
						</Button>
					</span>
				}>
				<Alert type="info" showIcon style={{marginBottom:12}}
					message={t('report:backtest.alert')}/>
				{report
					? (<div>
						<div style={{marginBottom:12}}>
							<span>{t('report:backtest.result.window')}: <b>{report.total}</b></span>
							{'  '}<span>{t('report:backtest.result.sampled')}: <b>{report.sampled}</b></span>
							{report.truncated
								? <Tag color="orange" style={{marginLeft:8}}>{t('report:backtest.result.truncated')}</Tag>
								: null}
							{'  '}<span>{t('report:backtest.result.elapsed')}: {report.elapsedMs}{t('report:backtest.result.ms')}</span>
						</div>
						{report.notes&&report.notes.length>0
							? <Alert type="warning" showIcon style={{marginBottom:12}}
								message={<ul style={{margin:0,paddingLeft:18}}>
									{report.notes.map((n,i)=><li key={i}>{this.renderNote(n)}</li>)}
								</ul>}/>
							: null}
						{report.total===0
							? <Empty description={t('report:backtest.emptyWindow')}/>
							: (report.strategies||[]).map((st)=>this.renderStrategy(st))}
					</div>)
					: <Empty description={t('report:backtest.emptyReport')}/>}
			</Card>
		);
	}
}

// HOC 顺序（全站范式）：withTranslation 包最内层，业务 HOC（withParams/withOutletCtx 等）在外
export default withParams(withOutletCtx(withTranslation()(Backtest)));
