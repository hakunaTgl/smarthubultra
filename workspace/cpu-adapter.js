// Transport-independent decoding. Never treat prose or incomplete JSON as a plan.
export function decodeModelProposal(output){
  const message=output?.[0]?.generated_text?.at?.(-1);
  const content=typeof message==='object'&&message?.role==='assistant'?message.content:null;
  if(typeof content!=='string'||content.length>100000)return null;
  const text=content.trim();
  const fenced=text.match(/^\x60\x60\x60(?:json)?\s*([\s\S]*?)\s*\x60\x60\x60$/i);
  try{const value=JSON.parse(fenced?fenced[1]:text);return value&&typeof value==='object'&&!Array.isArray(value)?value:null;}catch{return null;}
}
export const CPU_MODEL='onnx-community/Qwen2.5-Coder-0.5B-Instruct';
export const CPU_REVISION='f0292f665fd307846ff3c318a91a1bc29d091492';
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
    task='Design one small offline text/data JavaScript bot from the user idea. No external apps, network, files, unsafe behavior or credentials. If impossible return {"unsupported":true}. If essential information is missing return {"question":"one question"}. Otherwise output exactly one compact valid JSON object: {"name":"short name","summary":"one sentence","architecture":["one component"],"assumptions":["one assumption"],"cases":[{"name":"normal","input":"short input","expected":"exact answer"},{"name":"edge","input":"different short input","expected":"exact answer"}]}. Architecture and assumptions must be STRINGS. Exactly TWO short distinct examples, each input under 40 characters. No markdown or prose.';
  }else if(task.startsWith('Act as a software engineer.')){
    task='Write original JavaScript for the user specification. One file src/main.js exporting synchronous function run(input) which takes a string and returns a string. Standard JS only, no network, files, host APIs, credentials, unsafe behavior or dependencies. Output exactly one compact JSON object {"files":[{"path":"src/main.js","content":"export function run(input) { /* implement */ }"}]}. Implement the real requested logic; do not copy the example placeholder or tests. No markdown or prose.';
  }
  return [{role:'system',content:task},...rest];
}
