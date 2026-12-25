import {pipeline,env} from '@huggingface/transformers';
import {CPU_MODEL,CPU_REVISION,checkPrompt,decodeModelProposal,compactMessages} from './cpu-adapter.js';

env.allowLocalModels=false;
env.allowRemoteModels=true;
env.useBrowserCache=true;
// One thread works without cross-origin isolation. A dedicated worker keeps
// the main interface responsive, and all model code is a build-time dependency.
env.backends.onnx.wasm.numThreads=1;
env.backends.onnx.wasm.proxy=false;
env.backends.onnx.wasm.wasmPaths=new URL('/cpu-runtime/',self.location.origin).href;
let generator=null,busy=false;
self.onmessage=async({data})=>{
  const {id,kind,messages}=data;
  if(busy)return self.postMessage({id,error:'Model already running.'});
  busy=true;
  try{
    if(kind==='load'){
      generator=await pipeline('text-generation',CPU_MODEL,{device:'wasm',dtype:'q4',revision:CPU_REVISION,progress_callback:p=>{
        const percent=Number.isFinite(p.progress)?' '+Math.floor(p.progress)+'%':'';
        self.postMessage({id,progress:String(p.status)+' '+String(p.file||'')+percent});
      }});
      self.postMessage({id,loaded:true});return;
    }
    if(kind!=='complete'||!generator)throw Error('CPU model is not loaded.');
    checkPrompt(messages);
    const output=await generator(compactMessages(messages),{max_new_tokens:500,do_sample:false,repetition_penalty:1.12,return_full_text:false});
    self.postMessage({id,proposal:decodeModelProposal(output,{coding:messages[0].content.startsWith("Act as a software engineer.")})});
  }catch(e){self.postMessage({id,error:String(e?.message||e).slice(0,350)});}
  finally{busy=false;}
};
