import React,{Component} from 'react';
import {Row,Col,Input,Button,Card,InputNumber,Table,Empty,Tag,Alert,message,Tooltip,Checkbox} from 'antd';
import {DashboardOutlined,RobotOutlined,QuestionCircleOutlined} from '@ant-design/icons';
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
                const watchList=(data.data.list||[]).map(f=>({
                    kind:'FEATURE',name:f.featureName,type:'FEATURE',
                    label:f.featureName+'（'+(f.label||'特征')+'）'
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
        if(!this.props.scenarioId){ message.warning('请先在报表页选择场景'); return; }
        const items=s.watchList.filter(x=>x.selected)
            .map(x=>({kind:x.kind,name:x.name}));
        if(items.length===0){ message.warning('请至少勾选一个监控项（字段或特征）'); return; }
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
        const columns=[
            {title:'类型',dataIndex:'kind',width:80,
                render:(t)=>t==='FIELD'?<Tag>字段</Tag>:<Tag color="purple">特征</Tag>},
            {title:'名称',dataIndex:'name'},
            {title:'信号',dataIndex:'signal',width:110,
                render:(t)=>{ const color=t==='占比突变'?'orange':(t==='新增高频值'?'purple'
                    :(t==='均值漂移'?'red':'volcano')); return <Tag color={color}>{t}</Tag>; }},
            {title:'值',dataIndex:'value',render:(v)=>v==null?'-':String(v)},
            {title:'近端',dataIndex:'recent',width:90,
                render:(v,r)=>r.recentRate!=null&&r.signal==='占比突变'?String(v):String(v)},
            {title:'基线',dataIndex:'baseline',width:90,render:(v)=>String(v)},
            {title:'建议',dataIndex:'suggestion'}
        ];
        const enumList=s.watchList.filter(x=>x.type==='FIELD');
        const featureList=s.watchList.filter(x=>x.kind==='FEATURE');
        const selectedCount=s.watchList.filter(x=>x.selected).length;
        return (
            <div>
                <Card size="small" title={<span><DashboardOutlined/> 特征分布监控</span>}
                    extra={
                        <span>
                            <span>观察窗(天)：</span>
                            <InputNumber min={1} max={180} size="small" value={s.windowDays} onChange={(v)=>this.handleState('windowDays',v)}/>
                            {' '}<span>近端窗(天)：</span>
                            <InputNumber min={1} max={90} size="small" value={s.recentWindow} onChange={(v)=>this.handleState('recentWindow',v)}/>
                            {' '}<span>漂移阈值：</span>
                            <InputNumber min={0.05} max={1} step={0.05} size="small" value={s.shiftThreshold} onChange={(v)=>this.handleState('shiftThreshold',v)}/>
                            <Tooltip title="占比/相对变化率漂移判定阈值"><QuestionCircleOutlined style={{marginLeft:2}}/></Tooltip>
                            {' '}<span>最小计数：</span>
                            <InputNumber min={0} size="small" value={s.minCount} onChange={(v)=>this.handleState('minCount',v)}/>
                            <Tooltip title="占比突变基线频次与新增值近端频次下限（防小基数误报）"><QuestionCircleOutlined style={{marginLeft:2}}/></Tooltip>
                            {' '}<Button type="primary" size="small" loading={s.loading} onClick={this.runWatch}>运行监控</Button>
                        </span>
                    }>
                    <Alert type="info" showIcon style={{marginBottom:12}}
                        message="四类信号零 Token 引擎侧现算：枚举型 Top 占比突变 / 新增高频值（高基数主形态，批量新设备号/IP 出现即报）；数值型均值漂移 / P95 漂移。监控清单不落库，勾选按场景记忆在本机。"/>
                    <Card type="inner" size="small" title={
                        <span>监控项（已选 {selectedCount}/{s.watchList.length}）
                            <Tooltip title="高基数字段（如 userId/deviceId）建议仅依赖「新增高频值」信号；Top 占比信号更适合低基数字段（如 os/channel）">
                                <QuestionCircleOutlined style={{marginLeft:8}}/>
                            </Tooltip>
                        </span>}
                        style={{marginBottom:12}}>
                        <div style={{maxHeight:200,overflow:'auto'}}>
                            {enumList.length>0
                                ? <div style={{marginBottom:8}}>
                                    <b>字段：</b>
                                    {enumList.map(x=>(
                                        <Checkbox key={x.kind+':'+x.name} checked={x.selected}
                                            onChange={()=>this.toggleItem(x)}
                                            style={{marginLeft:8}}>{x.label}</Checkbox>
                                    ))}
                                  </div>
                                : null}
                            {featureList.length>0
                                ? <div><b>特征：</b>
                                    {featureList.map(x=>(
                                        <Checkbox key={x.kind+':'+x.name} checked={x.selected}
                                            onChange={()=>this.toggleItem(x)}
                                            style={{marginLeft:8}}>{x.label}</Checkbox>
                                    ))}
                                  </div>
                                : null}
                            {s.watchList.length===0?<span style={{color:'#999'}}>暂无候选（等待字段/特征清单加载）</span>:null}
                        </div>
                    </Card>
                    {s.report
                        ? <div>
                            <Table rowKey={(r)=>r.kind+'_'+r.name+'_'+r.signal} size="middle" bordered
                                dataSource={s.report.items||[]}
                                columns={columns} pagination={false}
                                locale={{emptyText:<Empty description={'检查 '+s.report.checked+' 项：未发现分布漂移信号'}/>}}/>
                            {s.report.unavailable&&s.report.unavailable.length>0
                                ? <Alert type="warning" showIcon style={{marginTop:8}}
                                    message={'不可聚合 '+s.report.unavailable.length+' 项：'+s.report.unavailable.join('；')}/>
                                : null}
                            {s.report.items&&s.report.items.length>0
                                ? <div style={{marginTop:12}}>
                                    {s.aiEnabled
                                        ? <Button type="primary" ghost icon={<RobotOutlined/>} onClick={this.openAiExplain}>AI 解读</Button>
                                        : null}
                                  </div>
                                : null}
                          </div>
                        : <Empty description="勾选监控项后点击「运行监控」"/>}
                </Card>
                {s.aiExplain
                    ? <AiExplainModal open={s.aiExplain.open} url={s.aiExplain.url} body={s.aiExplain.body}
                        title="AI 分布解读"
                        onClose={()=>this.setState({aiExplain:null})}/>
                    : null}
            </div>
        );
    }
}

export default withParams(withOutletCtx(DistributionWatch));
