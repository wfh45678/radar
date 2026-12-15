import React,{Component} from 'react';
import {Row,Col,Input,Button,Card,Select,InputNumber,Cascader,Tag,Tooltip,message,Spin} from 'antd';
import {SaveOutlined,ArrowLeftOutlined,HistoryOutlined,PlusOutlined,DeleteOutlined,QuestionCircleOutlined} from "@ant-design/icons";
import {withParams} from '../utils/routerUtil';
import {withTranslation} from 'react-i18next';
import { Link } from 'react-router';
import {FetchUtil} from '../utils/fetchUtil';
import {strategyTypeOf} from './strategyTypes';
import DefinitionHistoryModal from './DefinitionHistoryModal';

// 显示名经 i18n：渲染点用 t('strategy:table.decision.' + d.value)（label 静态常量无法响应 languageChanged）
const DECISIONS = [{value:'pass'},{value:'review'},{value:'reject'}];
const ROW_OPERATORS = ['Less','Less_Equal','Greater','Greater_Equal','Equal','NotEqual','Contains','StartsWith','EndsWith','InList','NotInList','IsNull','IsNotNull'];

/**
 * 决策表编辑器（v5.1）：编辑策略 DEFINITION JSON（rows 条件矩阵，行优先首中直出决策，
 * 无命中走缺省决策），保存 PUT /strategy/；执行由后端 DecisionTableExecutor 解释。
 * definition 结构见后端 DecisionTableExecutor javadoc。
 */
class DecisionTableEditor extends Component{

    constructor(props){
        super(props);
        this.state={
            loading:true,
            saving:false,
            strategy:null,
            defaultDecision:'pass',
            defaultScore:0,
            rows:[],
            fieldList:[],
            historyOpen:false
        }
    }

    componentDidMount() {
        FetchUtil('/strategy/'+this.props.params.strategyId,'GET','',
            (data) => {
                const strategy=data.data.strategy;
                const definition=strategy.definition||{};
                this.setState({
                    strategy:strategy,
                    defaultDecision:definition.defaultDecision||'pass',
                    defaultScore:definition.defaultScore===undefined?0:definition.defaultScore,
                    rows:definition.rows||[],
                    loading:false
                });
            });
        FetchUtil('/feature/columns/'+this.props.params.id,'GET','',
            (data) => {
                this.setState({fieldList:data.data.list});
            });
    }

    updateState=(key,value)=>{
        this.setState({[key]:value});
    }

    addRow=()=>{
        const { t } = this.props;
        const rows=[...this.state.rows];
        rows.push({label:t('strategy:table.row.defaultLabel', {n: rows.length+1}),conditions:[{column:'',operator:'Greater',value:''}],decision:'review',score:50,reason:''});
        this.setState({rows});
    }

    removeRow=(ri)=>{
        const rows=[...this.state.rows];
        rows.splice(ri,1);
        this.setState({rows});
    }

    updateRow=(ri,key,value)=>{
        const rows=[...this.state.rows];
        rows[ri]={...rows[ri],[key]:value};
        this.setState({rows});
    }

    addCondition=(ri)=>{
        const rows=[...this.state.rows];
        rows[ri]={...rows[ri],conditions:[...(rows[ri].conditions||[]),{column:'',operator:'Greater',value:''}]};
        this.setState({rows});
    }

    removeCondition=(ri,ci)=>{
        const rows=[...this.state.rows];
        const conditions=[...(rows[ri].conditions||[])];
        conditions.splice(ci,1);
        rows[ri]={...rows[ri],conditions};
        this.setState({rows});
    }

    updateCondition=(ri,ci,key,value)=>{
        const rows=[...this.state.rows];
        const conditions=[...(rows[ri].conditions||[])];
        conditions[ci]={...conditions[ci],[key]:value};
        rows[ri]={...rows[ri],conditions};
        this.setState({rows});
    }

