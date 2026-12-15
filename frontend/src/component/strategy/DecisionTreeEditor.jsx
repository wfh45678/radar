import React,{Component} from 'react';
import {Row,Col,Input,Button,Card,Tooltip,Select,InputNumber,Tag,Popconfirm,message,Spin,Empty,Divider} from 'antd';
import {PlusOutlined,QuestionCircleOutlined,DeleteOutlined,SaveOutlined,ArrowLeftOutlined,ApartmentOutlined,HistoryOutlined} from '@ant-design/icons';
import {withParams} from '../utils/routerUtil';
import {withTranslation} from 'react-i18next';
import { Link } from 'react-router';
import {FetchUtil} from '../utils/fetchUtil';
import {strategyTypeOf} from './strategyTypes';
import {validateRules} from '../utils/groovyUtil';
import ComplexCondition from '../common/ComplexCondition';
import DefinitionHistoryModal from './DefinitionHistoryModal';
import TreeCanvas from './TreeCanvas';

// 显示名经 i18n：渲染点用 t('strategy:tree.decision.' + d.value)（label 静态常量无法响应 languageChanged）
const DECISIONS = [
    {value:'pass', color:'green'},
    {value:'review', color:'orange'},
    {value:'reject', color:'red'}
];

/**
 * 决策树编辑器（v4.0；v5.5 左侧升级为可视化画布）：编辑策略 DEFINITION JSON
 * （rootId + nodes 扁平节点表），保存 PUT /strategy/；执行由后端 DecisionTreeExecutor
 * 解释（叶节点直出决策）。
 *
 * 布局：左侧 TreeCanvas 画布（二叉树自动布局 + 是/否连线 + 平移缩放，点击选中），
 * 右侧选中节点编辑面板；条件编辑复用 ComplexCondition/SimpleCondition 条件树组件
 * （与规则编辑器同源）。
 */
class DecisionTreeEditor extends Component{

    constructor(props){
        super(props);

        this.state={
            loading:true,
            saving:false,

            strategy:null,
            rootId:null,
            nodes:[],          // 扁平节点表：CONDITION {id,type,label,condition,trueChild,falseChild} / LEAF {id,type,label,decision,score,reason}
            selectedId:null,

            fieldList:[],
            dataList:[],

            historyOpen:false  // 定义变更历史弹窗
        }
    }

    componentDidMount() {
        FetchUtil('/strategy/'+this.props.params.strategyId,'GET','',
            (data) => {
                const strategy=data.data.strategy;
                const definition=strategy.definition||{};
                this.setState({
                    strategy:strategy,
                    rootId:definition.rootId||null,
                    nodes:definition.nodes||[],
                    loading:false
                });
            });
        FetchUtil('/feature/columns/'+this.props.params.id,'GET','',
            (data) => {
                this.setState({
                    fieldList:data.data.list
                });
            });
        FetchUtil('/datalist/list/'+this.props.params.id,'GET','',
            (data) => {
                this.setState({
                    dataList:data.data.list||[]
                });
            });
    }

    // ===== 节点增删改 =====
    genId=()=>{
        let id='n'+Date.now();
        while(this.state.nodes.some(n=>n.id===id)){ id+='x'; }
        return id;
    }

    addNode=(type)=>{
        const node=type==='LEAF'
            ? {id:this.genId(),type:'LEAF',label:'',decision:'pass',score:0,reason:''}
            : {id:this.genId(),type:'CONDITION',label:'',condition:null,trueChild:'',falseChild:''};
        this.setState({nodes:this.state.nodes.concat([node]),selectedId:node.id});
    }

