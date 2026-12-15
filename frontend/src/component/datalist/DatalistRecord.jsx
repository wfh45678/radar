import React from 'react';
import {Breadcrumb,Form,Row,Col,Input,Button,Table,Tooltip,Pagination,Select,Popconfirm,message,Modal} from 'antd';
import {withTranslation} from 'react-i18next';
import {withParams} from '../utils/routerUtil';
import { Link } from 'react-router';
const FormItem = Form.Item;

import {FetchUtil} from '../utils/fetchUtil';

import AddDataListRecord from './modal/AddDataListRecord';
import EditDataListRecord from './modal/EditDataListRecord';

class DatalistRecord extends React.Component{
    constructor(props){
        super(props);
        const { t } = this.props;

        this.state={
            tData:[],
            pageNo:1,
            rowCount:0,
            pageSize:30,

            metaList:[],

            loading:true,

        }

        FetchUtil('/datalistmeta/list/'+this.props.params.datalistId,'GET','',
            (data) => {
                if(data.data.list.length==0){
                    Modal.warning({
                        title: t('datalist:recordList.modal.warningTitle'),
                        content: t('datalist:recordList.modal.warningContent'),
                        maskClosable:false,
                        onOk:this.handleRedirect
                      });
                }
                this.setState({
                    metaList:data.data.list
                });
            });

    }

    // 获取表格数据
    fetchTableData=()=>{
        const pageSize=20;
        this.setState({loading:true});

        var param={};
        param.pageNo=this.state.pageNo;
        param.pageSize=pageSize;
        param.dataListId=this.props.params.datalistId;

        FetchUtil('/datalistrecord','POST',JSON.stringify(param),
            (data) => {
                this.setState({
                    loading:false,
                    tData:data.data.page.list,
                    pageNo:data.data.page.pageNum
                });
                if(data.data.page.rowCount > 9990){
                    this.setState({
                        rowCount:9990
                    });
                }else {
                    this.setState({
                        rowCount:data.data.page.rowCount
                    });
                }
            });
    }

    selectPage=(page)=>{
        this.setState({
            pageNo:page
        },()=>{this.fetchTableData()});
    }

    componentDidMount() {
        this.fetchTableData();
    }

    deleteModel=(id)=>{
        const { t } = this.props;
        FetchUtil('/datalistrecord/','DELETE','['+id+']',
            (data) => {
                message.info(t('datalist:recordList.msg.deleteSuccess'));
                this.fetchTableData();
            });
    }

    handleRedirect=()=>{
        window.history.back();
    }

    render(){
        const { t } = this.props;
        /*定义表格列*/
        const columns = [
        {
            title: 'No.',
            dataIndex: 'id',
            render:(text,r,i)=>{
                return i+1;
            }
        },
        {
            title: 'Data Record',
            dataIndex: 'dataRecord'  
        },{
            title: t('datalist:recordList.column.action'),
            dataIndex: 'handle',
            render: 
                (text,r,i) => {
                    return(
                    <span>
                        <EditDataListRecord metaList={this.state.metaList} dataListId={this.props.params.datalistId} row={r} reload={this.fetchTableData}/>
                        <span className="ant-divider"></span>
                        <Popconfirm placement="bottomRight" title={t('datalist:recordList.action.deleteConfirm')} onConfirm={this.deleteModel.bind(this,r.id)}>
                            <Tooltip title={t('datalist:recordList.action.deleteTip')}><a style={{color:'var(--danger)'}}>{t('datalist:recordList.action.delete')}</a></Tooltip>
                        </Popconfirm>
                    </span>
                );
                }
        }];

        return (
            <div className="ant-layout-content">
                <div id="header">
                    <Form layout="inline">
                        <AddDataListRecord metaList={this.state.metaList} dataListId={this.props.params.datalistId} reload={this.fetchTableData} />
                    </Form>                            
                </div>

                <div id="table">
                    <Table 
                        dataSource={this.state.tData} 
                        columns={columns} 
                        size="middle" 
                        pagination={false}
                        loading={this.state.loading}
                        rowKey={record => record.id}
                    />
                    <div style={{width:"100%",marginTop:16,height:40}}>
                        <div style={{float:"right"}}>
                        <Pagination onChange={this.selectPage} defaultCurrent={this.state.pageNo} defaultPageSize={this.state.pageSize} total={this.state.rowCount} />
                        </div>
                    </div>                   
                </div>
            </div>
        );
    }
}

// HOC 顺序（全站范式，T2 照抄）：withTranslation 包最内层，业务 HOC（withParams 等）在外
export default withParams(withTranslation()(DatalistRecord));
