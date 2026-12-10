import React,{Component} from 'react';
import {Row,Col,Input,Button,Card,InputNumber,Table,Empty,Tag,Alert,message,Tooltip} from 'antd';
import {FundViewOutlined,RobotOutlined,QuestionCircleOutlined} from '@ant-design/icons';
import {withTranslation,Trans} from 'react-i18next';
import {FetchUtil} from '../utils/fetchUtil';
import {withParams,withOutletCtx} from '../utils/routerUtil';
import AiExplainModal from '../ai/AiExplainModal';

/**
 * 异因分析（v6.1 T4，应用内版，零 Token）：双时间窗对比——逐策略决策分布
 * （通过率/Δ通过率，事件量基数为 0 标注无数据）+ Top 变化规则命中量
 * （近端 vs 基线，delta 降序，基线下限防小基数）；「AI 归因解读」为可选耗 Token
 * 按钮（未配置 AI 不渲染，SSE 流式）。无定时任务、无邮件日报（企业版边界）。
 */
class AnomalyAnalysis extends Component{

    constructor(props){
        super(props);
        this.state={
            windowDays:30,
            recentWindow:7,
            loading:false,
            report:null,
            aiEnabled:false,
            aiExplain:null
        };
    }

    componentDidMount(){
        FetchUtil('/ai/config/status','GET','',
            (data)=>{ this.setState({aiEnabled:data.data.enabled===true}); });
    }

    handleState=(name,value)=>{ this.setState({[name]:value}); }

    pct=(v)=>{
        const { t } = this.props;
        return v==null ? t('report:anomaly.noData') : (v*100).toFixed(1)+'%';
    }

    runCheck=()=>{
        const s=this.state;
        const { t } = this.props;
        if(!this.props.scenarioId){ message.warning(t('report:anomaly.selectScenario')); return; }
        this.setState({loading:true,report:null});
        FetchUtil('/ai/anomaly/'+this.props.scenarioId
            +'?windowDays='+s.windowDays+'&recentWindow='+s.recentWindow,'POST','',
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
        this.setState({aiExplain:{
            open:true,
            url:'/ai/anomaly/'+this.props.scenarioId+'/explain'
                +'?windowDays='+s.windowDays+'&recentWindow='+s.recentWindow,
            body:{}
        }});
    }

    render(){
        const s=this.state;
        const { t } = this.props;
        const strategyColumns=[
            {title:t('report:anomaly.col.strategy'),dataIndex:'strategy',key:'strategy'},
            {title:t('report:anomaly.col.recentDecisions'),key:'recent',width:180,
                render:(t,r)=>r.recentPass+' / '+r.recentReview+' / '+r.recentReject},
            {title:t('report:anomaly.col.baselineDecisions'),key:'baseline',width:180,
                render:(t,r)=>r.baselinePass+' / '+r.baselineReview+' / '+r.baselineReject},
            {title:t('report:anomaly.col.recentPassRate'),dataIndex:'recentPassRate',width:110,render:(v)=>this.pct(v)},
            {title:t('report:anomaly.col.baselinePassRate'),dataIndex:'baselinePassRate',width:110,render:(v)=>this.pct(v)},
            {title:t('report:anomaly.col.deltaPassRate'),dataIndex:'deltaPassRate',width:110,
                render:(v)=>{
                    if(v==null){ return t('report:anomaly.noData'); }
                    const pctStr=(v*100).toFixed(1)+'pp';
                    return <Tag color={v<0?'red':(v>0?'green':'default')}>{pctStr}</Tag>;
                }}
        ];
        const ruleColumns=[
            {title:t('report:anomaly.col.rule'),dataIndex:'ruleLabel',key:'rule'},
            {title:t('report:anomaly.col.strategy'),dataIndex:'strategyName',width:140},
            {title:t('report:anomaly.col.recentHits'),dataIndex:'recentHits',width:90},
            {title:t('report:anomaly.col.baselineHits'),dataIndex:'baselineHits',width:90},
            {title:t('report:anomaly.col.drop'),dataIndex:'delta',width:130}
        ];
        return (
            <div>
                <Card size="small" title={<span><FundViewOutlined/> {t('report:anomaly.title')}</span>}
                    extra={
                        <span>
                            <span>{t('report:anomaly.params.windowDays')}</span>
                            <InputNumber min={1} max={180} size="small" value={s.windowDays} onChange={(v)=>this.handleState('windowDays',v)}/>
                            {' '}<span>{t('report:anomaly.params.recentWindow')}</span>
                            <InputNumber min={1} max={90} size="small" value={s.recentWindow} onChange={(v)=>this.handleState('recentWindow',v)}/>
                            <Tooltip title={t('report:anomaly.params.windowTip')}><QuestionCircleOutlined style={{marginLeft:2}}/></Tooltip>
                            {' '}<Button type="primary" size="small" loading={s.loading} onClick={this.runCheck}>{t('report:anomaly.params.run')}</Button>
                        </span>
                    }>
                    <Alert type="info" showIcon style={{marginBottom:12}}
                        message={t('report:anomaly.alert')}/>
                    {s.report
                        ? <div>
                            <h4 style={{marginTop:4}}>{t('report:anomaly.strategyTitle')}</h4>
                            <Table rowKey="strategy" size="middle" bordered
                                dataSource={s.report.strategies||[]}
                                columns={strategyColumns} pagination={false}/>
                            <h4 style={{paddingTop:12}}>{t('report:anomaly.ruleTitle')}</h4>
                            <Table rowKey={(r)=>'rule_'+r.ruleId} size="middle" bordered
                                dataSource={s.report.topRuleChanges||[]}
                                columns={ruleColumns} pagination={false}
                                locale={{emptyText:t('report:anomaly.ruleEmpty')}}/>
                            {s.report.topRuleChanges&&s.report.topRuleChanges.length>0
                                ? <div style={{marginTop:12}}>
                                    {s.aiEnabled
                                        ? <Button type="primary" ghost icon={<RobotOutlined/>} onClick={this.openAiExplain}>{t('report:anomaly.aiBtn')}</Button>
                                        : null}
                                  </div>
                                : null}
                          </div>
                        : <Empty description={t('report:anomaly.emptyTip')}/>}
                </Card>
                {s.aiExplain
                    ? <AiExplainModal open={s.aiExplain.open} url={s.aiExplain.url} body={s.aiExplain.body}
                        title={t('report:anomaly.aiTitle')}
                        onClose={()=>this.setState({aiExplain:null})}/>
                    : null}
            </div>
        );
    }
}

// HOC 顺序（全站范式，T2 照抄）：withTranslation 包最内层，业务 HOC（withParams/withOutletCtx 等）在外
export default withParams(withOutletCtx(withTranslation()(AnomalyAnalysis)));
