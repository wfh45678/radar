import React from 'react';
import {Input,Button,Alert,Form,message} from 'antd';
import {LinkOutlined} from '@ant-design/icons';
import {withTranslation,Trans} from 'react-i18next';

import {FetchUtil} from '../utils/fetchUtil';
import {withOutletCtx} from '../utils/routerUtil';

const FormItem=Form.Item;

/**
 * 数据看板:iframe 嵌入 Kibana Dashboard(model.dashboardUrl,场景级配置)。
 * 未配置时渲染引导卡片——说明 Kibana + ES 配置路径,提供链接输入框就地提交
 * (POST /scenario/dashboard/{id} 仅更新 dashboardUrl 字段),成功后就地切换 iframe,无需刷新。
 */
class DashBoard extends React.Component{

    constructor(props){
        super(props);

        this.state={
            dashboardUrlInput:'',
            saving:false
        }
    }

    handleChange=(e)=>{ this.setState({dashboardUrlInput:e.target.value}); }

    handleSave=()=>{
        const { t } = this.props;
        const url=this.state.dashboardUrlInput.trim();
        if(!/^https?:\/\/.+/.test(url)){
            message.warning(t('report:dashboard.msg.invalidUrl'));
            return;
        }
        this.setState({saving:true});
        FetchUtil('/scenario/dashboard/'+this.props.scenarioId,'POST',JSON.stringify({dashboardUrl:url}),
            (data)=>{
                this.setState({saving:false});
                if(data.success){
                    message.success(t('report:dashboard.msg.saved'));
                    this.props.updateDashboardUrl&&this.props.updateDashboardUrl(url);
                }else{
                    message.error(data.msg||t('report:dashboard.msg.failed'));
                }
            });
    }

    render(){
        const { t } = this.props;
        const url=this.props.model&&this.props.model.dashboardUrl;
        if(!url){
            return (
                <div className="ant-layout-content">
                    <div className="ant-layout-header" style={{padding:"0 24px"}}>
                        <span style={{fontWeight:'bold',fontSize:15}}>{t('report:dashboard.title')}</span>
                    </div>
                    <div style={{padding:24,maxWidth:760}}>
                        <Alert type="info" showIcon
                            message={t('report:dashboard.guide.alert')}
                            description={
                                <div>
                                    <p style={{marginBottom:0}}>{t('report:dashboard.guide.intro')}</p>
                                    <ol style={{margin:'6px 0 0',paddingLeft:20}}>
                                        <li>{t('report:dashboard.guide.step1')}</li>
                                        <li>{t('report:dashboard.guide.step2')}</li>
                                        <li><Trans i18nKey="report:dashboard.guide.step3">Kibana 分享面板选择 <b>Embed code</b>，复制 iframe 的 src 链接；</Trans></li>
                                        <li>{t('report:dashboard.guide.step4')}</li>
                                    </ol>
                                </div>
                            }/>
                        <Form layout="inline" style={{marginTop:16}}>
                            <FormItem style={{flexGrow:1}}>
                                <Input addonBefore={t('report:dashboard.form.label')} style={{width:560}}
                                    placeholder="https://<kibana-host>/app/dashboards#/view/<id>?_embed…"
                                    value={this.state.dashboardUrlInput} onChange={this.handleChange}
                                    onPressEnter={this.handleSave}/>
                            </FormItem>
                            <FormItem>
                                <Button type="primary" icon={<LinkOutlined/>} loading={this.state.saving}
                                    onClick={this.handleSave}>{t('report:dashboard.form.save')}</Button>
                            </FormItem>
                        </Form>
                    </div>
                </div>
            );
        }
        return (
            <div className="ant-layout-content">
                <iframe name="dashBoard" src={url} style={{minHeight:'800px',width:'100%',border:'0px'}}></iframe>
            </div>);
    }
}

// HOC 顺序（全站范式，T2 照抄）：withTranslation 包最内层，业务 HOC（withOutletCtx 等）在外
export default withOutletCtx(withTranslation()(DashBoard));
