import React,{Component} from 'react';
import {Modal,Input,message} from 'antd';
import {withTranslation} from 'react-i18next';
import {FetchUtil} from '../utils/fetchUtil';

/**
 * 修改密码弹窗：原密码校验 + 新密码二次确认；
 * 成功后服务端拉黑当前 token,前端跳登录页重新认证。
 */
class ChangePasswordModal extends Component{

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
        const { t } = this.props;
        if(!s.oldPasswd){ return t('common:changePwd.pleaseOld'); }
        if(!s.newPasswd){ return t('common:changePwd.pleaseNew'); }
        if(s.newPasswd.length<6){ return t('common:changePwd.newMinLength'); }
        if(s.newPasswd!==s.verifyPasswd){ return t('common:changePwd.verifyMismatch'); }
        if(s.newPasswd===s.oldPasswd){ return t('common:changePwd.sameAsOld'); }
        return null;
    }

    handleOk=()=>{
        const { t } = this.props;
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
                    title: t('common:changePwd.successTitle'),
                    content: t('common:changePwd.successContent'),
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
        const { t } = this.props;
        return (
            <Modal title={t('common:changePwd.title')} open={this.props.visible} onOk={this.handleOk}
                onCancel={this.props.onCancel} confirmLoading={s.submitting}
                okText={t('common:changePwd.ok')} cancelText={t('common:changePwd.cancel')} maskClosable={false} width={380}>
                <div style={{padding:'8px 0'}}>
                    <Input.Password placeholder={t('common:changePwd.oldPlaceholder')} name="oldPasswd" value={s.oldPasswd}
                        onChange={this.handleChange} style={{marginBottom:12}} autoComplete="new-password"/>
                    <Input.Password placeholder={t('common:changePwd.newPlaceholder')} name="newPasswd" value={s.newPasswd}
                        onChange={this.handleChange} style={{marginBottom:12}} autoComplete="new-password"/>
                    <Input.Password placeholder={t('common:changePwd.verifyPlaceholder')} name="verifyPasswd" value={s.verifyPasswd}
                        onChange={this.handleChange} autoComplete="new-password"/>
                </div>
            </Modal>
        );
    }
}

export default withTranslation()(ChangePasswordModal);

