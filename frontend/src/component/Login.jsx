import React from 'react';
import {Card,Form,Input,Button,Alert,Col,message,Modal} from 'antd';
import {LockOutlined} from '@ant-design/icons';
import {withTranslation} from 'react-i18next';

const FormItem = Form.Item;

import './Login.less';
import {fetchVersion} from './utils/fetchUtil';
import {trim} from './utils/validateUtil';
import Register from './register';
import LangSwitch from './common/LangSwitch';

class Login extends React.Component{

    captchaRef = React.createRef();

    state={
        username:'',
        password:'',
        captcha:'',
        rd:Math.random(),

        showMsg:false,
        msg:''
    }

    handleChange=(e)=>{
        var name = e.target.name;
        var value = e.target.value;
        var state = this.state;
        state[name] = trim(value);
        this.setState(state);
    }

    handleLogin=()=>{
        const { t } = this.props;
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
        const hide = message.loading(t('common:loading'), 0);
        fetch(fetchVersion+'/user/login',{credentials: 'include',method: 'POST',
	        headers:{'X-Lang': this.props.i18n.language === 'en' ? 'en' : 'zh'},
	        body:formData})
	        .then((res) => {
	        	hide();
	        	if(res.ok){
		            return res.json();
	            }
	            else{
	            	Modal.error({
				    	title: t('common:error.title'),
				    	content: t('common:error.content'),
				 	});
	            }
	        })
	        .then((data)=>{
                if(data.success){
                    localStorage.setItem('x-auth-token',data.data['x-auth-token'])
                    window.location.href="#/scenarioList";
                }
                else{
                    this.captchaRef.current.click();
                    this.setState({
                        msg:data.msg,
                        showMsg:true
                    });
                }
            })
	        .catch((e) => {
	            console.log(e.message);
	        });

    }

    handleClick=(event)=>{
        this.setState({
            rd:Math.random()
        })
    }

    handleKeyDown=(event)=>{
        if(event.keyCode==13){
            this.handleLogin();
        }
    }

    render(){
        const { t } = this.props;
        const formItemLayout = {
            labelCol: { span: 7 },
            wrapperCol: { span: 13 },
        };

        return (
            <div className="middleBox" onKeyDown={this.handleKeyDown}>
                <Card>
                    <div style={{textAlign:"right",marginBottom:-30}}><LangSwitch/></div>
                    <h2 style={{textAlign:"center",paddingBottom:10,borderBottom:"1px dashed #ececec"}}><LockOutlined />&nbsp;&nbsp;{t('common:app.title')}</h2>
                    <Form layout="horizontal" style={{marginTop:30}}>
                        <FormItem {...formItemLayout} label={t('common:login.username')}>
                            <Input size="large" type="text" name="username" value={this.state.username} onChange={this.handleChange}/>
                        </FormItem>
                        <FormItem {...formItemLayout} label={t('common:login.password')}>
                            <Input type="password" name="password" value={this.state.password} onChange={this.handleChange}/>
                        </FormItem>

                        <FormItem {...formItemLayout} label={t('common:login.captcha')} style={{marginBottom:12}}>
                            <Col span={8}>
                            <Input style={{width:60}} size="large" type="text" name="captcha" value={this.state.captcha} onChange={this.handleChange}/>
                            </Col>
                            <Col span={12}>
                            <span><img id="captcha" ref={this.captchaRef} src={fetchVersion+"/common/getCaptcha?"+this.state.rd} onClick={this.handleClick}/> </span>
                            </Col>
                        </FormItem>

                        <FormItem wrapperCol={{ span: 13, offset: 7 }}>
                            <div style={this.state.showMsg?{display:"block"}:{display:"none"}}><Alert message={this.state.msg} type="error" /></div>
                            <Button type="primary" onClick={this.handleLogin}>{t('common:login.loginBtn')}</Button> &nbsp;&nbsp;&nbsp;&nbsp;<Register/>
                        </FormItem>
                        <FormItem  wrapperCol={{ span: 13, offset: 5 }}>
                            <span>Radar is open source licence</span>
                        </FormItem>
                    </Form>
                </Card>
            </div>
        );
    }
}

export default withTranslation()(Login);
