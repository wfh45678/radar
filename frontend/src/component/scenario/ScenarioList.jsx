import React from 'react';
import {Breadcrumb,Form,Input,Table,Tooltip,Pagination,Popconfirm,message,Modal} from 'antd';
import { Link } from 'react-router';
import {withTranslation} from 'react-i18next';
const FormItem = Form.Item;

import AddScenario from './modal/AddScenario';
import EditScenario from './modal/EditScenario';
import StaticField from './modal/StaticField';
import CopyScenario from './modal/CopyScenario';
import ImportScenario from './modal/ImportScenario';
import TemplateLibrary from './modal/TemplateLibrary';

import './Scenario.less';

import {FetchUtil} from '../utils/fetchUtil';
import {trim} from '../utils/validateUtil';

class ScenarioList extends React.Component{
    constructor(props){
        super(props);

        this.state={
            scenarioName:'',
            status:"1",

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
        param.label=this.state.scenarioName;
        //param.status=this.state.status;   默认查询不传递该参数，否则只有单一数据，不完整

        FetchUtil('/scenario','POST',JSON.stringify(param),
            (data)=>{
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

    copyModel=(r)=>{
        const { t } = this.props;
        var param={};
        param.id=r.id;
        param.scenarioName=r.scenarioName;
        param.label=r.label;
        param.entityName=r.entityName;
        param.entryName=r.entryName;
        param.guid=r.guid;
        param.referenceDate=r.referenceDate;
        param.status=r.status;
        FetchUtil('/scenario/copy','POST',JSON.stringify(param),
            (data) => {
                if(data.success){
                    message.success(t('scenario:list.msg.copied'));
                }
                else{
                    message.error(data.msg);
                }
                this.fetchTableData();
            })
    }

    componentDidMount() {
        this.fetchTableData();
    }

    deleteModel=(id)=>{
        const { t } = this.props;
        FetchUtil('/scenario/','DELETE','['+id+']',
            (data) => {
                if(data.success){
                    message.success(t('scenario:list.msg.deleted'));
                }
                else{
                    message.error(data.msg);
                }
                this.fetchTableData();
            })
    }

    // 导出策略包（v3.2）：blob 下载（带鉴权头，Content-Disposition 同源可读）
    exportModel=(r)=>{
        const { t } = this.props;
        fetch('/services/v1/scenario/export/' + r.id, {
            method: 'GET',
            credentials: 'include',
            headers: {'x-auth-token': localStorage.getItem('x-auth-token')}
        }).then((res) => {
            if(!res.ok){
                message.error(t('scenario:list.msg.exportFailedNoService'));
                return null;
            }
            const disposition = res.headers.get('content-disposition') || '';
            let filename = 'radar-model-' + r.id + '.json';
            const utf8Match = disposition.match(/filename\*=UTF-8''([^;]+)/);
            if(utf8Match){
                filename = decodeURIComponent(utf8Match[1]);
            }
            return res.blob().then((blob)=>({blob, filename}));
        }).then((payload) => {
            if(!payload){ return; }
            const url = URL.createObjectURL(payload.blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = payload.filename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            message.success(t('scenario:list.msg.exportSuccess'));
        }).catch((e) => {
            message.error(t('scenario:list.msg.exportFailed', {msg: e.message}));
        });
    }

    render(){
        const { t } = this.props;
        let showGuid=function(guid){
            Modal.info({
                title: t('scenario:list.guid.title'),
                content: 'guid:'+guid,
            });
        }
        /*定义表格列*/
        const columns = [
        {
            title: t('scenario:list.column.index'),
            dataIndex: 'id',
            render:(v,r,i)=>{
                return i+1;
            }
        },
        {
            title: t('scenario:list.column.scenarioName'),
            dataIndex: 'label'
        },
        {
            title: t('scenario:list.column.entityName'),
            dataIndex: 'entityName'
        }, {
            title: t('scenario:list.column.eventId'),
            dataIndex: 'entryName'
        }, {
            title: t('scenario:list.column.uniqueKey'),
            dataIndex: 'guid',
            render:(v,r,i)=>{
                return <a onClick={showGuid.bind(this,r.guid)}>{t('scenario:list.column.view')}</a>;
            }
        },{
            title: t('scenario:list.column.eventTime'),
            dataIndex: 'referenceDate'
        },{
            title: t('scenario:list.column.actions'),
            dataIndex: 'handle',
            render: 
                (t,r,i) => {
                    return(
                    <span>
                        {r.entityName?
                        <Tooltip title={t('scenario:list.action.enter')}><Link to={"/field/"+r.id}>{t('scenario:list.action.enter')}</Link></Tooltip>                        
                        :
                        <StaticField row={r} reload={this.fetchTableData}/>
                        }
                        <span className="ant-divider"></span>
                        {r.entityName?
                            <CopyScenario tData={this.state.tData} row={r} reload={this.fetchTableData}/>
                        :
                        ''
                        }
                        {r.entityName?<span className="ant-divider"></span>:''}
                        <Tooltip title={t('scenario:list.action.exportTip')}><a onClick={this.exportModel.bind(this,r)}>{t('scenario:list.action.export')}</a></Tooltip>
                        <span className="ant-divider"></span>

                        <EditScenario tData={this.state.tData} row={r} reload={this.fetchTableData}/><span className="ant-divider"></span>
                        <Popconfirm placement="bottomRight" title={t('scenario:list.delete.confirm')} onConfirm={this.deleteModel.bind(this,r.id)}>
                            <Tooltip title={t('scenario:list.action.delete')}><a style={{color:'#FD5B5B'}}>{t('scenario:list.action.delete')}</a></Tooltip>
                        </Popconfirm>
                    </span>
                );
                }
        }];

        return (
            <div className="ant-layout-wrapper"> 
                <div className="ant-layout-breadcrumb">
                    <Breadcrumb items={[{title:t('scenario:list.breadcrumb.home')},{title:t('scenario:list.breadcrumb.title')}]}/>
                </div>
                <div className="ant-layout-container">
                    <div className="ant-layout-content">
                        <div id="header">
                            <Form layout="inline">
                                        <FormItem label={t('scenario:list.form.scenarioName')}>
                                            <Input value={this.state.scenarioName} name="scenarioName" id="blue" onChange={this.handleChange}/>
                                        </FormItem>
                                        {' '}
                                        <AddScenario tData={this.state.tData} reload={this.fetchTableData} />
                                        {' '}
                                        <ImportScenario reload={this.fetchTableData}/>
                                        {' '}
                                        <TemplateLibrary reload={this.fetchTableData}/>
                            </Form>
                        </div>

                        <div id="table">
                            <Table
                                dataSource={this.state.tData.filter((item,index,array)=>{
                                    let reg = new RegExp('('+ this.state.scenarioName+')','gi');
                                    if(this.state.scenarioName){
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
                </div>
          </div>
        );
    }
}

export default withTranslation()(ScenarioList);