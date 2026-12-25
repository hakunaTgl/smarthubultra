import {CreateWebWorkerMLCEngine,prebuiltAppConfig} from '@mlc-ai/web-llm';
import {proposeWith,buildWith,packageWith} from './ai-core.js';
import {runIsolated} from '../scripts/ai-sandbox.js';
import runnerSource from '../scripts/ai-sandbox.js?raw';

// Only release-known models from the bundled catalog. Prompt data stays in
// the browser worker; external requests are simple model artifact downloads.
const allowed=new Set([
  'Qwen2.5-Coder-0.5B-Instruct-q4f32_1-MLC',
  'Qwen2.5-Coder-1.5B-Instruct-q4f32_1-MLC',
  'Qwen2.5-Coder-3B-Instruct-q4f32_1-MLC',
  'Qwen2.5-Coder-7B-Instruct-q4f32_1-MLC'
]);
function limited(work,ms,signal,stop){
  let timer,abort;
  const end=new Promise((_,reject)=>{
    abort=()=>{stop();reject(Error('Browser model operation stopped. Reload the model to continue.'));};
    timer=setTimeout(abort,ms);
    if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});
  });
  return Promise.race([work,end]).finally(()=>{clearTimeout(timer);signal?.removeEventListener('abort',abort);});
}
const digest=async text=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))),x=>x.toString(16).padStart(2,'0')).join('');
export async function openBrowserAI(model,{progress=()=>{},signal}={}){
  if(!allowed.has(model))throw Error('Choose a supported browser coding model.');
  if(!navigator.gpu||!await navigator.gpu.requestAdapter())throw Error('This browser/device does not provide WebGPU. Use the desktop Ollama workspace.');
  if(signal?.aborted)throw Error('Browser model load stopped.');
  const record=prebuiltAppConfig.model_list.find(x=>x.model_id===model);
  if(!record)throw Error('Browser model not in the installed catalog.');
  const worker=new Worker(new URL('./browser-model-worker.js',import.meta.url),{type:'module'});
  let alive=true;
  const dispose=()=>{alive=false;worker.terminate();};
  let engine;
  try{
    engine=await limited(CreateWebWorkerMLCEngine(worker,model,{
      appConfig:{model_list:[record],useIndexedDBCache:true},
      initProgressCallback:info=>{if(alive)progress(String(info.text||'Loading model…').slice(0,200));}
    },{context_window_size:4096}),600000,signal,dispose);
  }catch(e){dispose();throw e;}
  async function complete(messages,operationSignal){
    if(!alive)throw Error('Reload the browser model before continuing.');
    try{
      const response=await limited(engine.chat.completions.create({
        messages,model,stream:false,temperature:0.15,max_tokens:1800,response_format:{type:'json_object'}
      }),240000,operationSignal,dispose);
      const content=response.choices?.[0]?.message?.content;
      if(typeof content!=='string'||content.length>100000)throw Error('Invalid model reply.');
      let proposal;try{proposal=JSON.parse(content)}catch{proposal=null;}
      return {model:'Browser / '+model,proposal};
    }catch(e){
      // A crashed, aborted or timed-out worker cannot be reused.
      if(!alive)throw Error('Browser model stopped or timed out. Reload to continue.');
      throw e;
    }
  }
  return {model,dispose,isAlive:()=>alive,
    propose:(goal,operationSignal)=>proposeWith(goal,messages=>complete(messages,operationSignal)),
    build:async(plan,operationSignal)=>{
      const result=await buildWith(plan,{complete:messages=>complete(messages,operationSignal),run:runIsolated,digest});
      return result.verified?{verified:true,project:packageWith(result,runnerSource)}:result;
    }
  };
}
