import React from 'react';
import {Breadcrumb, Form, Row, Col, Input, Button, Table, Tooltip, Pagination, Select, Popconfirm, message, Menu} from 'antd';
import {withTranslation} from 'react-i18next';
import {withParams} from '../utils/routerUtil';
const FormItem = Form.Item;
const SubMenu = Menu.SubMenu;
const MenuItemGroup = Menu.ItemGroup;

import AddField from './modal/AddField';
import EditField from './modal/EditField';

import {FetchUtil} from '../utils/fetchUtil';
import {trim} from '../utils/validateUtil';

class Field extends React.Component{
    constructor(props){
        super(props);

        this.state={
        	fieldName:'',
        	label:'',
        	fieldType:'',
            indexedState:'',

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
        param.fieldName=this.state.fieldName;
        param.label=this.state.label;
        param.fieldType=this.state.fieldType;

        FetchUtil('/field','POST',JSON.stringify(param),
            (data) => {
                this.setState({loading:false});
                let indexedAll = data.data.page.list;
                let num = 0;
                let sum = indexedAll.reduce((pre,cur,index,array)=>{
                    let preNum =pre.indexed ? 1 : 0;
                    num += preNum ;
                    return (num += array[index].indexed);
                });
                //console.log(sum);
                this.setState({
                    tData:data.data.page.list,
                    pageNo:data.data.page.pageNum,
                    rowCount:data.data.page.rowCount,
                    indexedAll:sum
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
        FetchUtil('/field/','DELETE','['+id+']',
            (data) => {
                message.info(t('field:list.deleteOk'));
                this.fetchTableData();
            });
    }

    render(){
        const { t } = this.props;
        /*定义表格列*/
        const columns = [
        {
            title: t('field:list.col.index'),
            dataIndex: 'id',
            render:(v,r,i)=>{
                return i+1;
            }
        },
        {
            title: t('field:list.col.fieldName'),
            dataIndex: 'fieldName'
        },
        {
            title: t('field:list.col.displayName'),
            dataIndex: 'label'
        },
        {
            title: t('field:list.col.fieldType'),
            dataIndex: 'fieldType',
            render:(v)=>{
                switch(v){
                    case 'STRING': return t('field:list.typeString');
                    case 'INTEGER': return t('field:list.typeInteger');
                    case 'LONG': return t('field:list.typeLong');
                    case 'DOUBLE': return t('field:list.typeDouble');
                    default: return '';
                }
            }
        },
        {
            title: t('field:list.col.indexed'),
            dataIndex: 'indexed',
            render:(v)=>{
                if(v){
                    return t('field:list.yes');
                }else {
                    return t('field:list.no')
                }
            }
        },
        {
            title: t('field:list.col.handle'),
            dataIndex: 'handle',
            render:
                (v,r,i) => {
                    return(
                    <span>
                    	<EditField scenarioId={this.props.params.id} indexedAll={this.state.indexedAll} row={r} reload={this.fetchTableData}/>
                        <span className="ant-divider"></span>
                        <Popconfirm placement="bottomRight" title={t('field:list.deleteConfirm')} onConfirm={this.deleteModel.bind(this,r.id)}>
                            <Tooltip title={t('field:list.delete')}><a style={{color:'var(--danger)'}}>{t('field:list.delete')}</a></Tooltip>
                        </Popconfirm>
                    </span>
                );
                }
        }];

        return (
                    <div className="ant-layout-content">
                        <div id="header">
                            <Form layout="inline">
                                <FormItem label={t('field:list.fieldNameLabel')}>
                                    <Input value={this.state.fieldName} name="fieldName" id="blue" onChange={this.handleChange}/>
                                </FormItem>                                
                                {' '}
                                <AddField scenarioId={this.props.params.id} indexedAll={this.state.indexedAll} reload={this.fetchTableData} />
                            </Form>
                        </div>

                        <div id="table">
                            <Table
                                dataSource={this.state.tData.filter((item,index,array)=>{
                                    var reg = new RegExp('('+ this.state.fieldName+')','gi');
                                    if(this.state.fieldName){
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

// HOC 顺序（全站范式，T2 照抄）：withTranslation 包最内层，业务 HOC（withParams）在外
export default withParams(withTranslation()(Field));
