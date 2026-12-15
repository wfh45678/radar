import React,{Component} from 'react';
import {Row,Col,Input,Button,Card,InputNumber,Table,Empty,Tag,Alert,message,Tooltip,Checkbox} from 'antd';
import {DashboardOutlined,RobotOutlined,QuestionCircleOutlined} from '@ant-design/icons';
import {withTranslation,Trans} from 'react-i18next';
import {FetchUtil} from '../utils/fetchUtil';
import {withParams,withOutletCtx} from '../utils/routerUtil';
import AiExplainModal from '../ai/AiExplainModal';

/**
 * 特征分布监控（v6.2，数据洞察输入层预警，零 Token）：字段/特征值分布双窗漂移检测——
 * 枚举型（STRING）Top 占比突变 + 新增高频值（高基数主形态）；数值型（INTEGER/LONG/DOUBLE
 * 字段与特征）均值漂移 + P95 漂移。监控清单随请求传入不落库（方案 A），
 * 勾选按 scenarioId 记忆到 localStorage；「AI 解读」为可选耗 Token 按钮
 * （未配置 AI 不渲染）。无定时任务、无邮件日报（企业版边界）。
 */
class DistributionWatch extends Component{

    constructor(props){
        super(props);
        this.state={
            windowDays:30,
            recentWindow:7,
            shiftThreshold:0.2,
            minCount:50,
            loading:false,
            report:null,
            aiEnabled:false,
            aiExplain:null,
            watchList:[]           // [{kind,name,type}]——字段+特征合并清单
        };
    }

    componentDidMount(){
        FetchUtil('/ai/config/status','GET','',
            (data)=>{ this.setState({aiEnabled:data.data.enabled===true}); });
        if(this.props.fieldList){
            this.setState({watchList:this.buildWatchList(this.props.fieldList)});
        }
        // 特征（含类型）合并为监控候选清单
        FetchUtil('/feature/list/'+this.props.scenarioId,'GET','',
            (data)=>{
                const { t } = this.props;
                const watchList=(data.data.list||[]).map(f=>({
                    kind:'FEATURE',name:f.featureName,type:'FEATURE',
                    label:f.featureName+'（'+(f.label||t('report:watch.featureTag'))+'）'
                }));
                this.setState({watchList:this.mergeSelected(watchList)});
            });
    }

    componentDidUpdate(prevProps){
        if(prevProps.fieldList!=this.props.fieldList&&this.props.fieldList){
            this.setState({watchList:this.buildWatchList(this.props.fieldList)});
        }
    }

    // 字段（来自变量树 ctx.fieldList）与特征清单合并；勾选状态从 localStorage 恢复
    buildWatchList=(fieldList)=>{
        const flat=[];
        const walk=(nodes)=>{
            (nodes||[]).forEach(n=>{
                if(n.children&&n.children.length>0){ walk(n.children); }
                else if(n.value){ flat.push({kind:'FIELD',name:n.value,type:'FIELD',label:n.label||n.value}); }
            });
        };
        walk(fieldList);
        const features=this.state.watchList.filter(x=>x.kind==='FEATURE');
        return this.mergeSelected(flat.concat(features));
    }

    mergeSelected=(list)=>{
        const saved=this.loadSelected();
        return list.map(x=>({...x,selected:saved.length===0 ? false : saved.includes(x.kind+':'+x.name)}));
    }

    storageKey=()=>{
        return 'ai_watch_items_'+(this.props.scenarioId||'');
    }

    loadSelected=()=>{
        try{
            const raw=localStorage.getItem(this.storageKey());
            return raw?JSON.parse(raw):[];
        }catch(e){ return []; }
    }

    saveSelected=(list)=>{
        const names=list.filter(x=>x.selected).map(x=>x.kind+':'+x.name);
        try{ localStorage.setItem(this.storageKey(),JSON.stringify(names)); }catch(e){/* 忽略 */}
    }

