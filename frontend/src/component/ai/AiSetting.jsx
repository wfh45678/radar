import React,{Component} from 'react';
import {Row,Col,Input,Button,Card,InputNumber,Switch,Tag,Alert,message,Spin,Tooltip} from 'antd';
import {QuestionCircleOutlined,ApiOutlined,SaveOutlined} from '@ant-design/icons';
import {FetchUtil} from '../utils/fetchUtil';

const formItemLayout={labelCol:{span:6},wrapperCol:{span:14}};

/**
 * AI 设置页（v6.0 基座）：OpenAI 兼容协议 BYOK 配置——baseUrl/apiKey/model +
 * 超时/温度/输出上限/脱敏开关/启停；连接测试（1-token 探活，返回延迟）。
 * 隐私说明：事件字段值（默认脱敏）将发送至你配置的 LLM 端点。
 */
export default class AiSetting extends Component{

    constructor(props){
        super(props);
        this.state={
            loading:true,saving:false,testing:false,
            id:null,
            baseUrl:'',
            apiKeyMasked:'',   // 服务端掩码形态（只读展示）
            plainApiKey:'',    // 仅写入；为空保留原 key
            model:'',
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
        const s=this.state;
        if(!s.baseUrl.trim()){ return '请填写 BASE_URL（OpenAI 兼容端点）'; }
        if(!s.model.trim()){ return '请填写模型名'; }
        if(!s.id&&!s.plainApiKey.trim()){ return '首次配置必须填写 API Key'; }
        return null;
    }

    handleSubmit=()=>{
        const error=this.validate();
        if(error){ message.warning(error); return; }
        this.setState({saving:true});
        FetchUtil('/ai/config','PUT',JSON.stringify(this.buildParam()),
            (data)=>{
                this.setState({saving:false});
                if(data.success){
                    message.success('AI 配置已保存，保存即生效');
                    this.setState({plainApiKey:''});
                    this.load();
                }else{
                    message.error(data.msg);
                }
            });
    }

    handleTest=()=>{
        const error=this.validate();
        if(error){ message.warning(error); return; }
        this.setState({testing:true,testMsg:null,testError:null});
        FetchUtil('/ai/config/test','POST',JSON.stringify(this.buildParam()),
            (data)=>{
                this.setState({testing:false});
                if(data.success){
                    const c=data.data.config||{};
                    this.setState({testMsg:c.testMessage||('连接成功，延迟 '+c.latencyMs+'ms'),testError:null});
                }else{
                    this.setState({testMsg:null,testError:data.msg||'连接失败'});
                }
            });
    }

    render(){
        const s=this.state;
        return (
            <div className="ant-layout-content">
                <div className="ant-layout-header" style={{padding:"0 24px"}}>
                    <span style={{fontWeight:'bold',fontSize:15}}>AI 设置</span>
                    <Tag color="purple" style={{marginLeft:8}}>v6.0</Tag>
                </div>
                <div style={{padding:24,maxWidth:880}}>
                    <Alert type="info" showIcon message="隐私说明：开启 AI 后，事件字段值（默认脱敏）与命中的规则定义将发送至你配置的 LLM 端点用于生成解释；所有调用均为按钮触发，未配置 AI 时功能面与历史版本一致。自托管 Ollama/vLLM 可将 BASE_URL 指向本地服务。"/>
                    <Spin spinning={s.loading}>
                        <Card style={{marginTop:16}} title={<span>LLM 接入（OpenAI 兼容协议，BYOK）</span>}
                            extra={<Tag color={s.status?'green':'default'}>{s.status?'已启用':'未启用'}</Tag>}>
                            <Row gutter={8}>
                                <Col span={20}>
                                    <Card type="inner" title="端点" style={{marginBottom:16}}>
                                        <Input addonBefore="BASE_URL" name="baseUrl" value={s.baseUrl}
                                            onChange={this.handleChange} style={{marginBottom:12}}
                                            placeholder="如 https://api.deepseek.com/v1（不含 /chat/completions）"/>
                                        <Input addonBefore="模型" name="model" value={s.model}
                                            onChange={this.handleChange} style={{marginBottom:12}}
                                            placeholder="deepseek-chat / deepseek-ai/DeepSeek-R1 / qwen-plus …"/>
                                        <Input.Password addonBefore="API Key" name="plainApiKey"
                                            value={s.plainApiKey} onChange={this.handleChange}
                                            placeholder={s.apiKeyMasked?('已保存（'+s.apiKeyMasked+'），留空则不修改'):'sk-...'}/>
                                        <div style={{color:'#999',marginTop:6,fontSize:12}}>
                                            密钥 AES-GCM 加密落库，接口仅掩码返回；生产环境请通过环境变量 RADAR_AI_SECRET 配置加密密钥
                                        </div>
                                    </Card>
                                    <Card type="inner" title="生成参数" style={{marginBottom:16}}>
                                        <Row gutter={16}>
                                            <Col span={6}>
                                                <span>超时(ms)：</span>
                                                <InputNumber min={5000} max={600000} value={s.timeoutMs}
                                                    onChange={(v)=>this.setState({timeoutMs:v})}/>
                                            </Col>
                                            <Col span={6}>
                                                <span>温度：</span>
                                                <InputNumber min={0} max={2} step={0.1} value={s.temperature}
                                                    onChange={(v)=>this.setState({temperature:v})}/>
                                                <Tooltip title="默认 0.2：解释类任务要求稳定输出"><QuestionCircleOutlined style={{marginLeft:4}}/></Tooltip>
                                            </Col>
                                            <Col span={6}>
                                                <span>输出上限(token)：</span>
                                                <InputNumber min={64} max={8192} value={s.maxTokens}
                                                    onChange={(v)=>this.setState({maxTokens:v})}/>
                                            </Col>
                                        </Row>
                                    </Card>
                                    <Card type="inner" title="行为开关">
                                        <Row gutter={16}>
                                            <Col span={8}>
                                                敏感值脱敏：
                                                <Switch checked={s.maskSensitive}
                                                    onChange={(v)=>this.setState({maskSensitive:v})}/>
                                                <Tooltip title="身份证/手机前 3 后 4、银行卡后 4、邮箱保留首字符与域名"><QuestionCircleOutlined style={{marginLeft:4}}/></Tooltip>
                                            </Col>
                                            <Col span={8}>
                                                思考模式：
                                                <Switch checked={s.reasoning}
                                                    onChange={(v)=>this.setState({reasoning:v})}/>
                                                <Tooltip title="开启后请求附 enable_thinking=true（DeepSeek-R1/Qwen-Thinking/vLLM 等推理模型）；仅对支持该参数的端点有效，OpenAI 官方端点请保持关闭"><QuestionCircleOutlined style={{marginLeft:4}}/></Tooltip>
                                                <span style={{color:'#999',marginLeft:4}}>默认关闭</span>
                                            </Col>
                                            <Col span={8}>
                                                启用 AI：
                                                <Switch checked={s.status}
                                                    onChange={(v)=>this.setState({status:v})}/>
                                                <span style={{color:'#999',marginLeft:4}}>停用时全部 AI 按钮不渲染</span>
                                            </Col>
                                        </Row>
                                    </Card>
                                </Col>
                            </Row>
                            <div style={{marginTop:16}}>
                                <Button type="primary" icon={<SaveOutlined/>} loading={s.saving} onClick={this.handleSubmit}>保存</Button>
                                {' '}<Button icon={<ApiOutlined/>} loading={s.testing} onClick={this.handleTest}>连接测试</Button>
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