    validate=()=>{
        const { t } = this.props;
        const rows=this.state.rows;
        if(rows.length===0){ return t('strategy:table.validate.empty'); }
        for(let ri=0;ri<rows.length;ri++){
            const row=rows[ri];
            if(!row.conditions||row.conditions.length===0){ return t('strategy:table.validate.noCondition', {name: row.label||ri+1}); }
            for(let ci=0;ci<row.conditions.length;ci++){
                const c=row.conditions[ci];
                if(!c.column){ return t('strategy:table.validate.noColumn', {name: row.label||ri+1, n: ci+1}); }
            }
        }
        return null;
    }

    handleSubmit=()=>{
        const { t } = this.props;
        const error=this.validate();
        if(error){
            message.warning(error);
            return;
        }
        const strategy=this.state.strategy;
        const definition={
            defaultDecision:this.state.defaultDecision,
            defaultScore:Number(this.state.defaultScore)||0,
            rows:this.state.rows.map(r=>({
                label:r.label,
                conditions:(r.conditions||[]).map(c=>({
                    column:c.column,
                    operator:c.operator,
                    value:String(c.value)
                })),
                decision:r.decision,
                score:Number(r.score)||0,
                reason:r.reason
            }))
        };
        const param={
            id:strategy.id,
            scenarioId:strategy.scenarioId,
            strategyName:strategy.strategyName,
            label:strategy.label,
            comment:strategy.comment,
            bottom:'0',
            median:strategy.median,
            high:strategy.high,
            type:strategy.type,
            status:strategy.status,
            definition:definition
        };
        this.setState({saving:true});
        FetchUtil('/strategy/','PUT',JSON.stringify(param),
            (data) => {
                this.setState({saving:false});
                if(data.success){
                    message.success(t('strategy:table.msg.saved'));
                }else{
                    message.error(data.msg);
                }
            });
    }

    displayRender=(labels)=>{
        return labels.join('.');
    }

