import {parse} from 'acorn';
// Transport-independent decoding. Never treat prose or incomplete JSON as a plan.
export function decodeModelProposal(output,{coding=false}={}){
  const message=output?.[0]?.generated_text?.at?.(-1);
  const content=typeof message==='object'&&message?.role==='assistant'?message.content:null;
  if(typeof content!=='string'||content.length>100000)return null;
  const text=content.trim();
  if(coding){
    const code=text.match(/^\x60\x60\x60(?:js|javascript)\s*([\s\S]*?)\s*\x60\x60\x60$/i);
    if(code&&code[1].trim()){
      const source=code[1];
      // Accept exactly one named synchronous function as-is. This is a
      // deterministic entrypoint adapter, not a generated-logic repair.
      try{
        const ast=parse(source,{ecmaVersion:'latest',sourceType:'module'});
        const fn=ast.body.length===1&&ast.body[0];
        if(fn?.type==='FunctionDeclaration'&&!fn.async&&!fn.generator&&fn.id?.name&&fn.params.length===1&&fn.params[0].type==='Identifier'){
          const exportCode=fn.id.name==='run'?'export {run};':'export function run(input){return '+fn.id.name+'(input)}';
          return {files:[{path:'src/main.js',content:source+'\n'+exportCode}]};
        }
      }catch{}
      return {files:[{path:'src/main.js',content:'export function run(input) {\n'+source+'\n}'}]};
    }
  }
  const fenced=text.match(/^\x60\x60\x60(?:json)?\s*([\s\S]*?)\s*\x60\x60\x60$/i);
  try{const value=JSON.parse(fenced?fenced[1]:text);return value&&typeof value==='object'&&!Array.isArray(value)?value:null;}catch{return null;}
}
export const CPU_MODEL='onnx-community/Qwen2.5-Coder-1.5B-Instruct';
export const CPU_REVISION='bd96243e2cc1b0b88fae57c27d41e106521257cd';
export function checkPrompt(messages){
  if(!Array.isArray(messages)||messages.length<2||messages.length>10||messages.some(m=>!['system','user','assistant'].includes(m?.role)||typeof m.content!=='string')||messages.reduce((n,m)=>n+m.content.length,0)>22000)throw Error('This project exceeds the compact CPU model context budget. Use a smaller blueprint or a larger GPU/desktop model.');
}

// Small models benefit from sharply bounded contracts. Do not weaken the
// shared validator or send reviewed expected outputs to the coding prompt.
export function compactMessages(messages){
  checkPrompt(messages);
  const [system,...rest]=messages;
  let task=system.content;
  if(task.startsWith('You are a software architect.')){
    task='Design one small JavaScript STRING FUNCTION from the user idea. The input is the entire raw text, never a file or path. Output is a string. A pure text transformation only; do not include file reading, network, packages, external apps, or credentials. If impossible return {"unsupported":true}. If essential information is missing return {"question":"one question"}. Otherwise output exactly one compact valid JSON object: {"name":"short name","summary":"one sentence","architecture":["one component"],"assumptions":["one assumption"],"cases":[{"name":"normal","input":"short input","expected":"exact answer"},{"name":"edge","input":"different short input","expected":"exact answer"}]}. Architecture and assumptions must be STRINGS. Exactly TWO short distinct examples, each input under 40 characters. No markdown or prose.';
  }else if(task.startsWith('Act as a software engineer.')){
    task='Write only the BODY of a JavaScript function taking a string variable input and returning a string. The host provides the outer function and braces. Input is the entire raw text, NOT a file. Do not declare a function, import/export, or add outer braces. Include a return statement. Standard JS only, no network, files, host APIs, credentials, unsafe behavior or dependencies. Return just one fenced JavaScript code block (javascript). Do not wrap the source in JSON. Implement the actual requested logic. No other prose.';
  }
  return [{role:'system',content:task},...rest];
}
