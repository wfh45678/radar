import React,{Component} from 'react';
import {Row,Col,Input,Button,Card,InputNumber,Table,Empty,Tag,Alert,message,Tooltip} from 'antd';
import {FundViewOutlined,RobotOutlined,QuestionCircleOutlined} from '@ant-design/icons';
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
        return v==null ? '无数据' : (v*100).toFixed(1)+'%';
    }

    runCheck=()=>{
        const s=this.state;
        if(!this.props.scenarioId){ message.warning('请先在报表页选择场景'); return; }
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
        const strategyColumns=[
            {title:'策略',dataIndex:'strategy',key:'strategy'},
            {title:'近端通过/审核/拒绝',key:'recent',width:180,
                render:(t,r)=>r.recentPass+' / '+r.recentReview+' / '+r.recentReject},
            {title:'基线通过/审核/拒绝',key:'baseline',width:180,
                render:(t,r)=>r.baselinePass+' / '+r.baselineReview+' / '+r.baselineReject},
            {title:'近端通过率',dataIndex:'recentPassRate',width:110,render:(v)=>this.pct(v)},
            {title:'基线通过率',dataIndex:'baselinePassRate',width:110,render:(v)=>this.pct(v)},
            {title:'Δ通过率',dataIndex:'deltaPassRate',width:110,
                render:(v)=>{
                    if(v==null){ return '无数据'; }
                    const pctStr=(v*100).toFixed(1)+'pp';
                    return <Tag color={v<0?'red':(v>0?'green':'default')}>{pctStr}</Tag>;
                }}
        ];
        const ruleColumns=[
            {title:'规则',dataIndex:'ruleLabel',key:'rule'},
            {title:'策略',dataIndex:'strategyName',width:140},
            {title:'近端命中',dataIndex:'recentHits',width:90},
            {title:'基线命中',dataIndex:'baselineHits',width:90},
            {title:'降幅（基线−近端）',dataIndex:'delta',width:130}
        ];
        return (
            <div>
                <Card size="small" title={<span><FundViewOutlined/> 异因分析</span>}
                    extra={
                        <span>
                            <span>观察窗(天)：</span>
                            <InputNumber min={1} max={180} size="small" value={s.windowDays} onChange={(v)=>this.handleState('windowDays',v)}/>
                            {' '}<span>近端窗(天)：</span>
                            <InputNumber min={1} max={90} size="small" value={s.recentWindow} onChange={(v)=>this.handleState('recentWindow',v)}/>
                            <Tooltip title="基线窗 = 观察窗 − 近端窗"><QuestionCircleOutlined style={{marginLeft:2}}/></Tooltip>
                            {' '}<Button type="primary" size="small" loading={s.loading} onClick={this.runCheck}>运行分析</Button>
                        </span>
                    }>
                    <Alert type="info" showIcon style={{marginBottom:12}}
                        message="双时间窗对比全部引擎侧现算（零 Token）：逐策略决策分布（terms 聚合）与规则命中量（filter 聚合，基线 ≥50 才计入降幅，防小基数误报）。"/>
                    {s.report
                        ? <div>
                            <h4 style={{marginTop:4}}>逐策略决策分布对比</h4>
                            <Table rowKey="strategy" size="middle" bordered
                                dataSource={s.report.strategies||[]}
                                columns={strategyColumns} pagination={false}/>
                            <h4 style={{paddingTop:12}}>Top 变化规则（降幅降序）</h4>
                            <Table rowKey={(r)=>'rule_'+r.ruleId} size="middle" bordered
                                dataSource={s.report.topRuleChanges||[]}
                                columns={ruleColumns} pagination={false}
                                locale={{emptyText:'观察窗内未发现显著的规则命中量下降'}}/>
                            {s.report.topRuleChanges&&s.report.topRuleChanges.length>0
                                ? <div style={{marginTop:12}}>
                                    {s.aiEnabled
                                        ? <Button type="primary" ghost icon={<RobotOutlined/>} onClick={this.openAiExplain}>AI 归因解读</Button>
                                        : null}
                                  </div>
                                : null}
                          </div>
                        : <Empty description="设置时间窗后点击「运行分析」"/>}
                </Card>
                {s.aiExplain
                    ? <AiExplainModal open={s.aiExplain.open} url={s.aiExplain.url} body={s.aiExplain.body}
                        title="AI 归因解读"
                        onClose={()=>this.setState({aiExplain:null})}/>
                    : null}
            </div>
        );
    }
}

export default withParams(withOutletCtx(AnomalyAnalysis));
