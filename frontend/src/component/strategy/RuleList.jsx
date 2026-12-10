import React,{Component} from 'react';
import {withParams} from '../utils/routerUtil';
import {withTranslation} from 'react-i18next';
import {Breadcrumb, Form, Row, Col, Input, Button, Table, Tooltip, Pagination, Select, Popconfirm, message, Spin} from 'antd';
import {RobotOutlined} from '@ant-design/icons';
import CollapseGroup from '../common/CollapseGroup';
import Collapse from '../common/Collapse';
const FormItem = Form.Item;

import Rule from './Rule';
import AiDraftModal from '../ai/AiDraftModal';
import {FetchUtil} from '../utils/fetchUtil';
import {trim} from '../utils/validateUtil';
import {fetchVersion} from '../utils/fetchUtil';
import {normalizeDraftCondition} from '../utils/ruleDraftUtil';

class RuleList extends Component{
    constructor(props){
        super(props);

        this.state={
            label:'',
            status:"1",

            tData:[],
            pageNo:1,
            rowCount:0,

            loading:true,

            model:null,
            fieldList:[],
            dataList:[],

            strategy:null,
            ruleOrder:[],

            aiEnabled:false,
            aiDraftOpen:false,
            expandKey:undefined
        }

        FetchUtil('/scenario/'+this.props.params.id,'GET','',
        	(data) => {
                const model=data.data.model;
                this.setState({
                    model:model
                });
            });
    }

    // 获取表格数据
    fetchTableData=()=>{
        const pageSize=1000;
        this.setState({loading:true});

        var param={};
        param.pageNo=this.state.pageNo;
        param.pageSize=pageSize;
        param.strategyId=this.props.params.strategyId;
        param.label=this.state.label;

        FetchUtil('/rule','POST',JSON.stringify(param),
        	(data) => {
                this.setState({loading:false});
                let ruleOrder=data.data.ruleOrder?data.data.ruleOrder.split(','):[];
                let ruleList=this.getOrderedRules(ruleOrder,data.data.page.list);
                if(data.data.page.list.length>0||ruleOrder.length>ruleList.length){
                    let unOrderedList=data.data.page.list;
                    ruleList=ruleList.concat(unOrderedList);
                    ruleOrder=ruleList.map(x=>x.id+'');
                    this.handleReOrder(ruleOrder);
                }
                this.setState({
                    tData:ruleList,
                    ruleOrder:ruleOrder
                }) 
            });
    }

    selectPage=(page)=>{
        this.setState({
            pageNo:page
        },()=>{this.fetchTableData()});
    }

    handleChange=(e)=>{
        var name = e.target.name;
        var value = e.target.value;
        var state = this.state;
        state[name] = trim(value);
        this.setState(state);
    }

    handleSearch=()=>{
        this.setState({
            pageNo:1
        },()=>{this.fetchTableData()});
    }

    handleAdd=(draft)=>{
        let tData=this.state.tData;

        if(draft){
            // AI 起草填充：追加一条新规则并灌入草稿（与 Rule 表单内 onFill 同款映射）
            tData.push({
                id:0,
                label:draft.label||'',
                initScore:String(draft.initScore==null?'0':draft.initScore),
                baseNum:String(draft.baseNum==null?'0':draft.baseNum),
                operator:draft.operator||'ADD',
                featureName:draft.featureName||'',
                rate:String(draft.rate==null?'100':draft.rate),
                max:String(draft.max==null?'0':draft.max),
                ruleDefinition:draft.ruleDefinition?normalizeDraftCondition(this.state.fieldList,draft.ruleDefinition):null
            });
            this.setState({tData:tData,expandKey:(tData.length-1)+''});
        }
        else{
            tData.push({
                id:0,
                label:'',
                initScore:'0',
                baseNum:'0',
                operator:'NONE',
                featureName:'',
                rate:'100',
                max:'0',
                ruleDefinition:null
            });

            this.setState({
                tData:tData
            })
        }
    }

    handleDelete=(index)=>{
        const { t } = this.props;
        let tData=this.state.tData;
        let id=tData[index].id;
        if(id!=0){
            FetchUtil('/rule/','DELETE','['+id+']',
            	(data) => {
                	if(data.success==true){
                    	message.success(t('strategy:ruleList.msg.deleted'));
                	}
                	else{
                		message.error(t('strategy:ruleList.msg.deleteFailed'));
                	}
                    this.fetchTableData();
                });
        }
        else{
            tData.splice(index,1);
            this.setState({
                tData:tData
            });
        }
    }

    handleSwitch=(rule)=>{
        const { t } = this.props;
        rule.status=(rule.status==0?1:0);

        FetchUtil('/rule/','PUT',JSON.stringify(rule),
            (data) => {
                if(data.success==true){
                    if(rule.status==1){
                        message.success(t('strategy:ruleList.msg.enabled'));
                    }
                    else{
                        message.success(t('strategy:ruleList.msg.disabled'));
                    }
                }
                else{
                    message.error(data.msg);
                }
                this.setState({});
            });
    }

    handleReOrder=(ruleOrder=this.state.ruleOrder,showMessage=false)=>{
        const { t } = this.props;
        let formData = new FormData();
        formData.append("strategyId",this.props.params.strategyId);
        formData.append("ruleOrder",ruleOrder.join(','));
        fetch(fetchVersion+'/strategy/updateOrder',{credentials: 'include',method: 'POST',
            body:formData})
            .then((res) => {
                if(res.ok){
                    return res.json();
                }
                else{
                    Modal.error({
                        title: t('common:error.title'),
                        content: t('common:error.content'),
                    });
                }
            })
            .then((data)=>{
                if(showMessage){
                    message.success(t('strategy:ruleList.msg.sorted'));
                }
            })
            .catch((e) => {
                console.log(e.message);
            });
    }

