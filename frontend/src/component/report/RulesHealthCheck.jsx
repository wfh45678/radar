import React,{Component} from 'react';
import {Row,Col,Input,Button,Card,InputNumber,Table,Empty,Tag,Alert,message,Tooltip} from 'antd';
import {SafetyCertificateOutlined,RobotOutlined,QuestionCircleOutlined} from '@ant-design/icons';
import {FetchUtil} from '../utils/fetchUtil';
import {withParams,withOutletCtx} from '../utils/routerUtil';
import AiExplainModal from '../ai/AiExplainModal';

/**
 * 规则体检（v6.0 T3，零 Token）：三类体检项引擎侧现算——
 * 僵尸规则（窗口零命中）/ 命中骤降（近端 vs 基线，防小基数误报）/ 新规则未命中。
 * 「AI 解读」为可选耗 Token 按钮（未配置 AI 时不渲染），流式输出。
 * 范围：规则集（engine_rule）；决策树/评分卡命中键非规则 id，不在本体检范围。
 */
class RulesHealthCheck extends Component{

    constructor(props){
        super(props);
        this.state={
            windowDays:7,
            recentWindow:3,
            dropRatio:0.5,
            minBaselineHits:50,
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

    runCheck=()=>{
        const s=this.state;
        if(!this.props.scenarioId){ message.warning('请先在报表页选择场景'); return; }
        this.setState({loading:true,report:null});
        const qs='?windowDays='+s.windowDays+'&recentWindow='+s.recentWindow
            +'&dropRatio='+s.dropRatio+'&minBaselineHits='+s.minBaselineHits;
        FetchUtil('/ai/health-check/'+this.props.scenarioId+qs,'POST','',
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
        const qs='?windowDays='+s.windowDays+'&recentWindow='+s.recentWindow
            +'&dropRatio='+s.dropRatio+'&minBaselineHits='+s.minBaselineHits;
        this.setState({aiExplain:{
            open:true,
            url:'/ai/health-check/'+this.props.scenarioId+'/explain'+qs,
            body:{}
        }});
    }

    render(){
        const s=this.state;
        const columns=[
            {title:'类型',dataIndex:'type',width:110,
                render:(t)=>{ const color=t==='僵尸规则'?'orange':(t==='命中骤降'?'red':'purple'); return <Tag color={color}>{t}</Tag>; }},
            {title:'规则',dataIndex:'ruleLabel'},
            {title:'策略',dataIndex:'strategyName'},
            {title:'近端命中',dataIndex:'recentHits',width:90},
            {title:'基线命中',dataIndex:'baselineHits',width:90},
            {title:'建议动作',dataIndex:'suggestion'}
        ];
        return (
            <div>
                <Card size="small" title={<span><SafetyCertificateOutlined/> 规则体检</span>}
                    extra={
                        <span>
                            <span>观察窗(天)：</span>
                            <InputNumber min={1} max={90} size="small" value={s.windowDays} onChange={(v)=>this.handleState('windowDays',v)}/>
                            {' '}<span>近端窗(天)：</span>
                            <InputNumber min={1} max={30} size="small" value={s.recentWindow} onChange={(v)=>this.handleState('recentWindow',v)}/>
                            {' '}<span>骤降阈值：</span>
                            <InputNumber min={0.1} max={1} step={0.1} size="small" value={s.dropRatio} onChange={(v)=>this.handleState('dropRatio',v)}/>
                            <Tooltip title="近端命中相对基线降幅 ≥ 该值判定骤降"><QuestionCircleOutlined style={{marginLeft:2}}/></Tooltip>
                            {' '}<span>基线下限：</span>
                            <InputNumber min={0} size="small" value={s.minBaselineHits} onChange={(v)=>this.handleState('minBaselineHits',v)}/>
                            <Tooltip title="基线命中低于该值不判骤降（防小基数误报）"><QuestionCircleOutlined style={{marginLeft:2}}/></Tooltip>
                            {' '}<Button type="primary" size="small" loading={s.loading} onClick={this.runCheck}>运行巡检</Button>
                        </span>
                    }>
                    <Alert type="info" showIcon style={{marginBottom:12}}
                        message="三类体检项全部引擎侧现算（零 Token）：僵尸规则（观察窗零命中）/ 命中骤降（近端 vs 基线）/ 新规则未命中；范围为规则集策略（决策树/评分卡不在此列）。"/>
                    {s.report
                        ? <Table rowKey={(r)=>r.type+'_'+r.ruleId} size="middle" bordered
                            dataSource={s.report.items||[]}
                            columns={columns}
                            pagination={false}
                            locale={{emptyText:<Empty description={s.report.checkedRules===0?'该场景无启用规则（或规则集策略）':'体检通过：未发现异常规则'}/>}}
                            footer={s.report.items&&s.report.items.length>0
                                ? <span>共检查 {s.report.checkedRules} 条规则，发现 {s.report.items.length} 项异常</span>
                                : null}/>
                        : <Empty description="设置参数后点击「运行巡检」"/>}
                    {s.report&&s.report.items&&s.report.items.length>0
                        ? <div style={{marginTop:12}}>
                            {s.aiEnabled
                                ? <Button type="primary" ghost icon={<RobotOutlined/>} onClick={this.openAiExplain}>AI 解读</Button>
                                : null}
                          </div>
                        : null}
                </Card>
                {s.aiExplain
                    ? <AiExplainModal open={s.aiExplain.open} url={s.aiExplain.url} body={s.aiExplain.body}
                        title="AI 体检解读"
                        onClose={()=>this.setState({aiExplain:null})}/>
                    : null}
            </div>
        );
    }
}

export default withParams(withOutletCtx(RulesHealthCheck));