    toggleItem=(item)=>{
        const list=this.state.watchList.map(x=>x.kind===item.kind&&x.name===item.name
            ? {...x,selected:!x.selected} : x);
        this.setState({watchList:list});
        this.saveSelected(list);
    }

    runWatch=()=>{
        const s=this.state;
        const { t } = this.props;
        if(!this.props.scenarioId){ message.warning(t('report:watch.selectScenario')); return; }
        const items=s.watchList.filter(x=>x.selected)
            .map(x=>({kind:x.kind,name:x.name}));
        if(items.length===0){ message.warning(t('report:watch.noItems')); return; }
        this.setState({loading:true,report:null});
        const body={
            items:items,
            windowDays:s.windowDays,
            recentWindow:s.recentWindow,
            shiftThreshold:s.shiftThreshold,
            minCount:s.minCount
        };
        FetchUtil('/ai/distribution/'+this.props.scenarioId,'POST',JSON.stringify(body),
            (data)=>{
                this.setState({loading:false});
                if(data.success){
                    this.setState({report:data.data.report});
                }else{
                    message.error(data.msg);
                }
            });
    }

    openAiExplain=()=>{
        const s=this.state;
        const items=s.watchList.filter(x=>x.selected).map(x=>({kind:x.kind,name:x.name}));
        this.setState({aiExplain:{
            open:true,
            url:'/ai/distribution/'+this.props.scenarioId+'/explain',
            body:{items:items,windowDays:s.windowDays,recentWindow:s.recentWindow,
                shiftThreshold:s.shiftThreshold,minCount:s.minCount}
        }});
    }

