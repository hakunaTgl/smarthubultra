import {proposeWith,buildWith,packageWith} from './ai-core.js';
import {runIsolated} from '../scripts/ai-sandbox.js';
import runnerSource from '../scripts/ai-sandbox.js?raw';
import {fingerprint} from './lab-core.js';
import {CPU_MODEL,checkPrompt} from './cpu-adapter.js';
const digest=async text=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))),x=>x.toString(16).padStart(2,'0')).join('');
export async function openCpuAI({progress=()=>{},signal}={}){
  if(signal?.aborted)throw Error('Model load stopped.');
  const worker=new Worker(new URL('./cpu-model-worker.js',import.meta.url),{type:'module'});
  let alive=true,seq=0,pending=null;
  function dispose(){if(!alive)return;alive=false;worker.terminate();pending?.finish(Error('CPU model stopped. Reload to continue.'));}
  function call(kind,messages,ms,operationSignal){
    if(!alive||pending)return Promise.reject(Error('CPU model unavailable or already busy.'));
    if(operationSignal?.aborted){dispose();return Promise.reject(Error('CPU model stopped.'));}
    return new Promise((resolve,reject)=>{
      const id=++seq;
      const abort=()=>dispose();
      const timer=setTimeout(()=>dispose(),ms);
      const finish=(error,payload)=>{clearTimeout(timer);operationSignal?.removeEventListener('abort',abort);pending=null;error?reject(error):resolve(payload);};
      pending={id,finish,kind};
      operationSignal?.addEventListener('abort',abort,{once:true});
      try{worker.postMessage({id,kind,messages});}catch(e){finish(e);dispose();}
    });
  }
  worker.onmessage=({data})=>{
    if(!pending||pending.id!==data.id)return;
    if(typeof data.progress==='string'){if(pending.kind==='load')progress(data.progress.slice(0,200));return;}
    if(data.error){pending.finish(Error(data.error));return;}
    pending.finish(null,data);
  };
  worker.onerror=()=>dispose();
  try{const result=await call('load',null,600000,signal);if(!result.loaded)throw Error('Model failed to initialize.');}
  catch(e){dispose();throw e;}
  async function complete(messages,operationSignal){
    checkPrompt(messages);
    const data=await call('complete',messages,300000,operationSignal);
    return {model:'Browser CPU / '+CPU_MODEL,proposal:data.proposal};
  }
  return {model:CPU_MODEL,dispose,isAlive:()=>alive,
    propose:(goal,operationSignal)=>proposeWith(goal,messages=>complete(messages,operationSignal)),
    build:async(plan,operationSignal)=>{
      const result=await buildWith(plan,{complete:messages=>complete(messages,operationSignal),run:runIsolated,digest});
      if(operationSignal?.aborted)throw Error('Stopped. No verified export.');
      if(result.verified&&result.sourceSHA256!==await fingerprint(result.files))throw Error('Evidence mismatch.');
      return result.verified?{verified:true,project:packageWith(result,runnerSource)}:result;
    }
  };
}
