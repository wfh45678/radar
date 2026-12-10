/**
 * SSE 请求原语（v6.0 AI 助手）：fetch ReadableStream 手解 SSE 帧。
 * 与 FetchUtil 并列的第二个请求原语——原生 EventSource 不支持自定义鉴权头
 * （x-auth-token），故不用。携带 JSON body（POST）。
 *
 * 帧解析：`event:` 行记录事件名，`data:` 行取数据；服务端约定
 * 默认帧为增量文本、event:done + data:[DONE] 为正常结束、event:error + data:消息 为失败。
 *
 * 用法：
 *   const abort = SseUtil('/ai/explain/decision/1', {reqId:'xxx'}, {
 *       onDelta:(delta)=>..., onDone:()=>..., onError:(msg)=>...
 *   });
 * 返回 abort()（组件卸载时调用，中断底层连接）。
 */
import i18n from '../../i18n';

export var SseUtil=function(url,param,handlers){
	const {onDelta,onDone,onError}=handlers||{};
	const controller=new AbortController();
	fetch('/services/v1'+url,{
		method:'POST',
		signal:controller.signal,
		headers:{
			'x-auth-token':localStorage.getItem('x-auth-token'),
			'Content-Type':'application/json'
		},
		body:JSON.stringify(param||{})
	}).then(async (res)=>{
		if(!res.ok){
			let msg=i18n.t('common:sse.requestFailed', {status: res.status});
			try{
				const j=await res.json();
				if(j&&j.msg){msg=j.msg;}
			}catch(e){/* 非 JSON 响应体，保持默认消息 */}
			onError&&onError(msg);
			return;
		}
		const reader=res.body.getReader();
		const decoder=new TextDecoder('utf-8');
		let buffer='';
		let eventName='message';
		const dispatch=(line)=>{
			if(line.indexOf('event:')===0){
				eventName=line.slice(6).trim();
				return;
			}
			if(line.indexOf('data:')!==0){ return; }
			const data=line.slice(5).trim();
			if(eventName==='error'){
				onError&&onError(data||i18n.t('common:sse.aiCallFailed'));
				return;
			}
			if(data==='[DONE]'){
				onDone&&onDone();
				return;
			}
			onDelta&&onDelta(data);
		};
		while(true){
			const read=await reader.read();
			if(read.done){ break; }
			buffer+=decoder.decode(read.value,{stream:true});
			let idx;
			while((idx=buffer.indexOf('\n'))>=0){
				const line=buffer.slice(0,idx).replace(/\r$/,'');
				buffer=buffer.slice(idx+1);
				if(line){ dispatch(line); }
			}
		}
		if(buffer){ dispatch(buffer.trim()); }
		onDone&&onDone();
	}).catch((e)=>{
		if(e&&e.name==='AbortError'){ return; } // 主动中断不算错误
		onError&&onError(String(e));
	});
	return ()=>controller.abort();
};