    getOrderedRules=(ruleOrder,ruleData)=>{
        let resultList=[];
        for(let i=0;i<ruleOrder.length;i++){
            for(let j=0;j<ruleData.length;j++){
                if(ruleOrder[i]==ruleData[j].id){
                    resultList.push(ruleData.splice(j,1)[0]);
                    break;
                }
            }
        }
        return resultList;
    }

    handleDrag=(ruleId,pos)=>{
        let ruleOrder=this.state.ruleOrder;
        let ruleList=this.state.tData;

        let index=ruleOrder.indexOf(ruleId+'');
        if(index==pos){
            return;
        }
        let order=ruleOrder.splice(index,1);
        let rule=ruleList.splice(index,1);
        ruleOrder.splice(pos,0,order[0]);
        ruleList.splice(pos,0,rule[0]);
        this.state.ruleOrder=ruleOrder;
        this.state.tData=ruleList;

        this.setState({
        });

        // let moveY=0;
        // if(distance>=0){
        //     moveY=Math.floor(distance/48);
        // }
        // else{
        //     moveY=Math.ceil(distance/48);
        // }
        // if(moveY==0){return;}
        // if(moveY<0){
        //     let order=ruleOrder.splice(index,1);
        //     let rule=ruleList.splice(index,1);
        //     ruleOrder.splice(index+moveY,0,order[0]);
        //     ruleList.splice(index+moveY,0,rule[0]);
        //     this.setState({
        //         ruleOrder:ruleOrder,
        //         tData:ruleList
        //     });
        // }
        // else{
        //     let order=ruleOrder.splice(index,1);
        //     let rule=ruleList.splice(index,1);
        //     ruleOrder.splice(index+moveY,0,order[0]);
        //     ruleList.splice(index+moveY,0,rule[0]);
        //     this.setState({
        //         ruleOrder:ruleOrder,
        //         tData:ruleList
        //     });
        // }
    }

    componentDidMount() {
        this.fetchTableData();
        FetchUtil('/feature/columns/'+this.props.params.id,'GET','',
        	(data) => {
                this.setState({
                    fieldList:data.data.list
                });
            });
        FetchUtil('/datalist/list/'+this.props.params.id,'GET','',
        	(data) => {
                this.setState({
                    dataList:data.data.list
                });
            });
        // v6.1：AI 起草入口降级判定（未配置 AI 时工具栏按钮不渲染，与 Rule 表单内入口同判定）
        FetchUtil('/ai/config/status','GET','',
            (data)=>{ this.setState({aiEnabled:data.data.enabled===true}); });
    }

    render(){
        const { t } = this.props;
        return (
                <div className="ant-layout-content">
                    <div id="header">
                        <Form layout="inline">
                            <FormItem label={t('strategy:ruleList.form.label')}>
                                <Input value={this.state.label} name="label" id="blue" onChange={this.handleChange}/>
                            </FormItem>
                            {' '}
                            <Button type="primary" onClick={this.handleAdd}>{t('strategy:ruleList.toolbar.add')}</Button>
                            {this.state.aiEnabled
                                ? <Button ghost type="primary" icon={<RobotOutlined/>} style={{marginLeft:8}}
                                    onClick={()=>this.setState({aiDraftOpen:true})}>{t('strategy:ruleList.toolbar.aiDraft')}</Button>
                                : null}
                        </Form>
                    </div>

                    <Spin size="large" spinning={this.state.loading}>
                    <CollapseGroup handleDrag={this.handleDrag} handleReOrder={this.handleReOrder} draggable={!this.state.label} activeKey={this.state.expandKey}>
                    {this.state.tData.filter((info,index)=>{
                        if(this.state.label){
                            var reg = new RegExp('('+ this.state.label+')','gi');
                            return reg.test(info.label);
                        }else {
                            return  true;
                        }
                    }).map((info,index)=>{
                        return (<Collapse ruleId={info.id} ruleOrder={this.state.ruleOrder} switcher={info.status=='1'} scenarioId={this.props.params.id} strategyId={this.props.params.strategyId} type="calendar" onSwitch={this.handleSwitch.bind(this,info)} key={info.id?info.id:index} title={info.label?info.label:t('strategy:ruleList.newTitle')}>
                            <Rule rule={info} scenarioId={this.props.params.id} strategyId={this.props.params.strategyId} fieldList={this.state.fieldList} dataList={this.state.dataList} reload={this.fetchTableData} delete={this.handleDelete.bind(this,index)}/>
                        </Collapse>);
                    })
                    }

                    </CollapseGroup>
                    </Spin>

                    {this.state.aiDraftOpen
                        ? <AiDraftModal open={this.state.aiDraftOpen} scenarioId={this.props.params.id}
                            onClose={()=>this.setState({aiDraftOpen:false})}
                            onFill={(draft)=>{ this.handleAdd(draft); }}/>
                        : null}

                    {/*
                    <div>
                        <div style={{display:"none",width:"100%",marginTop:16,height:40}}>
                            <div style={{float:"right"}}>
                            <Pagination onChange={this.selectPage} defaultCurrent={this.state.pageNo} total={this.state.rowCount} />
                            </div>
                        </div>                   
                    </div>
                    */}
                </div>
        );
    }
}

// HOC 顺序（全站范式）：withTranslation 包最内层，业务 HOC（withParams 等）在外
export default withParams(withTranslation()(RuleList));
