import React,{Component} from 'react';
import {Modal,Button,message} from 'antd';
import {CopyOutlined} from '@ant-design/icons';
import {SseUtil} from '../utils/sseUtil';

/**
 * AI 解释流式弹窗（v6.0）：SSE 增量渲染 + 复制；未配置/错误信息直接展示。
 * 纯展示组件：url/body 由调用方组装（决策解释/健康巡检解读两个入口复用）。
 * 挂载即发起流式请求，卸载即中断。
 */
export default class AiExplainModal extends Component{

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
        navigator.clipboard.writeText(this.state.text).then(()=>message.success('已复制'));
    }

    render(){
        const {open,onClose,title}=this.props;
        const {text,error,done}=this.state;
        return (
            <Modal title={title||'AI 解释'} open={open} onCancel={onClose} width={720}
                footer={[
                    <Button key="copy" icon={<CopyOutlined/>} disabled={!text} onClick={this.handleCopy}>复制</Button>,
                    <Button key="close" type="primary" onClick={onClose}>关闭</Button>
                ]}>
                {error
                    ? <div style={{color:'#ff4d4f',whiteSpace:'pre-wrap',padding:12}}>出错了：{error}</div>
                    : <div style={{whiteSpace:'pre-wrap',minHeight:120,maxHeight:520,overflow:'auto',
                        background:'#fafafa',padding:12,borderRadius:4,fontSize:13,lineHeight:1.7}}>
                        {text}
                        {!done?<span style={{color:'#1890ff'}}>▍</span>:null}
                    </div>}
                <div style={{color:'#999',marginTop:8,fontSize:12}}>
                    AI 生成内容仅供参考，采纳与决策请以人工复核为准
                </div>
            </Modal>
        );
    }
}
