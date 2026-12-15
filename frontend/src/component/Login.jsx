import React from 'react';
import {Form,Input,Button,Alert,Modal} from 'antd';
import {LockOutlined, UserOutlined, SafetyCertificateOutlined, ReloadOutlined, ArrowRightOutlined, ExportOutlined} from '@ant-design/icons';
import {withTranslation} from 'react-i18next';

const FormItem = Form.Item;

import './Login.less';
import {fetchVersion} from './utils/fetchUtil';
import {trim} from './utils/validateUtil';
import Register from './register';
import Brand from './common/Brand';
import RadarArt from './common/RadarArt';
import ThemeSwitch from './common/ThemeSwitch';
import LangSwitch from './common/LangSwitch';

class Login extends React.Component{

    state={
        username:'',
        password:'',
        captcha:'',
        rd:Math.random(),

        submitting:false,
        showMsg:false,
        msg:''
    }

    handleChange=(e)=>{
        this.setState({[e.target.name]:trim(e.target.value), showMsg:false});
    }

    handleLogin=async ()=>{
        const { t } = this.props;
        if (this.state.submitting) return;
        if(!this.state.username){
            this.setState({
                showMsg:true,
                msg:t('common:login.pleaseUsername')
            });
            return false;
        }
        if(!this.state.password){
            this.setState({
                showMsg:true,
                msg:t('common:login.pleasePassword')
            });
            return false;
        }
        if(!this.state.captcha){
            this.setState({
                showMsg:true,
                msg:t('common:login.pleaseCaptcha')
            });
            return false;
        }

        let formData = new FormData();
        formData.append("loginName",this.state.username);
        formData.append("passwd",this.state.password);
        formData.append("captcha",this.state.captcha);
        this.setState({submitting:true, showMsg:false});
        try {
            const response = await fetch(fetchVersion+'/user/login', {
                credentials: 'include', method: 'POST',
                headers: {'X-Lang': this.props.i18n.language === 'en' ? 'en' : 'zh'},
                body: formData,
            });
            if (!response.ok) throw new Error(response.statusText);
            const data = await response.json();
            if (data.success) {
                localStorage.setItem('x-auth-token',data.data['x-auth-token']);
                window.location.href = '#/scenarioList';
            } else {
                this.handleClick();
                this.setState({msg:data.msg, showMsg:true});
            }
        } catch {
            Modal.error({title:t('common:error.title'), content:t('common:error.content')});
        } finally {
            this.setState({submitting:false});
        }
    }

    handleClick=()=>{
        this.setState({
            rd:Math.random(), captchaError:false, captcha:''
        })
    }

    render(){
        const { t } = this.props;
        const { username, password, captcha, captchaError, rd, showMsg, msg } = this.state;
        return (
            <main className="login-page">
                <section className="login-visual">
                    <Brand />
                    <div className="login-intro">
                        <div className="login-kicker">RISK DECISION ENGINE</div>
                        <h1>{t('common:app.title')}</h1>
                        <p>{t('common:login.tagline')}</p>
                    </div>
                    <RadarArt />
                    <a className="source-link" href="https://gitee.com/freshday/radar" target="_blank" rel="noreferrer">
                        Radar Open Source <ExportOutlined />
                    </a>
                </section>
                <section className="login-panel">
                    <div className="login-tools">
                        <Brand /><ThemeSwitch /><LangSwitch />
                    </div>
                    <div className="login-box">
                        <h2>{t('common:login.heading')}</h2>
                        <p>{t('common:login.intro')}</p>
                        <Form layout="vertical" size="large" onFinish={this.handleLogin}>
                            <FormItem label={t('common:login.username')} htmlFor="login-user">
                                <Input id="login-user" prefix={<UserOutlined />} autoComplete="username"
                                    placeholder={t('common:login.pleaseUsername')} name="username" value={username} onChange={this.handleChange} />
                            </FormItem>
                            <FormItem label={t('common:login.password')} htmlFor="login-password">
                                <Input.Password id="login-password" prefix={<LockOutlined />} autoComplete="current-password"
                                    placeholder={t('common:login.pleasePassword')} name="password" value={password} onChange={this.handleChange} />
                            </FormItem>
                            <FormItem label={t('common:login.captcha')} htmlFor="login-captcha">
                                <div className="captcha-row">
                                    <Input id="login-captcha" prefix={<SafetyCertificateOutlined />} autoComplete="off"
                                        placeholder={t('common:login.pleaseCaptcha')} name="captcha" value={captcha} onChange={this.handleChange} />
                                    <button type="button" className="captcha-button" onClick={this.handleClick} title={t('common:login.refresh')} aria-label={t('common:login.refresh')}>
                                        {captchaError ? t('common:login.retry') : <img id="captcha" src={fetchVersion+"/common/getCaptcha?"+rd} onError={()=>this.setState({captchaError:true})} alt={t('common:login.captcha')} />}
                                        <ReloadOutlined />
                                    </button>
                                </div>
                            </FormItem>
                            {showMsg && <Alert message={msg} type="error" showIcon />}
                            <Button type="primary" block htmlType="submit" loading={this.state.submitting}>{t('common:login.loginBtn')} <ArrowRightOutlined aria-hidden="true" /></Button>
                        </Form>
                        <div className="login-register">{t('common:login.newUser')}<Register /></div>
                    </div>
                </section>
            </main>
        );
    }
}

export default withTranslation()(Login);
