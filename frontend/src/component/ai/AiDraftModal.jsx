import React,{Component} from 'react';
import {Modal,Input,Button,message,Alert,Descriptions,Tag} from 'antd';
import {RobotOutlined,CheckOutlined} from '@ant-design/icons';
import {withTranslation,Trans} from 'react-i18next';
import {FetchUtil} from '../utils/fetchUtil';

/**
 * AI 起草规则弹窗（v6.1 T5 简化版）：一句话业务描述 → LLM 结构化草稿 →
 * 双闸门校验结果展示（成功：草稿摘要 + 填充表单；失败：逐条原因 + 引导改写）。
 * 填充 = 回调 onFill(draft) 映射进现有 Rule 表单，用户继续编辑后走既有保存通路
 * ——LLM 输出不存在绕过人工保存的落库路径。
 */
class AiDraftModal extends Component{

    state={description:'',generating:false,draft:null,violations:null};

    handleChange=(e)=>{ this.setState({description:e.target.value}); }

    handleGenerate=()=>{
        const { t } = this.props;
        const description=this.state.description.trim();
        if(!description){ message.warning(t('ai:draft.needDescription')); return; }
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
                        this.setState({violations:d.violations||[t('ai:draft.failedRetry')]});
                    }
                }else{
                    this.setState({violations:[data.msg||t('ai:draft.failed')]});
                }
            });
    }

    handleFill=()=>{
        const { t } = this.props;
        const draft=this.state.draft;
        if(!draft){ return; }
        this.props.onFill&&this.props.onFill(draft);
        message.success(t('ai:draft.filled'));
        this.props.onClose&&this.props.onClose();
    }

    render(){
        const { t } = this.props;
        const {open,onClose}=this.props;
        const {description,generating,draft,violations}=this.state;
        return (
            <Modal title={t('ai:draft.title')} open={open} onCancel={onClose} width={720}
                footer={[
                    <Button key="close" onClick={onClose}>{t('ai:draft.close')}</Button>,
                    <Button key="gen" type={draft?'default':'primary'} icon={<RobotOutlined/>} loading={generating}
                        onClick={this.handleGenerate}>{draft?t('ai:draft.regenerate'):t('ai:draft.generate')}</Button>,
                    ...(draft?[<Button key="fill" type="primary" icon={<CheckOutlined/>} onClick={this.handleFill}>{t('ai:draft.fill')}</Button>]:[])
                ]}>
                <Alert type="info" showIcon style={{marginBottom:12}}
                    message={t('ai:draft.guide')}/>
                <Input.TextArea rows={3} value={description} onChange={this.handleChange}
                    placeholder={t('ai:draft.placeholder')}/>
                {violations
                    ? <Alert type="error" showIcon style={{marginTop:12}}
                        message={t('ai:draft.violationsTitle')}
                        description={<ul style={{margin:'4px 0 0',paddingLeft:20}}>
                            {violations.map((v,i)=><li key={i}>{v}</li>)}</ul>}/>
                    : null}
                {draft
                    ? <div style={{marginTop:12}}>
                        <Alert type="success" showIcon message={t('ai:draft.passedTitle')}/>
                        <Descriptions bordered size="small" column={1} style={{marginTop:12}}>
                            <Descriptions.Item label={t('ai:draft.labelName')}>{draft.label}</Descriptions.Item>
                            <Descriptions.Item label={t('ai:draft.score')}>
                                <Trans i18nKey="ai:draft.scoreDetail">INIT_SCORE {{initScore:String(draft.initScore)}} + base × {{rate:String(draft.rate)}}%， 运算 <Tag>{{operator:String(draft.operator)}}</Tag>，封顶 {{max:String(draft.max)}} （0 不封顶）</Trans>
                            </Descriptions.Item>
                            <Descriptions.Item label={t('ai:draft.featureOperand')}>{String(draft.featureName)}</Descriptions.Item>
                        </Descriptions>
                      </div>
                    : null}
            </Modal>
        );
    }
}

// HOC 顺序（全站范式，T2 照抄）：withTranslation 包最内层
export default withTranslation()(AiDraftModal);