    // 将新节点挂接到选中节点的空分支
    addChildToSelected=(type)=>{
        const { t } = this.props;
        const selected=this.state.nodes.find(n=>n.id===this.state.selectedId);
        if(!selected||selected.type!=='CONDITION'){
            message.warning(t('strategy:tree.msg.selectParent'));
            return;
        }
        const branch=!selected.trueChild?'trueChild':(!selected.falseChild?'falseChild':null);
        if(!branch){
            message.warning(t('strategy:tree.msg.branchFull'));
            return;
        }
        const node=type==='LEAF'
            ? {id:this.genId(),type:'LEAF',label:'',decision:'pass',score:0,reason:''}
            : {id:this.genId(),type:'CONDITION',label:'',condition:null,trueChild:'',falseChild:''};
        this.setState({
            nodes:this.state.nodes.concat([node]).map(n=>{
                if(n.id===selected.id){ n[branch]=node.id; }
                return n;
            }),
            selectedId:node.id
        });
    }

    removeNode=(id)=>{
        // 清除父节点对该节点的引用与根引用
        const nodes=this.state.nodes
            .filter(n=>n.id!==id)
            .map(n=>{
                if(n.trueChild===id){ n.trueChild=''; }
                if(n.falseChild===id){ n.falseChild=''; }
                return n;
            });
        const rootId=this.state.rootId===id?null:this.state.rootId;
        this.setState({nodes:nodes,rootId:rootId,selectedId:null});
    }

    updateNode=(id,key,value)=>{
        const nodes=this.state.nodes.map(n=>{
            if(n.id===id){ n[key]=value; }
            return n;
        });
        this.setState({nodes:nodes});
    }

    handleChangeCondition=(condition)=>{
        this.updateNode(this.state.selectedId,'condition',condition);
    }

    // ===== 结构工具 =====
    findParent=(id)=>{
        return this.state.nodes.find(n=>n.trueChild===id||n.falseChild===id)||null;
    }

    nodeById=(id)=>{
        return this.state.nodes.find(n=>n.id===id)||null;
    }

