import React from 'react';
import {Input,Button,Alert,Form,message} from 'antd';
import {LinkOutlined} from '@ant-design/icons';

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
        const url=this.state.dashboardUrlInput.trim();
        if(!/^https?:\/\/.+/.test(url)){
            message.warning('请粘贴合法的报表链接（http/https 开头）');
            return;
        }
        this.setState({saving:true});
        FetchUtil('/scenario/dashboard/'+this.props.scenarioId,'POST',JSON.stringify({dashboardUrl:url}),
            (data)=>{
                this.setState({saving:false});
                if(data.success){
                    message.success('报表链接已保存');
                    this.props.updateDashboardUrl&&this.props.updateDashboardUrl(url);
                }else{
                    message.error(data.msg||'保存失败');
                }
            });
    }

    render(){
        const url=this.props.model&&this.props.model.dashboardUrl;
        if(!url){
            return (
                <div className="ant-layout-content">
                    <div className="ant-layout-header" style={{padding:"0 24px"}}>
                        <span style={{fontWeight:'bold',fontSize:15}}>数据看板（未初始化）</span>
                    </div>
                    <div style={{padding:24,maxWidth:760}}>
                        <Alert type="info" showIcon
                            message="该场景统计报表未初始化"
                            description={
                                <div>
                                    <p style={{marginBottom:0}}>数据看板基于 Kibana + ES 配置，步骤：</p>
                                    <ol style={{margin:'6px 0 0',paddingLeft:20}}>
                                        <li>确认该场景事件数据已写入 ES（Radar 默认事件存储）；</li>
                                        <li>在 Kibana 中基于该场景的事件索引创建 Dashboard 并保存；</li>
                                        <li>Kibana 分享面板选择 <b>Embed code</b>，复制 iframe 的 src 链接；</li>
                                        <li>粘贴到下方提交——链接按场景保存，之后本页直接展示看板。</li>
                                    </ol>
                                </div>
                            }/>
                        <Form layout="inline" style={{marginTop:16}}>
                            <FormItem style={{flexGrow:1}}>
                                <Input addonBefore="报表链接" style={{width:560}}
                                    placeholder="https://<kibana-host>/app/dashboards#/view/<id>?_embed…"
                                    value={this.state.dashboardUrlInput} onChange={this.handleChange}
                                    onPressEnter={this.handleSave}/>
                            </FormItem>
                            <FormItem>
                                <Button type="primary" icon={<LinkOutlined/>} loading={this.state.saving}
                                    onClick={this.handleSave}>保存报表链接</Button>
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

export default withOutletCtx(DashBoard);
