import React from 'react';
import {Form,Input,Button,Modal,message} from 'antd';
import {withTranslation} from 'react-i18next';

import './Login.less';
import {fetchVersion} from './utils/fetchUtil';

const FormItem = Form.Item;

class RegisterInner extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      open: false,
      rd:Math.random(),
    };
  }
  handleOk = () => {
      const { t } = this.props;
      this.props.form.validateFields().then((values) => {
          const { loginName,passwd,verifyPasswd,captcha,giteeAccount } = values;
          fetch(fetchVersion+`/user/regist?loginName=${loginName}&passwd=${passwd}&verifyPasswd=${verifyPasswd}&captcha=${captcha}&giteeAccount=${giteeAccount}`,{method: 'POST',
	       headers:{'X-Lang': this.props.i18n.language === 'en' ? 'en' : 'zh'},
	       })
	        .then((res) => {
	        	if(res.ok){
              return res.json();
            }
          }).then((res) => {
            if(res.code==='100'&&res.success){
              message.success(res.msg)
              this.setState({
                open: false
              });
            }else{
              message.error(res.msg)
            }
          })
	        .catch((e) => {
	            console.log(e.msg);
	        });
      })

  }
  onCancel = () => {
    this.setState({
      open: false
    });
  }


  registerHandler = () => {
    this.setState({
      open: true
    });
  }

  handleClick=(event)=>{
    this.setState({
        rd:Math.random()
    })
}

  validator = (rule, value) => {
  const { getFieldValue } = this.props.form
  if (value && value !== getFieldValue('passwd')) {
      return Promise.reject(this.props.t('common:register.verifyMismatch'))
  }
  return Promise.resolve()
}

componentDidMount () {
  this.setState({
    rd:Math.random()
  })
}

  render() {
    const { open} = this.state;
    const { t } = this.props;
    const formItemLayout = {
      labelCol: { span: 8 },
      wrapperCol: { span: 10 }
    };
    return (
      <div style={{display: 'inline-block'}}>
        <Button
          type="primary"
          style={{marginLeft: 10}}
          onClick={this.registerHandler}
        >
         {t('common:register.btn')}
        </Button>
        <Modal
          title={t('common:register.title')}
          open={open}
          onOk={this.handleOk}
          onCancel={this.onCancel}
          maskClosable={false}
          destroyOnHidden={true}
          centered={true}
          width="600px"
          okText={t('common:register.ok')}
          cancelText={t('common:register.cancel')}
        >
        <Form form={this.props.form}>
          <FormItem label={t('common:register.account')} name="loginName" rules={[{
              required: true,
              message: t('common:register.pleaseAccount')
            }, {
              min: 5,
              max: 15,
              message: t('common:register.accountLength')
            }, {
              pattern: new RegExp('^\\w+$', 'g'),
              message: t('common:register.accountPattern')
            }]} {...formItemLayout}>
              <Input placeholder={t('common:register.pleaseAccount')} />
          </FormItem>
          <FormItem label={t('common:register.password')} name="passwd" rules={[{ required: true, message: t('common:register.pleasePassword') }]} {...formItemLayout}>
              <Input type="password"  placeholder={t('common:register.pleasePassword')} />
          </FormItem>
          <FormItem label={t('common:register.verifyPassword')} name="verifyPasswd" rules={[{ required: true, message: t('common:register.pleaseVerifyPassword') },{validator:this.validator}]} {...formItemLayout}>
              <Input type="password" placeholder={t('common:register.pleaseVerifyPassword')} />
          </FormItem>
          <FormItem label={t('common:register.giteeAccount')} name="giteeAccount" rules={[{ required: true, message: t('common:register.pleaseGiteeAccount') }]} {...formItemLayout}>
              <Input  placeholder={t('common:register.giteeAccountPlaceholder')} />
          </FormItem>
          <FormItem label={t('common:register.captcha')} name="captcha" rules={[{ required: true, message: t('common:register.pleaseCaptcha') ,max:4}]} {...formItemLayout}>
              <Input  placeholder={t('common:register.captchaPlaceholder')} />
          </FormItem>
          <Form.Item colon={false} wrapperCol={{ span: 10, offset: 8 }} style={{marginTop:-8}}>
              <img  src={fetchVersion+"/common/getCaptcha?"+this.state.rd} onClick={this.handleClick}/>
          </Form.Item>
          <FormItem label={t('common:register.tipsLabel')} {...formItemLayout}>
              <span>{t('common:register.tips')}</span>
          </FormItem>
        </Form>
        </Modal>
      </div>
    );
  }
}

// antd 5：Form.create 已移除，改用 Form.useForm 注入实例
// withTranslation 包最内层（RegisterInner），useForm 函数包装保持外层
// （v6.4.0 实施 RegisterInner 曾漏包——this.props.t undefined，登录页首帧即 ReferenceError 白屏）
const RegisterInnerT = withTranslation()(RegisterInner);
export default (props) => {
  const [form] = Form.useForm();
  return <RegisterInnerT {...props} form={form} />;
}
