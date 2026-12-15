import React from 'react';
import {Breadcrumb,Form,Row,Col,Input,Button,Table,Tooltip,Pagination,Select,Popconfirm,message,Switch,Tag} from 'antd';
import {withParams} from '../utils/routerUtil';
import {withTranslation} from 'react-i18next';
import { Link } from 'react-router';
const FormItem = Form.Item;

import {FetchUtil} from '../utils/fetchUtil';
import {trim} from '../utils/validateUtil';
import {strategyTypeOf} from './strategyTypes';

import AddStrategy from './modal/AddStrategy';
import EditStrategy from './modal/EditStrategy';

class Strategy extends React.Component{
    constructor(props){
        super(props);

        this.state={
        	name:'',
        	label:'',

            tData:[],
            pageNo:1,
            rowCount:0,

            loading:true,

            model:null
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
        param.scenarioId=this.props.params.id;
        param.name=this.state.name;
        param.label=this.state.label;

        FetchUtil('/strategy','POST',JSON.stringify(param),
        	(data) => {
                this.setState({loading:false});
                this.setState({
                    tData:data.data.page.list,
                    pageNo:data.data.page.pageNum,
                    rowCount:data.data.page.rowCount
                });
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

    componentDidMount() {
        this.fetchTableData();
    }

    deleteStrategy=(id)=>{
        const { t } = this.props;
        FetchUtil('/strategy/','DELETE','['+id+']',
        	(data) => {
                message.info(t('strategy:strategyList.msg.deleted'));
                this.fetchTableData();
            });
    }

    handleCopy=(id)=>{
        const { t } = this.props;
        FetchUtil('/strategy/copy','POST',id,
            (data) => {
                message.info(t('strategy:strategyList.msg.copied'));
                this.fetchTableData();
            });
    }
    changeStatus=(id, checked)=>{
        const { t } = this.props;
        console.log(`switch to ${id}, ${checked}`);
        if (checked) {
            FetchUtil('/strategy/enable/' + id, 'POST','',
                (data) => {
                    message.info(t('strategy:strategyList.msg.enabled'));
                });
        } else {
            FetchUtil('/strategy/disable/' + id, 'POST','',
                (data) => {
                    message.info(t('strategy:strategyList.msg.disabled'));
                });
        }
    }
    render(){
        const { t } = this.props;
        /*定义表格列*/
        const columns = [
        {
            title: t('strategy:strategyList.col.index'),
            dataIndex: 'id',
            render:(v,r,i)=>{
                return i+1;
            }
        },
        {
            title: t('strategy:strategyList.col.name'),
            dataIndex: 'label'
        },{
            title: t('strategy:strategyList.col.type'),
            dataIndex: 'type',
            render: (v) => {
                const x = strategyTypeOf(v);
                return <Tag color={x.color}>{t('strategy:type.'+x.value)}</Tag>;
            }
        },{
            title: t('strategy:strategyList.col.comment'),
            dataIndex: 'comment'
        },{
            title: t('strategy:strategyList.col.median'),
            dataIndex: 'median'
        },{
            title: t('strategy:strategyList.col.high'),
            dataIndex: 'high'
        },{
            title: t('strategy:strategyList.col.action'),
            dataIndex: 'handle',
            render:
                (v,r,i) => {
                    return(
                    <span>
                        <Tooltip title={t('strategy:strategyList.action.copy')}><a onClick={this.handleCopy.bind(this,r.id)}>{t('strategy:strategyList.action.copy')}</a></Tooltip>
                        <span className="ant-divider"></span>
                    	<EditStrategy scenarioId={this.props.params.id} row={r} reload={this.fetchTableData}/>
                        <span className="ant-divider"></span>
                    	<Tooltip title={t('strategy:strategyList.action.configTip', {type: t('strategy:type.'+strategyTypeOf(r.type).value)})}>
                            <Link to={"/strategyDetail/"+r.scenarioId+"/"+r.id}>{t('strategy:strategyList.action.config')}</Link>
                        </Tooltip>
                        <span className="ant-divider"></span>
                        <Popconfirm placement="bottomRight" title={t('strategy:strategyList.action.deleteConfirm')} onConfirm={this.deleteStrategy.bind(this,r.id)}>
                            <Tooltip title={t('strategy:strategyList.action.delete')}><a style={{color:'var(--danger)'}}>{t('strategy:strategyList.action.delete')}</a></Tooltip>
                        </Popconfirm>
                        <span className="ant-divider"></span>
                        <Switch checkedChildren={t('strategy:strategyList.switch.on')} unCheckedChildren={t('strategy:strategyList.switch.off')}  checked={r.status > 0} onChange={this.changeStatus.bind(this, r.id)} />
                    </span>
                );
                }
        }];

        return (
            <div className="ant-layout-content">
                <div id="header">
                    <Form layout="inline">
                        <FormItem label={t('strategy:strategyList.form.label')}>
                            <Input value={this.state.name} name="name" id="blue" onChange={this.handleChange}/>
                        </FormItem>
                        {' '}
                        <AddStrategy scenarioId={this.props.params.id} reload={this.fetchTableData} />
                    </Form>
                </div>

                <div id="table">
                    <Table
                        dataSource={this.state.tData.filter((item,index,array)=>{
                            var reg = new RegExp('('+ this.state.name+')','gi');
                            if(this.state.name){
                                return (reg.test(item.label));
                            }else {
                                return true;
                            }
                        })}
                        columns={columns}
                        size="middle"
                        pagination={false}
                        loading={this.state.loading}
                        rowKey={record => record.id}
                    />
                    <div style={{display:"none",width:"100%",marginTop:16,height:40}}>
                        <div style={{float:"right"}}>
                        <Pagination onChange={this.selectPage} defaultCurrent={this.state.pageNo} total={this.state.rowCount} />
                        </div>
                    </div>
                </div>
            </div>
        );
    }
}

// HOC 顺序（全站范式）：withTranslation 包最内层，业务 HOC（withParams 等）在外
export default withParams(withTranslation()(Strategy));
