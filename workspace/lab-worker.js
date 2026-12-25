import {validateSource} from './ai-core.js';
import {runIsolated} from '../scripts/ai-sandbox.js';
self.onmessage=async({data})=>{
  try{
    const files=validateSource({files:Object.entries(data.files).map(([path,content])=>({path,content}))});
    if(typeof data.input!=='string'||data.input.length>4000)throw Error('Invalid input.');
    self.postMessage({output:await runIsolated(files,data.input)});
  }catch(e){self.postMessage({error:String(e.message||e).slice(0,350)});}
};