    // ===== 校验与保存 =====
    validate=()=>{
        const { t } = this.props;
        const nodes=this.state.nodes;
        if(nodes.length===0){ return t('strategy:tree.validate.empty'); }
        if(!this.state.rootId||!this.nodeById(this.state.rootId)){ return t('strategy:tree.validate.noRoot'); }
        if(!nodes.some(n=>n.type==='LEAF')){ return t('strategy:tree.validate.noLeaf'); }
        for(const n of nodes){
            if(n.type==='CONDITION'){
                if(!n.condition||!validateRules(n.condition)){ return t('strategy:tree.validate.conditionIncomplete', {name: n.label||n.id}); }
                if(!n.trueChild||!this.nodeById(n.trueChild)){ return t('strategy:tree.validate.missingTrue', {name: n.label||n.id}); }
                if(!n.falseChild||!this.nodeById(n.falseChild)){ return t('strategy:tree.validate.missingFalse', {name: n.label||n.id}); }
            }else{
                if(DECISIONS.every(d=>d.value!==n.decision)){ return t('strategy:tree.validate.invalidDecision', {name: n.label||n.id}); }
            }
        }
        // 无环 + 全部可达（从根递归走查，"是/否"分支均遍历；visited 同时作环防护）
        const visited=new Set();
        let cycle=false;
        const walkCheck=(n)=>{
            if(!n){ return; }
            if(visited.has(n.id)){ cycle=true; return; }
            visited.add(n.id);
            if(n.type==='CONDITION'){
                walkCheck(this.nodeById(n.trueChild));
                walkCheck(this.nodeById(n.falseChild));
            }
        };
        walkCheck(this.nodeById(this.state.rootId));
        if(cycle){ return t('strategy:tree.validate.cycle'); }
        const unreachable=nodes.filter(n=>!visited.has(n.id));
        if(unreachable.length>0){
            return t('strategy:tree.validate.unreachable', {names: unreachable.map(n=>n.label||n.id).join(t('strategy:tree.validate.nameSep'))});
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
            rootId:this.state.rootId,
            nodes:this.state.nodes.map(n=>n.type==='LEAF'
                ? {id:n.id,type:'LEAF',label:n.label,decision:n.decision,score:Number(n.score)||0,reason:n.reason}
                : {id:n.id,type:'CONDITION',label:n.label,condition:n.condition,trueChild:n.trueChild,falseChild:n.falseChild})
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
                    message.success(t('strategy:tree.msg.saved'));
                }else{
                    message.error(data.msg);
                }
            });
    }

    // ===== 渲染 =====
    renderNodePanel=()=>{
        const { t } = this.props;
        const node=this.nodeById(this.state.selectedId);
        if(!node){
            return <Empty description={t('strategy:tree.panel.empty')}/>
        }
        const parent=this.findParent(node.id);
        const nodeOptions=this.state.nodes.filter(n=>n.id!==node.id).map(n=>({
            label:t('strategy:tree.panel.nodeOption', {name: n.label||n.id, kind: t(n.type==='LEAF'?'strategy:tree.panel.kindLeaf':'strategy:tree.panel.kindCondition')}),
            value:n.id
        }));
        return (
            <div>
                <Divider plain style={{margin:'4px 0 12px'}}>{node.id}</Divider>
                <Row gutter={8} style={{marginBottom:10}}>
                    <Col span={12}>
                        <Input addonBefore={t('strategy:tree.panel.name')} value={node.label}
                            onChange={(e)=>this.updateNode(node.id,'label',e.target.value)}/>
                    </Col>
                    <Col span={12} style={{textAlign:'right'}}>
                        {this.state.rootId!==node.id
                            ? <Button size="small" onClick={()=>this.setState({rootId:node.id})}>{t('strategy:tree.panel.setRoot')}</Button>
                            : <Tag color="purple">{t('strategy:tree.panel.rootTag')}</Tag>}
                        <Popconfirm title={t('strategy:tree.panel.deleteConfirm')} onConfirm={this.removeNode.bind(this,node.id)}>
                            <Button size="small" danger style={{marginLeft:8}}><DeleteOutlined/></Button>
                        </Popconfirm>
                    </Col>
                </Row>

                {node.type==='CONDITION'?(
                    <div>
                        <Card size="small" title={t('strategy:tree.panel.condition')} style={{marginBottom:10}}>
                            {node.condition
                                ? <ComplexCondition fieldList={this.state.fieldList} dataList={this.state.dataList}
                                    condition={node.condition} changeParentCondition={this.handleChangeCondition} index={0}/>
                                : <Empty description={<span>{t('strategy:tree.panel.noCondition')}</span>}>
                                    <Button type="primary" onClick={()=>{
                                        this.updateNode(node.id,'condition',{class:'PDCT',enabled:true,linking:'All',conditions:[]});
                                    }}>{t('strategy:tree.panel.addCondition')}</Button>
                                </Empty>}
                        </Card>
                        <Row gutter={8}>
                            <Col span={12}>
                                <span>{t('strategy:tree.panel.trueBranch')}</span>
                                <Select style={{width:'60%'}} allowClear placeholder={t('strategy:tree.panel.childPlaceholder')}
                                    value={node.trueChild||undefined}
                                    onChange={(v)=>this.updateNode(node.id,'trueChild',v||'')}
                                    options={nodeOptions}/>
                            </Col>
                            <Col span={12}>
                                <span>{t('strategy:tree.panel.falseBranch')}</span>
                                <Select style={{width:'60%'}} allowClear placeholder={t('strategy:tree.panel.childPlaceholder')}
                                    value={node.falseChild||undefined}
                                    onChange={(v)=>this.updateNode(node.id,'falseChild',v||'')}
                                    options={nodeOptions}/>
                            </Col>
                        </Row>
                        <div style={{marginTop:10}}>
                            <Button size="small" type="dashed" icon={<PlusOutlined/>} onClick={this.addChildToSelected.bind(this,'CONDITION')}>{t('strategy:tree.panel.addConditionChild')}</Button>
                            {' '}<Button size="small" type="dashed" icon={<PlusOutlined/>} onClick={this.addChildToSelected.bind(this,'LEAF')}>{t('strategy:tree.panel.addLeafChild')}</Button>
                        </div>
                    </div>
                ):(
                    <div>
                        <Row gutter={8} style={{marginBottom:10}}>
                            <Col span={12}>
                                <span>{t('strategy:tree.panel.decision')}</span>
                                <Select style={{width:'60%'}} value={node.decision}
                                    onChange={(v)=>this.updateNode(node.id,'decision',v)}
                                    options={DECISIONS.map(d=>({label:t('strategy:tree.decision.'+d.value),value:d.value}))}/>
                            </Col>
                            <Col span={12}>
                                <span>{t('strategy:tree.panel.score')}</span>
                                <InputNumber value={node.score} onChange={(v)=>this.updateNode(node.id,'score',v)}/>
                            </Col>
                        </Row>
                        <Input addonBefore={t('strategy:tree.panel.reason')} value={node.reason}
                            onChange={(e)=>this.updateNode(node.id,'reason',e.target.value)}
                            placeholder={t('strategy:tree.panel.reasonPlaceholder')}/>
                        <div style={{marginTop:10,color:'var(--muted)'}}>
                            {t('strategy:tree.panel.parent', {name: parent?(parent.label||parent.id):t('strategy:tree.panel.orphanParent')})}
                        </div>
                    </div>
                )}
            </div>
        );
    }

    render(){
        const { t } = this.props;
        const typeInfo=strategyTypeOf(this.state.strategy?this.state.strategy.type:null);
        return (
            <div className="ant-layout-content">
                <div id="header">
                    <Row>
                        <Col span={16}>
                            <Link to={"/strategy/"+this.props.params.id}><ArrowLeftOutlined/> {t('strategy:tree.back')}</Link>
                            {' '}<Tag color={typeInfo.color}>{t('strategy:type.DECISION_TREE')}</Tag>
                            <span style={{fontWeight:'bold',fontSize:15}}>{this.state.strategy?this.state.strategy.label:''}</span>
                            <Tooltip placement="right" title={t('strategy:tree.tip.flow')}>
                                <QuestionCircleOutlined style={{fontSize:15,marginLeft:8}}/>
                            </Tooltip>
                        </Col>
                        <Col span={8} style={{textAlign:'right'}}>
                            <Button icon={<HistoryOutlined/>} style={{marginRight:8}}
                                onClick={()=>this.setState({historyOpen:true})}>{t('strategy:tree.btn.history')}</Button>
                            <Button type="primary" icon={<SaveOutlined/>} loading={this.state.saving} onClick={this.handleSubmit}>{t('strategy:tree.btn.save')}</Button>
                        </Col>
                    </Row>
                </div>

                {this.state.historyOpen
                    ? <DefinitionHistoryModal strategyId={this.props.params.strategyId}
                        open={this.state.historyOpen} onClose={()=>this.setState({historyOpen:false})}/>
                    : null}

                <Spin size="large" spinning={this.state.loading}>
                    <Row gutter={[12, 12]}>
                        <Col xs={24} lg={10}>
                            <Card size="small" title={<span><ApartmentOutlined/> {t('strategy:tree.treeTitle')}</span>}
                                extra={
                                    <span>
                                        <Button size="small" type="dashed" icon={<PlusOutlined/>} onClick={this.addNode.bind(this,'CONDITION')}>{t('strategy:tree.addConditionNode')}</Button>
                                        {' '}<Button size="small" type="dashed" icon={<PlusOutlined/>} onClick={this.addNode.bind(this,'LEAF')}>{t('strategy:tree.addLeafNode')}</Button>
                                    </span>
                                }>
                                {this.state.nodes.length>0
                                    ? <TreeCanvas nodes={this.state.nodes} rootId={this.state.rootId}
                                        selectedId={this.state.selectedId}
                                        onSelect={(id)=>this.setState({selectedId:id})}/>
                                    : <Empty description={t('strategy:tree.emptyTree')}/>
                                }
                            </Card>
                        </Col>
                        <Col xs={24} lg={14}>
                            <Card size="small" title={t('strategy:tree.editTitle')}>
                                {this.renderNodePanel()}
                            </Card>
                        </Col>
                    </Row>
                </Spin>
            </div>
        );
    }
}

// HOC 顺序（全站范式）：withTranslation 包最内层，业务 HOC（withParams 等）在外
export default withParams(withTranslation()(DecisionTreeEditor));
