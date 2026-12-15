import React from 'react';
import {Empty, Menu, Form, Select} from 'antd';
import {FileTextOutlined, PushpinOutlined, SafetyCertificateOutlined, FundViewOutlined, DashboardOutlined, PieChartOutlined, ExperimentOutlined} from '@ant-design/icons';
import {withTranslation} from 'react-i18next';

const FormItem=Form.Item;

import {FetchUtil} from '../utils/fetchUtil';
import {Outlet} from 'react-router';
import {withLocation} from '../utils/routerUtil';

class Report extends React.Component{
	constructor(props){
		super(props);

		this.state={

            scenarioList:[],
            scenarioId:'',
            fieldList:[],
            eventFieldList:[],
            strategyList:[]
		}
	}

	handleClick=(e)=>{
        window.location.hash = `/${e.key}`;
    }

    handleSelect=(name,value)=>{
        let state=this.state;
        state[name]=value;
        this.setState(state);

        FetchUtil('/feature/columns/'+value,'GET','',
        (data) => {
            this.setState({
                fieldList:data.data.list
            });
        });
        FetchUtil('/event/datacolumns/'+value,'GET','',
        (data) => {
            this.setState({
                eventFieldList:data.data.list
            });
        });
        FetchUtil('/strategy/rule/columns/'+value,'GET','',
        (data) => {
            this.setState({
                strategyList:data.data.list,
            });
        });
    }

    componentDidMount(){
        const [, page, id] = this.props.location.pathname.split('/');
        const scenarioId = page === 'ruleid' ? id : '';
        FetchUtil('/scenario/list','GET',{},
            (data) => {
                this.setState({
                    scenarioList:data.data.scenarioList
                },()=>{
                    // 仅在有确定场景 id 时装载 columns 三接口：无场景账号（列表为空且 URL 未指定）
                    // 保持未选中、页面显示「请选择场景！」——原实现以空 id 请求会 400 并弹系统错误框
                    if(scenarioId!=''){
                        this.handleSelect('scenarioId',scenarioId);
                    }
                    else if(this.state.scenarioList.length>0){
                        this.handleSelect('scenarioId',this.state.scenarioList[0].id+'');
                    }
                });
            });
    }

    // 数据看板提交报表链接后就地更新场景列表,iframe 即时渲染(不整页刷新)
    updateDashboardUrl=(url)=>{
        this.setState({
            scenarioList:this.state.scenarioList.map(x=>x.id==this.state.scenarioId?{...x,dashboardUrl:url}:x)
        });
    }

    getItems=()=>{
        const { t } = this.props;
        if(this.state.scenarioId==''){
            return <Empty description={t('report:layout.selectScenario')} />;
        }
        // 原 rr3 cloneElement 注入子页 props，router 6/7 下走 Outlet context
        const ctx={
            scenarioId:this.state.scenarioId,
            model:this.state.scenarioList.filter(x=>x.id==this.state.scenarioId)[0],
            fieldList:this.state.fieldList,
            eventFieldList:this.state.eventFieldList,
            strategyList:this.state.strategyList,
            updateDashboardUrl:this.updateDashboardUrl
        }
        return <Outlet context={ctx}/>;
    }

	render() {
        const { t } = this.props;
        const page = this.props.location.pathname.split('/')[1];
        return (
            <div className="ant-layout-wrapper">
                <div className="page-heading">
                    <h1>{t('report:layout.breadcrumb.reports')}</h1>
                    <Form layout="inline">
                            <FormItem label={t('report:layout.scenarioLabel')}>
                                <Select popupMatchSelectWidth={false} value={this.state.scenarioId} onChange={this.handleSelect.bind(this,'scenarioId')} style={{width:200}}
                                    options={this.state.scenarioList.map((info)=>({label:info.label, value:info.id+''}))}
                                />
                            </FormItem>
                    </Form>
                </div>
                <div className="ant-layout-container">
                    <div className="workspace-menu">
                        <Menu onClick={this.handleClick} selectedKeys={[page === 'ruleid' ? 'event' : page]} mode="horizontal"
                            items={[
                              { key:'event', label:<><FileTextOutlined />{t('report:layout.menu.event')}</> },
                              { key:'graph', label:<><PushpinOutlined />{t('report:layout.menu.graph')}</> },
                              { key:'health', label:<><SafetyCertificateOutlined />{t('report:layout.menu.health')}</> },
                              { key:'anomaly', label:<><FundViewOutlined />{t('report:layout.menu.anomaly')}</> },
                              { key:'watch', label:<><DashboardOutlined />{t('report:layout.menu.watch')}</> },
                              { key:'backtest', label:<><ExperimentOutlined />{t('report:layout.menu.backtest')}</> },
                              { key:'label-effect', label:<><ExperimentOutlined />{t('report:layout.menu.labelEffect')}</> },
                              { key:'dashboard', label:<><PieChartOutlined />{t('report:layout.menu.dashboard')}</> },
                            ]}
                        />
                    </div>
                    {this.getItems()}
                </div>
            </div>
        );
    }
}

// HOC 顺序（全站范式，T2 照抄）：withTranslation 包最内层，业务 HOC（withLocation 等）在外
export default withLocation(withTranslation()(Report));
