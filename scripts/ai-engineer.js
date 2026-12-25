import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {runIsolated} from './ai-sandbox.js';
import {proposeWith,buildWith,packageWith,verifyCode as verifyWith} from '../workspace/ai-core.js';
export {validatePlan,validateSource} from '../workspace/ai-core.js';
const endpoint='http://127.0.0.1:11434/api/chat';
export async function modelJson(messages,{model=process.env.SMART_HUB_CODER_MODEL||'qwen2.5-coder:7b',fetcher=fetch,timeoutMs=90000}={}){
  if(!/^[a-zA-Z0-9][a-zA-Z0-9_.:/-]{0,100}$/.test(model))throw Error('Invalid local model name.');
  const response=await fetcher(endpoint,{method:'POST',redirect:'error',signal:AbortSignal.timeout(timeoutMs),headers:{'content-type':'application/json'},body:JSON.stringify({model,stream:false,format:'json',options:{temperature:0.15,num_predict:5000,num_ctx:8192},messages})});
  if(!response.ok)throw Error('Ollama/model unavailable (HTTP '+response.status+').');
  if(!response.body)throw Error('Empty model response.');
  const chunks=[];let size=0;const reader=response.body.getReader();
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>400000)throw Error('Model reply too large.');chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}
  const envelope=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  const content=envelope.message?.content;
  if(typeof content!=='string'||content.length>250000)throw Error('Invalid model reply.');
  let proposal;try{proposal=JSON.parse(content)}catch{proposal=null;}
  return {model,proposal};
}

export const proposeAI=(goal,options={})=>proposeWith(goal,messages=>modelJson(messages,options));
export const buildAI=(raw,options={})=>buildWith(raw,{complete:messages=>modelJson(messages,options),run:runIsolated,digest:text=>createHash('sha256').update(text).digest('hex')});
export const verifyCode=(files,cases)=>verifyWith(files,cases,runIsolated);
export async function packageAI(result){
  return packageWith(result,await readFile(new URL('./ai-sandbox.js',import.meta.url),'utf8'));
}
