import React,{Component} from 'react';
import {Row,Col,Input,Button,Card,Select,InputNumber,Cascader,Tag,Tooltip,message,Spin} from 'antd';
import {SaveOutlined,ArrowLeftOutlined,HistoryOutlined,QuestionCircleOutlined} from '@ant-design/icons';
import {withParams} from '../utils/routerUtil';
import {withTranslation} from 'react-i18next';
import { Link } from 'react-router';
import {FetchUtil} from '../utils/fetchUtil';
import {strategyTypeOf} from './strategyTypes';
import DefinitionHistoryModal from './DefinitionHistoryModal';

// 显示名经 i18n：渲染点用 t('strategy:listMatch.decision.' + d.value)（label 静态常量无法响应 languageChanged）
const DECISIONS = [{value:'pass'},{value:'review'},{value:'reject'}];

/**
 * 名单匹配编辑器（v5.1）：编辑策略 DEFINITION JSON（dataList/matchField/hitDecision/hitScore/hitReason），
 * 保存 PUT /strategy/；执行由后端 ListMatchExecutor 解释（命中直出决策，未命中放行）。
 */
class ListMatchEditor extends Component{

    constructor(props){
        super(props);
        const { t } = this.props;
        this.state={
            loading:true,
            saving:false,
            strategy:null,
            definition:{
                dataList:'',
                matchField:'',
                hitDecision:'reject',
                hitScore:100,
                hitReason:t('strategy:listMatch.defaultHitReason')
            },
            fieldList:[],
            dataList:[],
            historyOpen:false
        }
    }

    componentDidMount() {
        const { t } = this.props;
        FetchUtil('/strategy/'+this.props.params.strategyId,'GET','',
            (data) => {
                const strategy=data.data.strategy;
                const definition=strategy.definition||{};
                this.setState({
                    strategy:strategy,
                    definition:{
                        dataList:definition.dataList||'',
                        matchField:definition.matchField||'',
                        hitDecision:definition.hitDecision||'reject',
                        hitScore:definition.hitScore===undefined?100:definition.hitScore,
                        hitReason:definition.hitReason||t('strategy:listMatch.defaultHitReason'),
                        missDecision:definition.missDecision||'pass'
                    },
                    loading:false
                });
            });
        FetchUtil('/feature/columns/'+this.props.params.id,'GET','',
            (data) => {
                this.setState({fieldList:data.data.list});
            });
        FetchUtil('/datalist/list/'+this.props.params.id,'GET','',
            (data) => {
                this.setState({dataList:data.data.list||[]});
            });
    }

    updateField=(key,value)=>{
        const definition={...this.state.definition};
        definition[key]=value;
        this.setState({definition});
    }

    validate=()=>{
        const { t } = this.props;
        const d=this.state.definition;
        if(!d.dataList){ return t('strategy:listMatch.validate.dataList'); }
        if(!d.matchField){ return t('strategy:listMatch.validate.matchField'); }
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
            definition:this.state.definition
        };
        this.setState({saving:true});
        FetchUtil('/strategy/','PUT',JSON.stringify(param),
            (data) => {
                this.setState({saving:false});
                if(data.success){
                    message.success(t('strategy:listMatch.msg.saved'));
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
        const decisionOptions=DECISIONS.map(d=>({label:t('strategy:listMatch.decision.'+d.value),value:d.value}));
        const d=this.state.definition;
        return (
            <div className="ant-layout-content">
                <div id="header">
                    <Link to={'/strategyList/'+this.props.params.id}><ArrowLeftOutlined /> {t('strategy:listMatch.back')}</Link>
                    <Tag color={typeInfo.color} style={{marginLeft:12}}>{t('strategy:type.'+typeInfo.value)}</Tag>
                    <span style={{fontSize:18,fontWeight:'bold',marginLeft:8}}>{this.state.strategy.strategyName}</span>
                    <Tooltip title={<span>{t('strategy:listMatch.tip.flow')}</span>}>
                        <QuestionCircleOutlined style={{marginLeft:8,color:'var(--muted)'}}/>
                    </Tooltip>
                    <span style={{float:'right'}}>
                        <Button icon={<HistoryOutlined/>} onClick={()=>this.setState({historyOpen:true})}>{t('strategy:listMatch.btn.history')}</Button>
                        <Button type="primary" icon={<SaveOutlined/>} loading={this.state.saving} onClick={this.handleSubmit} style={{marginLeft:8}}>{t('strategy:listMatch.btn.save')}</Button>
                    </span>
                </div>

                {this.state.historyOpen
                    ? <DefinitionHistoryModal strategyId={this.props.params.strategyId}
                        open={this.state.historyOpen} onClose={()=>this.setState({historyOpen:false})}/>
                    : null}

                <Spin size="large" spinning={this.state.loading}>
                    <Card size="small" title={t('strategy:listMatch.match.title')} style={{marginBottom:12}}>
                        <Row style={{marginBottom:12}}>
                            <Col span={10}>
                                <span style={{marginRight:4}}>{t('strategy:listMatch.match.dataList')}</span>
                                <Select style={{width:'70%'}} placeholder={t('strategy:listMatch.match.listPlaceholder')}
                                    value={d.dataList||undefined}
                                    onChange={(v)=>this.updateField('dataList',v)}
                                    options={this.state.dataList.map(op=>({label:op.label,value:op.name}))}/>
                            </Col>
                            <Col span={14}>
                                <span style={{marginRight:4}}>{t('strategy:listMatch.match.matchField')}</span>
                                <Cascader style={{width:'70%'}} options={this.state.fieldList}
                                    allowClear={false}
                                    value={d.matchField?d.matchField.split('.'):[]}
                                    displayRender={this.displayRender}
                                    onChange={(v)=>this.updateField('matchField',v.join('.'))}
                                    placeholder={t('strategy:listMatch.match.fieldPlaceholder')}/>
                            </Col>
                        </Row>
                        <Row style={{marginBottom:8}}>
                            <Col span={5}>
                                <span style={{marginRight:4}}>{t('strategy:listMatch.match.hitDecision')}</span>
                                <Select style={{width:'60%'}} value={d.hitDecision}
                                    onChange={(v)=>this.updateField('hitDecision',v)}
                                    options={decisionOptions}/>
                            </Col>
                            <Col span={5}>
                                <span style={{marginRight:4}}>{t('strategy:listMatch.match.hitScore')}</span>
                                <InputNumber value={d.hitScore} onChange={(v)=>this.updateField('hitScore',v)}/>
                            </Col>
                            <Col span={14}>
                                <span style={{marginRight:4}}>{t('strategy:listMatch.match.hitReason')}</span>
                                <Input style={{width:'80%'}} value={d.hitReason}
                                    onChange={(e)=>this.updateField('hitReason',e.target.value)} placeholder={t('strategy:listMatch.match.reasonPlaceholder')}/>
                            </Col>
                        </Row>
                        <span style={{color:'var(--muted)'}}>{t('strategy:listMatch.match.hint')}</span>
                    </Card>
                </Spin>
            </div>
        );
    }
}

// HOC 顺序（全站范式）：withTranslation 包最内层，业务 HOC（withParams 等）在外
export default withParams(withTranslation()(ListMatchEditor));
