import React from 'react';
import {Breadcrumb,Form,Row,Col,Input,Button,Table,Tooltip,Pagination,Select,Popconfirm,message} from 'antd';
import {withTranslation} from 'react-i18next';
import {withParams} from '../utils/routerUtil';
import { Link } from 'react-router';
const FormItem = Form.Item;

import {FetchUtil} from '../utils/fetchUtil';
import {trim} from '../utils/validateUtil';

import AddDataList from './modal/AddDataList';
import EditDataList from './modal/EditDataList';
import EditDataListMeta from './modal/EditDataListMeta';

class Datalist extends React.Component{
    constructor(props){
        super(props);

        this.state={
		    name:'',
		    label:'',
		    listType:'',
		    status:1,

            tData:[],
            pageNo:1,
            rowCount:0,

            loading:true
        }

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
        param.listType=this.state.listType;
        param.status=this.state.status;

        FetchUtil('/datalist','POST',JSON.stringify(param),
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

    deleteModel=(id)=>{
        const { t } = this.props;
        FetchUtil('/datalist/','DELETE','['+id+']',
            (data) => {
                message.info(t('datalist:list.msg.deleteSuccess'));
                this.fetchTableData();
            });
    }   

    render(){
        const { t } = this.props;
        /*定义表格列*/
        const columns = [
        {
            title: t('datalist:list.column.index'),
            dataIndex: 'id',
            render:(text,r,i)=>{
                return i+1;
            }
        },
        {
            title: t('datalist:list.column.name'),
            dataIndex: 'label'
        }, {
            title: t('datalist:list.column.remark'),
            dataIndex: 'comment'
        },{
            title: t('datalist:list.column.type'),
            dataIndex: 'listType'
        },{
            title: t('datalist:list.column.action'),
            dataIndex: 'handle',
            render: 
                (text,r,i) => {
                    return(
                    <span>
                        <EditDataList scenarioId={this.props.params.id} row={r} reload={this.fetchTableData}/>
                        <span className="ant-divider"></span>
                        <EditDataListMeta scenarioId={this.props.params.id} row={r}/>
                        <span className="ant-divider"></span>
                        <Tooltip title={t('datalist:list.action.manageContentTip')}><Link to={"/datalistRecord/"+this.props.params.id+"/"+r.id}>{t('datalist:list.action.manageContent')}</Link></Tooltip>
                        <span className="ant-divider"></span>
                        <Popconfirm placement="bottomRight" title={t('datalist:list.action.deleteConfirm')} onConfirm={this.deleteModel.bind(this,r.id)}>
                            <Tooltip title={t('datalist:list.action.deleteTip')}><a style={{color:'var(--danger)'}}>{t('datalist:list.action.delete')}</a></Tooltip>
                        </Popconfirm>
                    </span>
                );
                }
        }];

        return (
            <div className="ant-layout-content">
                <div id="header">
                    <Form layout="inline">
                                <FormItem label={t('datalist:list.form.name')}>
                                    <Input value={this.state.name} name="name" id="blue" onChange={this.handleChange}/>
                                </FormItem>
                                {' '}
                                <AddDataList scenarioId={this.props.params.id} reload={this.fetchTableData} />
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

// HOC 顺序（全站范式，T2 照抄）：withTranslation 包最内层，业务 HOC（withParams 等）在外
export default withParams(withTranslation()(Datalist));
