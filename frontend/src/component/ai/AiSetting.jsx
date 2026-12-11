import React,{Component} from 'react';
import {Row,Col,Input,Button,Card,InputNumber,Switch,Tag,Alert,message,Spin,Tooltip,AutoComplete} from 'antd';
import {QuestionCircleOutlined,ApiOutlined,SaveOutlined,DownOutlined} from '@ant-design/icons';
import {withTranslation} from 'react-i18next';
import {FetchUtil} from '../utils/fetchUtil';

const formItemLayout={labelCol:{span:6},wrapperCol:{span:14}};

/**
 * AI 设置页（v6.0 基座）：OpenAI 兼容协议 BYOK 配置——baseUrl/apiKey/model +
 * 超时/温度/输出上限/脱敏开关/启停；连接测试（1-token 探活，返回延迟）。
 * v7.0 本地化：「获取模型列表」从端点 /models 拉取下拉（Ollama/vLLM 同构），失败给可读原因。
 * 隐私说明：事件字段值（默认脱敏）将发送至你配置的 LLM 端点。
 */
class AiSetting extends Component{

    constructor(props){
        super(props);
        this.state={
            loading:true,saving:false,testing:false,fetchingModels:false,
            id:null,
            baseUrl:'',
            apiKeyMasked:'',   // 服务端掩码形态（只读展示）
            plainApiKey:'',    // 仅写入；为空保留原 key
            model:'',
            modelOptions:[],   // 端点 /models 拉取的候选（可继续手输）
            timeoutMs:60000,
            temperature:0.2,
            maxTokens:1024,
            maskSensitive:true,
            reasoning:false,
            status:false,
            testMsg:null,
            testError:null
        };
    }

    componentDidMount(){
        this.load();
    }

    load=()=>{
        FetchUtil('/ai/config','GET','',
            (data)=>{
                const c=data.data.config;
                if(c){
                    this.setState({
                        id:c.id,baseUrl:c.baseUrl||'',apiKeyMasked:c.apiKey||'',model:c.model||'',
                        timeoutMs:c.timeoutMs||60000,temperature:c.temperature==null?0.2:c.temperature,
                        maxTokens:c.maxTokens||1024,maskSensitive:c.maskSensitive==null?true:c.maskSensitive===1,
                        reasoning:c.reasoning==null?false:c.reasoning===1,
                        status:c.status===1
                    });
                }
                this.setState({loading:false});
            });
    }

    handleChange=(e)=>{
        this.setState({[e.target.name]:e.target.value});
    }

    buildParam=()=>{
        const s=this.state;
        return {
            id:s.id||null,
            baseUrl:s.baseUrl.trim(),
            model:s.model.trim(),
            plainApiKey:s.plainApiKey.trim(),
            timeoutMs:Number(s.timeoutMs)||60000,
            temperature:Number(s.temperature)==0?0:Number(s.temperature)||0.2,
            maxTokens:Number(s.maxTokens)||1024,
            maskSensitive:s.maskSensitive?1:0,
            reasoning:s.reasoning?1:0,
            status:s.status?1:0
        };
    }

    validate=()=>{
        const { t } = this.props;
        const s=this.state;
        if(!s.baseUrl.trim()){ return t('ai:setting.validateBaseUrl'); }
        if(!s.model.trim()){ return t('ai:setting.validateModel'); }
        if(!s.id&&!s.plainApiKey.trim()){ return t('ai:setting.validateApiKey'); }
        return null;
    }

    handleSubmit=()=>{
        const { t } = this.props;
        const error=this.validate();
        if(error){ message.warning(error); return; }
        this.setState({saving:true});
        FetchUtil('/ai/config','PUT',JSON.stringify(this.buildParam()),
            (data)=>{
                this.setState({saving:false});
                if(data.success){
                    message.success(t('ai:setting.saveSuccess'));
                    this.setState({plainApiKey:''});
                    this.load();
                }else{
                    message.error(data.msg);
                }
            });
    }

    handleTest=()=>{
        const { t } = this.props;
        const error=this.validate();
        if(error){ message.warning(error); return; }
        this.setState({testing:true,testMsg:null,testError:null});
        FetchUtil('/ai/config/test','POST',JSON.stringify(this.buildParam()),
            (data)=>{
                this.setState({testing:false});
                if(data.success){
                    const c=data.data.config||{};
                    this.setState({testMsg:c.testMessage||t('ai:setting.testSuccess',{latency:c.latencyMs}),testError:null});
                }else{
                    this.setState({testMsg:null,testError:data.msg||t('ai:setting.testFailed')});
                }
            });
    }

    // 拉取端点模型列表（v7.0 本地化）：成功填下拉候选，失败展示服务端可读原因
    handleFetchModels=()=>{
        const { t } = this.props;
        if(!this.state.baseUrl.trim()){
            message.warning(t('ai:setting.validateBaseUrl')); return;
        }
        this.setState({fetchingModels:true});
        FetchUtil('/ai/config/models','POST',JSON.stringify(this.buildParam()),
            (data)=>{
                this.setState({fetchingModels:false});
                if(data.success){
                    const models=data.data.models||[];
                    this.setState({modelOptions:models});
                    if(models.length){
                        message.success(t('ai:setting.modelsFetched',{count:models.length}));
                    }else{
                        message.warning(t('ai:setting.modelsEmpty'));
                    }
                }else{
                    message.error(data.msg||t('ai:setting.modelsFailed'));
                }
            });
    }

