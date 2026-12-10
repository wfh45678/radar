import React from 'react';
import {Breadcrumb, Form, Row, Col, Switch, Modal, Input, Button, Table, Tooltip, Pagination, Select, Popconfirm, message, Menu} from 'antd';
import {withLocation} from '../utils/routerUtil';
import {AppstoreOutlined, CopyOutlined, FileTextOutlined, PictureOutlined, SolutionOutlined} from '@ant-design/icons';
import { Link, Outlet } from 'react-router';
import dayjs from 'dayjs';
import {withTranslation} from 'react-i18next';
const FormItem = Form.Item;
const confirm = Modal.confirm;

import {FetchUtil} from '../utils/fetchUtil';

class Scenario extends React.Component{
    constructor(props){
        super(props);

        this.state={
        	model:null,

        	current:'',
            disable: false,
            open: false


        }

    }

    // 获取表格数据
    fetchData=()=>{

        FetchUtil('/scenario/'+this.props.location.pathname.split('/')[2],'GET','',
            (data)=>{
                if(data.data.model.status === 1){
                    this.setState({
                        checked:true,
                        disable:true
                    });
                }else if(data.data.model.status === 2){
                    this.setState({
                        checked:false,
                        disable:true
                    });
                }else if(data.data.model.status === 0){
                    this.setState({
                        checked:false,
                        disable:false
                    });
                }
                this.setState({loading:false});
                this.setState({
                	model:data.data.model
                });
            });
    };


    componentDidMount() {
        let key='';
        switch(this.props.location.pathname.split('/')[1]){
            case 'field':
                key='field';break;
            case 'preItem':
                key='preItem';break;
            case 'datalist':
            case 'datalistRecord':
                key='datalist';break;
            case 'abstractionList':
                key='abstractionList';break;
            case 'strategy':
            case 'ruleList':
            case 'historyRecordList':
                key='strategy';break;
        }
        this.setState({
            current:key
        });
        this.fetchData();
    }

    handleClick=(e)=>{
    	window.location.href='/#/'+e.key+'/'+this.props.location.pathname.split('/')[2];
    	this.setState({
    		current:e.key
    	})
    };

    handleBuild=()=>{
        const { t } = this.props;
        this.setState({
            open: true
        });
        var _self = this;
        let paramsId = this.props.location.pathname.split('/')[2];
        //var success = false;
        confirm({
            title: t('scenario:detail.build.confirmTitle'),
            content: t('scenario:detail.build.confirmContent'),
            onOk() {
                FetchUtil('/scenario/build/'+paramsId,'POST','',
                    (data)=>{
                        console.log(data);
                        if(!data.success){
                            Modal.error({
                                title: t('scenario:detail.build.statusTitle'),
                                content: data.msg,
                            });
                            //alert(data.msg);
                        }else {
                            Modal.success({
                                title: t('scenario:detail.build.statusTitle'),
                                content: t('scenario:detail.build.success'),
                            });
                            _self.setState({
                                checked:false,
                                disable:true
                            });

                            console.log(_self);
                        }
                    });
            },
            onCancel() {

            }
        });



    };

    onChange=()=>{
        this.setState({
            checked: !this.state.checked,
        });

        if(!this.state.checked){
            FetchUtil('/scenario/enable/'+this.props.location.pathname.split('/')[2],'POST','',
                (data)=>{
                    console.log(data);
                    if(!data.success){
                        alert(data.msg);
                    }
                });
        }else {
            FetchUtil('/scenario/disable/'+this.props.location.pathname.split('/')[2],'POST','',
                (data)=>{
                    console.log(data);
                    if(!data.success){
                        alert(data.msg);
                    }
                });
        }
    };

    render(){
        const { t } = this.props;
        return (
            <div className="ant-layout-wrapper"> 
                <div className="ant-layout-breadcrumb">
                    <Breadcrumb items={[t('scenario:detail.breadcrumb.home'), this.state.model==null?'':<Link to={"/scenario/"+this.state.model.id}>{t('scenario:detail.breadcrumb.scenario', {label: this.state.model.label})}</Link>]}/>
                </div>
                <div className="ant-layout-container">
                    <div style={{lineHeight:"46px",padding:"0 20px 0",margin:"0 24px",borderBottom:"1px solid #e9e9e9"}}>
                        {this.state.model==null?'':<span style={{marginRight:20}}>{t('scenario:detail.header.scenario', {label: this.state.model.label})}</span>}
                        {this.state.model==null?'':<span style={{marginRight:20}}>{t('scenario:detail.header.createTime')}{dayjs(this.state.model.createTime).format('YYYY-MM-DD HH:mm:ss')}</span>}
                        {this.state.disable===false?'':<Switch checkedChildren={t('scenario:detail.switch.on')} unCheckedChildren={t('scenario:detail.switch.off')} defaultChecked={this.state.checked} checked={this.state.checked} disabled={this.state.disabled} onChange={this.onChange} />}
                        <Button type="primary" onClick={this.handleBuild}  style={{float:"right",marginTop:9}}>{t('scenario:detail.build.button')}</Button>
                    </div>
                    <div className="ant-layout-header" style={{padding:"0 24px 24px"}}>

                    	<Menu onClick={this.handleClick}
					        selectedKeys={[this.state.current]}
					        mode="horizontal"
					        items={[
					          { key:'field', label:<><FileTextOutlined />{t('scenario:detail.menu.field')}</> },
					          { key:'feature', label:<><AppstoreOutlined />{t('scenario:detail.menu.feature')}</> },
					          { key:'datalist', label:<><AppstoreOutlined />{t('scenario:detail.menu.datalist')}</> },
					          { key:'strategy', label:<><SolutionOutlined />{t('scenario:detail.menu.strategy')}</> },
					        ]}
					      />
                    </div>
                    <Outlet />
                </div>
          </div>
        );
    }
}

export default withLocation(withTranslation()(Scenario));