    render(){
        const s=this.state;
        const { t } = this.props;
        const columns=[
            {title:t('report:watch.col.type'),dataIndex:'kind',width:80,
                render:(v)=>v==='FIELD'?<Tag>{t('report:watch.fieldTag')}</Tag>:<Tag color="purple">{t('report:watch.featureTag')}</Tag>},
            {title:t('report:watch.col.name'),dataIndex:'name'},
            {title:t('report:watch.col.signal'),dataIndex:'signal',width:110,
                // signal 为后端返回的中文枚举值（协议兼容）：显示经映射表 i18n，未知值兜底原文
                render:(v)=>{ const key={'占比突变':'watch.signal.topShift','新增高频值':'watch.signal.newHighFreq','均值漂移':'watch.signal.meanDrift'}[v];
                    const color=v==='占比突变'?'orange':(v==='新增高频值'?'purple':(v==='均值漂移'?'red':'volcano'));
                    return <Tag color={color}>{key?t('report:'+key):v}</Tag>; }},
            {title:t('report:watch.col.value'),dataIndex:'value',render:(v)=>v==null?'-':String(v)},
            {title:t('report:watch.col.recent'),dataIndex:'recent',width:90,
                render:(v,r)=>r.recentRate!=null&&r.signal==='占比突变'?String(v):String(v)},
            {title:t('report:watch.col.baseline'),dataIndex:'baseline',width:90,render:(v)=>String(v)},
            {title:t('report:watch.col.suggestion'),dataIndex:'suggestion'}
        ];
        const enumList=s.watchList.filter(x=>x.type==='FIELD');
        const featureList=s.watchList.filter(x=>x.kind==='FEATURE');
        const selectedCount=s.watchList.filter(x=>x.selected).length;
        return (
            <div>
                <Card size="small" title={<span><DashboardOutlined/> {t('report:watch.title')}</span>}
                    extra={
                        <span>
                            <span>{t('report:watch.params.windowDays')}</span>
                            <InputNumber min={1} max={180} size="small" value={s.windowDays} onChange={(v)=>this.handleState('windowDays',v)}/>
                            {' '}<span>{t('report:watch.params.recentWindow')}</span>
                            <InputNumber min={1} max={90} size="small" value={s.recentWindow} onChange={(v)=>this.handleState('recentWindow',v)}/>
                            {' '}<span>{t('report:watch.params.threshold')}</span>
                            <InputNumber min={0.05} max={1} step={0.05} size="small" value={s.shiftThreshold} onChange={(v)=>this.handleState('shiftThreshold',v)}/>
                            <Tooltip title={t('report:watch.params.thresholdTip')}><QuestionCircleOutlined style={{marginLeft:2}}/></Tooltip>
                            {' '}<span>{t('report:watch.params.minCount')}</span>
                            <InputNumber min={0} size="small" value={s.minCount} onChange={(v)=>this.handleState('minCount',v)}/>
                            <Tooltip title={t('report:watch.params.minCountTip')}><QuestionCircleOutlined style={{marginLeft:2}}/></Tooltip>
                            {' '}<Button type="primary" size="small" loading={s.loading} onClick={this.runWatch}>{t('report:watch.params.run')}</Button>
                        </span>
                    }>
                    <Alert type="info" showIcon style={{marginBottom:12}}
                        message={t('report:watch.alert')}/>
                    <Card type="inner" size="small" title={
                        <span>{t('report:watch.selectedCount', {selected:selectedCount, total:s.watchList.length})}
                            <Tooltip title={t('report:watch.itemsTip')}>
                                <QuestionCircleOutlined style={{marginLeft:8}}/>
                            </Tooltip>
                        </span>}
                        style={{marginBottom:12}}>
                        <div style={{maxHeight:200,overflow:'auto'}}>
                            {enumList.length>0
                                ? <div style={{marginBottom:8}}>
                                    <Trans i18nKey="report:watch.fieldLabel"><b>字段：</b></Trans>
                                    {enumList.map(x=>(
                                        <Checkbox key={x.kind+':'+x.name} checked={x.selected}
                                            onChange={()=>this.toggleItem(x)}
                                            style={{marginLeft:8}}>{x.label}</Checkbox>
                                    ))}
                                  </div>
                                : null}
                            {featureList.length>0
                                ? <div><Trans i18nKey="report:watch.featureLabel"><b>特征：</b></Trans>
                                    {featureList.map(x=>(
                                        <Checkbox key={x.kind+':'+x.name} checked={x.selected}
                                            onChange={()=>this.toggleItem(x)}
                                            style={{marginLeft:8}}>{x.label}</Checkbox>
                                    ))}
                                  </div>
                                : null}
                            {s.watchList.length===0?<span style={{color:'var(--muted)'}}>{t('report:watch.emptyCandidates')}</span>:null}
                        </div>
                    </Card>
                    {s.report
                        ? <div>
                            <Table rowKey={(r)=>r.kind+'_'+r.name+'_'+r.signal} size="middle" bordered
                                dataSource={s.report.items||[]}
                                columns={columns} pagination={false}
                                locale={{emptyText:<Empty description={t('report:watch.noDrift', {checked:s.report.checked})}/>}}/>
                            {s.report.unavailable&&s.report.unavailable.length>0
                                ? <Alert type="warning" showIcon style={{marginTop:8}}
                                    message={t('report:watch.unavailable', {count:s.report.unavailable.length, list:s.report.unavailable.join('；')})}/>
                                : null}
                            {s.report.items&&s.report.items.length>0
                                ? <div style={{marginTop:12}}>
                                    {s.aiEnabled
                                        ? <Button type="primary" ghost icon={<RobotOutlined/>} onClick={this.openAiExplain}>{t('report:watch.aiBtn')}</Button>
                                        : null}
                                  </div>
                                : null}
                          </div>
                        : <Empty description={t('report:watch.emptyTip')}/>}
                </Card>
                {s.aiExplain
                    ? <AiExplainModal open={s.aiExplain.open} url={s.aiExplain.url} body={s.aiExplain.body}
                        title={t('report:watch.aiTitle')}
                        onClose={()=>this.setState({aiExplain:null})}/>
                    : null}
            </div>
        );
    }
}

// HOC 顺序（全站范式，T2 照抄）：withTranslation 包最内层，业务 HOC（withParams/withOutletCtx 等）在外
export default withParams(withOutletCtx(withTranslation()(DistributionWatch)));
