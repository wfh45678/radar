import React,{Component} from 'react';
import {Modal,Input,Button,message,Alert,Descriptions,Tag} from 'antd';
import {RobotOutlined} from '@ant-design/icons';
import {FetchUtil} from '../utils/fetchUtil';

/**
 * AI 起草规则弹窗（v6.1 T5 简化版）：一句话业务描述 → LLM 结构化草稿 →
 * 双闸门校验结果展示（成功：草稿摘要 + 填充表单；失败：逐条原因 + 引导改写）。
 * 填充 = 回调 onFill(draft) 映射进现有 Rule 表单，用户继续编辑后走既有保存通路
 * ——LLM 输出不存在绕过人工保存的落库路径。
 */
export default class AiDraftModal extends Component{

    state={description:'',generating:false,draft:null,violations:null};

    handleChange=(e)=>{ this.setState({description:e.target.value}); }

    handleGenerate=()=>{
        const description=this.state.description.trim();
        if(!description){ message.warning('请先用一句话描述这条规则的业务逻辑'); return; }
        this.setState({generating:true,draft:null,violations:null});
        FetchUtil('/ai/draft-rule/'+this.props.scenarioId,'POST',
            JSON.stringify({description:description}),
            (data)=>{
                this.setState({generating:false});
                if(data.success){
                    const d=data.data||{};
                    if(d.success&&d.draft){
                        this.setState({draft:d.draft});
                    }else{
                        this.setState({violations:d.violations||['起草失败，请调整描述后重试']});
                    }
                }else{
                    this.setState({violations:[data.msg||'起草失败']});
                }
            });
    }

    handleFill=()=>{
        const draft=this.state.draft;
        if(!draft){ return; }
        this.props.onFill&&this.props.onFill(draft);
        message.success('草稿已填充到表单，请核对条件与计分后再保存');
        this.props.onClose&&this.props.onClose();
    }

    render(){
        const {open,onClose}=this.props;
        const {description,generating,draft,violations}=this.state;
        return (
            <Modal title="AI 起草规则" open={open} onCancel={onClose} width={720}
                footer={[
                    <Button key="close" onClick={onClose}>关闭</Button>,
                    <Button key="gen" type="primary" icon={<RobotOutlined/>} loading={generating}
                        onClick={this.handleGenerate}>生成草稿</Button>
                ]}>
                <Alert type="info" showIcon style={{marginBottom:12}}
                    message="用一句话描述这条规则的业务逻辑（如：同一 IP 1 天内登录超过 5 次则加 30 分）。草稿经双闸门校验（结构 + 字段/特征/名单字典）后填充到表单，保存前请人工核对。"/>
                <Input.TextArea rows={3} value={description} onChange={this.handleChange}
                    placeholder="一句话描述规则的业务逻辑…"/>
                {violations
                    ? <Alert type="error" showIcon style={{marginTop:12}}
                        message="草稿未通过校验，请调整描述后重新生成"
                        description={<ul style={{margin:'4px 0 0',paddingLeft:20}}>
                            {violations.map((v,i)=><li key={i}>{v}</li>)}</ul>}/>
                    : null}
                {draft
                    ? <div style={{marginTop:12}}>
                        <Alert type="success" showIcon message="草稿已通过双闸门校验（结构 + 字典），可填充到表单"/>
                        <Descriptions bordered size="small" column={1} style={{marginTop:12}}>
                            <Descriptions.Item label="规则名">{draft.label}</Descriptions.Item>
                            <Descriptions.Item label="计分">
                                INIT_SCORE {String(draft.initScore)} + base × {String(draft.rate)}%，
                                运算 <Tag>{String(draft.operator)}</Tag>，封顶 {String(draft.max)}
                                （0 不封顶）
                            </Descriptions.Item>
                            <Descriptions.Item label="得分操作数">{String(draft.featureName)}</Descriptions.Item>
                        </Descriptions>
                        <div style={{marginTop:12,textAlign:'right'}}>
                            <Button type="primary" icon={<RobotOutlined/>} onClick={this.handleFill}>填充表单</Button>
                        </div>
                      </div>
                    : null}
            </Modal>
        );
    }
}
