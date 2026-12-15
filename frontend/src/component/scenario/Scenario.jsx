import React from 'react';
import {Switch, Modal, Button, Menu} from 'antd';
import {withLocation} from '../utils/routerUtil';
import {AppstoreOutlined, ArrowLeftOutlined, FileTextOutlined, DatabaseOutlined, SolutionOutlined, BuildOutlined} from '@ant-design/icons';
import { Link, Outlet } from 'react-router';
import dayjs from 'dayjs';
import {withTranslation} from 'react-i18next';
const confirm = Modal.confirm;

import {FetchUtil} from '../utils/fetchUtil';

class Scenario extends React.Component{
    constructor(props){
        super(props);

        this.state={
        	model:null,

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
        this.fetchData();
    }

    handleClick=({key})=>{
        window.location.hash = `/${key}/${this.props.location.pathname.split('/')[2]}`;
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
        const { model, checked, disable } = this.state;
        const page = this.props.location.pathname.split('/')[1];
        const current = {datalistRecord:'datalist', ruleList:'strategy', historyRecordList:'strategy', strategyDetail:'strategy'}[page] || page;
        return (
            <div className="ant-layout-wrapper">
                <div className="page-heading">
                    <div className="scenario-title">
                        <Link to="/scenarioList" title={t('common:frame.scenarios')}><ArrowLeftOutlined /></Link>
                        <div>
                            <h1>{model?.label}</h1>
                            {model && <span>{t('scenario:detail.header.createTime')}{dayjs(model.createTime).format('YYYY-MM-DD HH:mm:ss')}</span>}
                        </div>
                    </div>
                    <div className="page-actions">
                        {disable && <Switch aria-label={t('scenario:list.status.title')} checkedChildren={t('scenario:detail.switch.on')}
                            unCheckedChildren={t('scenario:detail.switch.off')} checked={checked} onChange={this.onChange} />}
                        <Button type="primary" icon={<BuildOutlined />} onClick={this.handleBuild}>{t('scenario:detail.build.button')}</Button>
                    </div>
                </div>
                <div className="ant-layout-container">
                    <div className="workspace-menu">
                        <Menu onClick={this.handleClick}
                            selectedKeys={[current]}
					        mode="horizontal"
					        items={[
					          { key:'field', label:<><FileTextOutlined />{t('scenario:detail.menu.field')}</> },
					          { key:'feature', label:<><AppstoreOutlined />{t('scenario:detail.menu.feature')}</> },
					          { key:'datalist', label:<><DatabaseOutlined />{t('scenario:detail.menu.datalist')}</> },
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