    render(){
        const { t } = this.props;
        const s=this.state;
        return (
            <div className="ant-layout-content">
                <div className="ant-layout-header" style={{padding:"0 24px"}}>
                    <span style={{fontWeight:'bold',fontSize:15}}>{t('ai:setting.title')}</span>
                    <Tag color="purple" style={{marginLeft:8}}>v6.0</Tag>
                </div>
                <div style={{padding:24,maxWidth:880}}>
                    <Alert type="info" showIcon message={t('ai:setting.privacyNote')}/>
                    <Spin spinning={s.loading}>
                        <Card style={{marginTop:16}} title={<span>{t('ai:setting.accessTitle')}</span>}
                            extra={<Tag color={s.status?'green':'default'}>{s.status?t('ai:setting.statusOn'):t('ai:setting.statusOff')}</Tag>}>
                            <Row gutter={8}>
                                <Col span={20}>
                                    <Card type="inner" title={t('ai:setting.endpoint')} style={{marginBottom:16}}>
                                        <Input addonBefore="BASE_URL" name="baseUrl" value={s.baseUrl}
                                            onChange={this.handleChange} style={{marginBottom:12}}
                                            placeholder={t('ai:setting.baseUrlPlaceholder')}/>
                                        <div style={{marginBottom:12,display:'flex',gap:8,alignItems:'center'}}>
                                            <span style={{flexShrink:0,fontSize:13,color:'#666'}}>{t('ai:setting.model')}</span>
                                            <AutoComplete style={{flex:1}} value={s.model}
                                                options={s.modelOptions.map(v=>({value:v}))}
                                                filterOption={(input,option)=>(option?option.value||'':'').toLowerCase().includes(input.toLowerCase())}
                                                onChange={(v)=>this.setState({model:v})}
                                                placeholder="deepseek-chat / qwen2.5:14b / qwen-plus …"/>
                                            <Button icon={<DownOutlined/>} loading={s.fetchingModels}
                                                onClick={this.handleFetchModels}>{t('ai:setting.fetchModels')}</Button>
                                        </div>
                                        <Input.Password addonBefore="API Key" name="plainApiKey"
                                            value={s.plainApiKey} onChange={this.handleChange}
                                            placeholder={s.apiKeyMasked?t('ai:setting.apiKeySaved',{mask:s.apiKeyMasked}):'sk-...'}/>
                                        <div style={{color:'#999',marginTop:6,fontSize:12}}>
                                            {t('ai:setting.apiKeyHint')}
                                        </div>
                                    </Card>
                                    <Card type="inner" title={t('ai:setting.genParams')} style={{marginBottom:16}}>
                                        <Row gutter={16}>
                                            <Col span={6}>
                                                <span>{t('ai:setting.timeout')}</span>
                                                <InputNumber min={5000} max={600000} value={s.timeoutMs}
                                                    onChange={(v)=>this.setState({timeoutMs:v})}/>
                                            </Col>
                                            <Col span={6}>
                                                <span>{t('ai:setting.temperature')}</span>
                                                <InputNumber min={0} max={2} step={0.1} value={s.temperature}
                                                    onChange={(v)=>this.setState({temperature:v})}/>
                                                <Tooltip title={t('ai:setting.temperatureTip')}><QuestionCircleOutlined style={{marginLeft:4}}/></Tooltip>
                                            </Col>
                                            <Col span={6}>
                                                <span>{t('ai:setting.maxTokens')}</span>
                                                <InputNumber min={64} max={8192} value={s.maxTokens}
                                                    onChange={(v)=>this.setState({maxTokens:v})}/>
                                            </Col>
                                        </Row>
                                    </Card>
                                    <Card type="inner" title={t('ai:setting.behavior')}>
                                        <Row gutter={16}>
                                            <Col span={8}>
                                                {t('ai:setting.maskSensitive')}
                                                <Switch checked={s.maskSensitive}
                                                    onChange={(v)=>this.setState({maskSensitive:v})}/>
                                                <Tooltip title={t('ai:setting.maskTip')}><QuestionCircleOutlined style={{marginLeft:4}}/></Tooltip>
                                            </Col>
                                            <Col span={8}>
                                                {t('ai:setting.reasoning')}
                                                <Switch checked={s.reasoning}
                                                    onChange={(v)=>this.setState({reasoning:v})}/>
                                                <Tooltip title={t('ai:setting.reasoningTip')}><QuestionCircleOutlined style={{marginLeft:4}}/></Tooltip>
                                                <span style={{color:'#999',marginLeft:4}}>{t('ai:setting.defaultOff')}</span>
                                            </Col>
                                            <Col span={8}>
                                                {t('ai:setting.enable')}
                                                <Switch checked={s.status}
                                                    onChange={(v)=>this.setState({status:v})}/>
                                                <span style={{color:'#999',marginLeft:4}}>{t('ai:setting.disableHint')}</span>
                                            </Col>
                                        </Row>
                                    </Card>
                                </Col>
                            </Row>
                            <div style={{marginTop:16}}>
                                <Button type="primary" icon={<SaveOutlined/>} loading={s.saving} onClick={this.handleSubmit}>{t('ai:setting.save')}</Button>
                                {' '}<Button icon={<ApiOutlined/>} loading={s.testing} onClick={this.handleTest}>{t('ai:setting.test')}</Button>
                            </div>
                            {s.testMsg?<Alert type="success" showIcon style={{marginTop:12}} message={s.testMsg}/>:null}
                            {s.testError?<Alert type="error" showIcon style={{marginTop:12}} message={s.testError}/>:null}
                        </Card>
                    </Spin>
                </div>
            </div>
        );
    }
}

// HOC 顺序（全站范式，T2 照抄）：withTranslation 包最内层
export default withTranslation()(AiSetting);
