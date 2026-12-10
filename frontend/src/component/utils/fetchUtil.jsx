import {Modal,message} from 'antd';
import i18n from '../../i18n';
// fetch 为浏览器原生 API，IE polyfill（whatwg-fetch/fetch-ie8）已随现代化移除

export var fetchVersion='/services/v1';

export var FetchUtil=function(url,method,param,callback,done=()=>{}){
	// Boot3(Spring6) 取消尾斜杠路径匹配：2022 老代码 CRUD URL（如 /scenario/、/field/）带尾斜杠
	// 会被落到静态资源处理器返回 400（v2.2.0 及之前已存在，v2.4 冒烟发现），此处统一剥离
	url=url.replace(/\/+$/,'');
	let config={
		credentials: 'include',
		headers:{
			"x-auth-token": localStorage.getItem('x-auth-token'),
			// 语言头：后端 MessageSource 按此返回对应语言的 msg（v6.4 T3），缺省 zh
			"X-Lang": i18n.language === 'en' ? 'en' : 'zh'
		}
	};
	let hide=null;
	console.log(param,'=====')
	if(method!='GET'){
		config.method=method;
		config.headers['Content-Type']="application/json"
		config.body=param;
		hide = message.loading(i18n.t('common:loading'), 0);
	}
	return fetch(fetchVersion+url,config)
	        .then((res) => {
	        	if(method!='GET'){hide();}
	        	// 滑动续期：服务端在 token 临期时重签并放响应头，此处静默替换本地 token
	        	let renewed=res.headers.get('x-auth-token');
	        	if(renewed){ localStorage.setItem('x-auth-token',renewed); }
	        	if(res.ok){
		            return res.json();
	            }
	            else{
					if(window.modal==undefined){
						window.modal=Modal.error({
							title: i18n.t('common:error.title'),
							content: i18n.t('common:error.content'),
							onOk:()=>{
									window.modal=undefined;
								}
						});
					}
	            }
	        })
	        .then((data)=>{
				if(!data.success&&data.code.indexOf('60')!==-1){
					if(window.modal==undefined){
						window.modal=Modal.error({
							title: i18n.t('common:error.notLoginTitle'),
							content: i18n.t('common:error.notLoginContent'),
							onOk:()=>{
									window.modal=undefined;
									window.location.href="#/login";
								}
						});
					}
				}
				else if(!data.success){
					if(window.modal==undefined){
						window.modal=Modal.error({
							title: i18n.t('common:error.title'),
							content: data.msg,
						});
					}
				}
				else{
					callback(data);
				}
				done();
			})
	        .catch((e) => {
	            console.log(e.message);
	        });
}