    render(){
        const { t } = this.props;
        if(this.state.loading){
            return (
                <div className="ant-layout-content" style={{textAlign:'center',paddingTop:80}}>
                    <Spin size="large"/>
                </div>
            );
        }
        const typeInfo=strategyTypeOf(this.state.strategy?this.state.strategy.type:null);
        const decisionOptions=DECISIONS.map(d=>({label:t('strategy:table.decision.'+d.value),value:d.value}));
        return (
            <div className="ant-layout-content">
                <div id="header">
                    <Link to={'/strategyList/'+this.props.params.id}><ArrowLeftOutlined /> {t('strategy:table.back')}</Link>
                    <Tag color={typeInfo.color} style={{marginLeft:12}}>{t('strategy:type.'+typeInfo.value)}</Tag>
                    <span style={{fontSize:18,fontWeight:'bold',marginLeft:8}}>{this.state.strategy.strategyName}</span>
                    <Tooltip title={<span>{t('strategy:table.tip.flow')}</span>}>
                        <QuestionCircleOutlined style={{marginLeft:8,color:'var(--muted)'}}/>
                    </Tooltip>
                    <span style={{float:'right'}}>
                        <Button icon={<HistoryOutlined/>} onClick={()=>this.setState({historyOpen:true})}>{t('strategy:table.btn.history')}</Button>
                        <Button type="primary" icon={<SaveOutlined/>} loading={this.state.saving} onClick={this.handleSubmit} style={{marginLeft:8}}>{t('strategy:table.btn.save')}</Button>
                    </span>
                </div>

                {this.state.historyOpen
                    ? <DefinitionHistoryModal strategyId={this.props.params.strategyId}
                        open={this.state.historyOpen} onClose={()=>this.setState({historyOpen:false})}/>
                    : null}

                <Spin size="large" spinning={this.state.loading}>
                    <Card size="small" title={t('strategy:table.default.title')} style={{marginBottom:12}}>
                        <span style={{marginRight:4}}>{t('strategy:table.default.decision')}</span>
                        <Select style={{width:160}} value={this.state.defaultDecision}
                            onChange={(v)=>this.updateState('defaultDecision',v)}
                            options={decisionOptions}/>
                        <span style={{margin:'0 4px 0 16px'}}>{t('strategy:table.default.score')}</span>
                        <InputNumber value={this.state.defaultScore} onChange={(v)=>this.updateState('defaultScore',v)}/>
                    </Card>

                    {this.state.rows.map((row,ri)=>(
                        <Card size="small"
                            title={t('strategy:table.row.title', {n: ri+1, name: row.label||t('strategy:table.row.unnamed')})}
                            extra={<a onClick={()=>this.removeRow(ri)}><DeleteOutlined /> {t('strategy:table.row.delete')}</a>}
                            style={{marginBottom:12}} key={ri}>
                            <Row style={{marginBottom:8}}>
                                <Col span={6}><span style={{marginRight:4}}>{t('strategy:table.row.name')}</span>
                                    <Input style={{width:'70%'}} value={row.label}
                                        onChange={(e)=>this.updateRow(ri,'label',e.target.value)}/></Col>
                                <Col span={5}><span style={{marginRight:4}}>{t('strategy:table.row.decision')}</span>
                                    <Select style={{width:'65%'}} value={row.decision||'review'}
                                        onChange={(v)=>this.updateRow(ri,'decision',v)} options={decisionOptions}/></Col>
                                <Col span={5}><span style={{marginRight:4}}>{t('strategy:table.row.score')}</span>
                                    <InputNumber value={row.score} onChange={(v)=>this.updateRow(ri,'score',v)}/></Col>
                                <Col span={8}><span style={{marginRight:4}}>{t('strategy:table.row.reason')}</span>
                                    <Input style={{width:'80%'}} value={row.reason}
                                        onChange={(e)=>this.updateRow(ri,'reason',e.target.value)} placeholder={t('strategy:table.row.reasonPlaceholder')}/></Col>
                            </Row>
                            <div style={{marginBottom:8}}>
                                <span style={{marginRight:8}}>{t('strategy:table.row.conditions')}</span>
                                <Button size="small" icon={<PlusOutlined />} onClick={()=>this.addCondition(ri)}>{t('strategy:table.row.addCondition')}</Button>
                            </div>
                            {(row.conditions||[]).map((c,ci)=>(
                                <Row key={ci} style={{marginBottom:6}}>
                                    <Col span={10} offset={1}>
                                        <Cascader style={{width:'95%'}} options={this.state.fieldList}
                                            allowClear={false}
                                            value={c.column?c.column.split('.'):[]}
                                            displayRender={this.displayRender}
                                            onChange={(v)=>this.updateCondition(ri,ci,'column',v.join('.'))}
                                            placeholder={t('strategy:table.row.columnPlaceholder')}/>
                                    </Col>
                                    <Col span={5}>
                                        <Select style={{width:'95%'}} value={c.operator}
                                            onChange={(v)=>this.updateCondition(ri,ci,'operator',v)}
                                            options={ROW_OPERATORS.map(op=>({label:op,value:op}))}/>
                                    </Col>
                                    <Col span={6}>
                                        <Input value={c.value} onChange={(e)=>this.updateCondition(ri,ci,'value',e.target.value)} placeholder={t('strategy:table.row.valuePlaceholder')}/>
                                    </Col>
                                    <Col span={2}><a onClick={()=>this.removeCondition(ri,ci)}><DeleteOutlined /> {t('strategy:table.row.deleteCondition')}</a></Col>
                                </Row>
                            ))}
                        </Card>
                    ))}

                    <Button type="dashed" block icon={<PlusOutlined />} onClick={this.addRow}>{t('strategy:table.row.add')}</Button>
                </Spin>
            </div>
        );
    }
}

// HOC 顺序（全站范式）：withTranslation 包最内层，业务 HOC（withParams 等）在外
export default withParams(withTranslation()(DecisionTableEditor));
