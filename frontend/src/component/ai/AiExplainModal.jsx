import React,{Component} from 'react';
import {Modal,Button,message} from 'antd';
import {CopyOutlined} from '@ant-design/icons';
import {withTranslation} from 'react-i18next';
import {SseUtil} from '../utils/sseUtil';

/**
 * AI 解释流式弹窗（v6.0）：SSE 增量渲染 + 复制；未配置/错误信息直接展示。
 * 纯展示组件：url/body 由调用方组装（决策解释/健康巡检解读两个入口复用）。
 * 挂载即发起流式请求，卸载即中断。
 */
class AiExplainModal extends Component{

    state={text:'',error:null,done:false};

    componentDidMount(){
        this.abort=SseUtil(this.props.url,this.props.body,{
            onDelta:(delta)=>{ this.setState({text:this.state.text+delta}); },
            onDone:()=>{ this.setState({done:true}); },
            onError:(msg)=>{ this.setState({error:msg,done:true}); }
        });
    }

    componentWillUnmount(){
        if(this.abort){ this.abort(); }
    }

    handleCopy=()=>{
        const { t } = this.props;
        navigator.clipboard.writeText(this.state.text).then(()=>message.success(t('ai:explain.copied')));
    }

    render(){
        const { t } = this.props;
        const {open,onClose,title}=this.props;
        const {text,error,done}=this.state;
        return (
            <Modal title={title||t('ai:explain.title')} open={open} onCancel={onClose} width={720}
                footer={[
                    <Button key="copy" icon={<CopyOutlined/>} disabled={!text} onClick={this.handleCopy}>{t('ai:explain.copy')}</Button>,
                    <Button key="close" type="primary" onClick={onClose}>{t('ai:explain.close')}</Button>
                ]}>
                {error
                    ? <div style={{color:'var(--danger)',whiteSpace:'pre-wrap',padding:12}}>{t('ai:explain.errorPrefix',{error:error})}</div>
                    : <div style={{whiteSpace:'pre-wrap',minHeight:120,maxHeight:520,overflow:'auto',
                        background:'var(--page)',padding:12,borderRadius:4,fontSize:13,lineHeight:1.7}}>
                        {text}
                        {!done?<span style={{color:'var(--accent)'}}>▍</span>:null}
                    </div>}
                <div style={{color:'var(--muted)',marginTop:8,fontSize:12}}>
                    {t('ai:explain.disclaimer')}
                </div>
            </Modal>
        );
    }
}

// HOC 顺序（全站范式，T2 照抄）：withTranslation 包最内层
export default withTranslation()(AiExplainModal);
