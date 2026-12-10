import React,{Component} from 'react';
import {Modal,Input,message} from 'antd';
import {FetchUtil} from '../utils/fetchUtil';

/**
 * 修改密码弹窗：原密码校验 + 新密码二次确认；
 * 成功后服务端拉黑当前 token,前端跳登录页重新认证。
 */
export default class ChangePasswordModal extends Component{

    constructor(props){
        super(props);
        this.state={
            oldPasswd:'',
            newPasswd:'',
            verifyPasswd:'',
            submitting:false
        };
    }

    componentDidUpdate(prevProps){
        // 每次打开时清空上次输入
        if(this.props.visible && !prevProps.visible){
            this.setState({oldPasswd:'',newPasswd:'',verifyPasswd:'',submitting:false});
        }
    }

    handleChange=(e)=>{
        this.setState({[e.target.name]:e.target.value});
    }

    validate=()=>{
        const s=this.state;
        if(!s.oldPasswd){ return '请输入原密码'; }
        if(!s.newPasswd){ return '请输入新密码'; }
        if(s.newPasswd.length<6){ return '新密码至少 6 位'; }
        if(s.newPasswd!==s.verifyPasswd){ return '新密码和确认密码输入不一致'; }
        if(s.newPasswd===s.oldPasswd){ return '新密码不能与原密码相同'; }
        return null;
    }

    handleOk=()=>{
        const error=this.validate();
        if(error){ message.warning(error); return; }
        this.setState({submitting:true});
        FetchUtil('/user/changePassword','POST',JSON.stringify({
            oldPasswd:this.state.oldPasswd,
            newPasswd:this.state.newPasswd,
            verifyPasswd:this.state.verifyPasswd
        }),(data)=>{
            this.setState({submitting:false});
            if(data.success){
                Modal.success({
                    title: '密码修改成功',
                    content: '请使用新密码重新登录',
                    onOk:()=>{
                        localStorage.setItem('x-auth-token','');
                        window.location.href="#/login";
                    }
                });
            }else{
                message.error(data.msg);
            }
        });
    }

    render(){
        const s=this.state;
        return (
            <Modal title="修改密码" open={this.props.visible} onOk={this.handleOk}
                onCancel={this.props.onCancel} confirmLoading={s.submitting}
                okText="确认修改" cancelText="取消" maskClosable={false} width={380}>
                <div style={{padding:'8px 0'}}>
                    <Input.Password placeholder="原密码" name="oldPasswd" value={s.oldPasswd}
                        onChange={this.handleChange} style={{marginBottom:12}} autoComplete="new-password"/>
                    <Input.Password placeholder="新密码（至少 6 位）" name="newPasswd" value={s.newPasswd}
                        onChange={this.handleChange} style={{marginBottom:12}} autoComplete="new-password"/>
                    <Input.Password placeholder="确认新密码" name="verifyPasswd" value={s.verifyPasswd}
                        onChange={this.handleChange} autoComplete="new-password"/>
                </div>
            </Modal>
        );
    }
}
