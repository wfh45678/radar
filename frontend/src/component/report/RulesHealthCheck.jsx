import React,{Component} from 'react';
import {Row,Col,Input,Button,Card,InputNumber,Table,Empty,Tag,Alert,message,Tooltip} from 'antd';
import {SafetyCertificateOutlined,RobotOutlined,QuestionCircleOutlined} from '@ant-design/icons';
import {withTranslation,Trans} from 'react-i18next';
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
        const { t } = this.props;
        if(!this.props.scenarioId){ message.warning(t('report:health.selectScenario')); return; }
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
        const { t } = this.props;
        const columns=[
            {title:t('report:health.col.type'),dataIndex:'type',width:110,
                // type 为后端返回的中文分类值（协议兼容）：显示经映射表 i18n，未知值兜底原文
                render:(v)=>{ const key={'僵尸规则':'health.signal.zombie','命中骤降':'health.signal.drop'}[v];
                    const color=v==='僵尸规则'?'orange':(v==='命中骤降'?'red':'purple');
                    return <Tag color={color}>{key?t('report:'+key):v}</Tag>; }},
            {title:t('report:health.col.rule'),dataIndex:'ruleLabel'},
            {title:t('report:health.col.strategy'),dataIndex:'strategyName'},
            {title:t('report:health.col.recentHits'),dataIndex:'recentHits',width:90},
            {title:t('report:health.col.baselineHits'),dataIndex:'baselineHits',width:90},
            {title:t('report:health.col.action'),dataIndex:'suggestion'}
        ];
        return (
            <div>
                <Card size="small" title={<span><SafetyCertificateOutlined/> {t('report:health.title')}</span>}
                    extra={
                        <span>
                            <span>{t('report:health.params.windowDays')}</span>
                            <InputNumber min={1} max={90} size="small" value={s.windowDays} onChange={(v)=>this.handleState('windowDays',v)}/>
                            {' '}<span>{t('report:health.params.recentWindow')}</span>
                            <InputNumber min={1} max={30} size="small" value={s.recentWindow} onChange={(v)=>this.handleState('recentWindow',v)}/>
                            {' '}<span>{t('report:health.params.dropThreshold')}</span>
                            <InputNumber min={0.1} max={1} step={0.1} size="small" value={s.dropRatio} onChange={(v)=>this.handleState('dropRatio',v)}/>
                            <Tooltip title={t('report:health.params.dropTip')}><QuestionCircleOutlined style={{marginLeft:2}}/></Tooltip>
                            {' '}<span>{t('report:health.params.minBaseline')}</span>
                            <InputNumber min={0} size="small" value={s.minBaselineHits} onChange={(v)=>this.handleState('minBaselineHits',v)}/>
                            <Tooltip title={t('report:health.params.minBaselineTip')}><QuestionCircleOutlined style={{marginLeft:2}}/></Tooltip>
                            {' '}<Button type="primary" size="small" loading={s.loading} onClick={this.runCheck}>{t('report:health.params.run')}</Button>
                        </span>
                    }>
                    <Alert type="info" showIcon style={{marginBottom:12}}
                        message={t('report:health.alert')}/>
                    {s.report
                        ? <Table rowKey={(r)=>r.type+'_'+r.ruleId} size="middle" bordered
                            dataSource={s.report.items||[]}
                            columns={columns}
                            pagination={false}
                            locale={{emptyText:<Empty description={s.report.checkedRules===0?t('report:health.emptyNoRules'):t('report:health.emptyPass')}/>}}
                            footer={s.report.items&&s.report.items.length>0
                                ? <span>{t('report:health.footer', {checked:s.report.checkedRules, found:s.report.items.length})}</span>
                                : null}/>
                        : <Empty description={t('report:health.emptyTip')}/>}
                    {s.report&&s.report.items&&s.report.items.length>0
                        ? <div style={{marginTop:12}}>
                            {s.aiEnabled
                                ? <Button type="primary" ghost icon={<RobotOutlined/>} onClick={this.openAiExplain}>{t('report:health.aiBtn')}</Button>
                                : null}
                          </div>
                        : null}
                </Card>
                {s.aiExplain
                    ? <AiExplainModal open={s.aiExplain.open} url={s.aiExplain.url} body={s.aiExplain.body}
                        title={t('report:health.aiTitle')}
                        onClose={()=>this.setState({aiExplain:null})}/>
                    : null}
            </div>
        );
    }
}

// HOC 顺序（全站范式，T2 照抄）：withTranslation 包最内层，业务 HOC（withParams/withOutletCtx 等）在外
export default withParams(withOutletCtx(withTranslation()(RulesHealthCheck)));
