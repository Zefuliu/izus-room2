import { timingSafeEqual } from 'node:crypto';
export const handler = async (event) => {
 const reply=(statusCode,data)=>({statusCode,headers:{'Content-Type':'application/json','Cache-Control':'no-store'},body:JSON.stringify(data)});
 if(event.httpMethod!=='POST')return reply(405,{error:'POST required'});
 const secret=process.env.PROBE_TOKEN||''; const token=event.headers.authorization||'';
 const a=Buffer.from(token),b=Buffer.from('Bearer '+secret);
 if(!secret||a.length!==b.length||!timingSafeEqual(a,b))return reply(401,{error:'Unauthorized'});
 let test;try{test=JSON.parse(event.body||'{}').test}catch{return reply(400,{error:'Invalid JSON'})}
 const configs={network:['https://example.com'],deepseek:['https://api.deepseek.com/chat/completions','DEEPSEEK_API_KEY',process.env.DEEPSEEK_MODEL||'deepseek-chat'],openai:['https://api.openai.com/v1/responses','OPENAI_API_KEY',process.env.OPENAI_MODEL||'gpt-6-luna']};
 if(test==='health')return reply(200,{success:true,secrets_configured:{deepseek:!!process.env.DEEPSEEK_API_KEY,openai:!!process.env.OPENAI_API_KEY}});
 if(!Object.hasOwn(configs,test))return reply(400,{error:'Unknown test'});
 const [url,key,model]=configs[test]; if(key&&!process.env[key])return reply(200,{test,success:false,error:'Missing provider secret'});
 const start=Date.now();let status=null;
 try{const options={signal:AbortSignal.timeout(20000),redirect:'error'};if(key){options.method='POST';options.headers={'Authorization':'Bearer '+process.env[key],'Content-Type':'application/json'};options.body=JSON.stringify(test==='openai'?{model,input:'Reply with OK.',max_output_tokens:128}:{model,messages:[{role:'user',content:'Reply with OK.'}],max_tokens:64});}
 const r=await fetch(url,options);status=r.status;const result={test,success:r.ok,upstream_status:status,latency_ms:Date.now()-start,model};if(!r.ok){result.error=status===401||status===403?'authentication_or_access':status===429?'rate_limit_or_quota':status>=500?'upstream_server_error':'upstream_client_error';return reply(200,result)}
 if(key){const j=await r.json();const output=test==='openai'?j.output?.flatMap(x=>x.content||[]).filter(x=>x.type==='output_text').map(x=>x.text).join(''):j.choices?.[0]?.message?.content;result.model_response=typeof output==='string'?output.slice(0,500):null;result.success=!!result.model_response;if(!result.success)result.error='No model text returned';}return reply(200,result);
 }catch(e){return reply(200,{test,success:false,upstream_status:status,latency_ms:Date.now()-start,error:e.name==='TimeoutError'||e.name==='AbortError'?'timeout':'network_or_response_error'});}
};
