import {validateSource} from './ai-core.js';

export const sampleSource={files:[
  {path:'src/main.js',content:'import {unique} from "./clean.js";\nexport function run(input){return unique(input).map((x,i)=>String(i+1)+". "+x).join("\\n")}'},
  {path:'src/clean.js',content:'export function unique(input){return [...new Set(input.split(/\\r?\\n/).map(x=>x.trim()).filter(Boolean))]}'}
]};
export const sampleCases=[
  {name:'Duplicate items',input:'Buy milk\nRead\nBuy milk',expected:'1. Buy milk\n2. Read'},
  {name:'Blank list',input:'   ',expected:''},
  {name:'Different whitespace',input:'  A\nB\n A ',expected:'1. A\n2. B'}
];

export function parseLabSource(text){
  if(typeof text!=='string'||text.length>200000)throw Error('Source JSON must be at most 200,000 characters.');
  let data;try{data=JSON.parse(text)}catch{throw Error('Invalid source JSON. Use the example format.');}
  return validateSource(data);
}
export function parseLabCases(text){
  if(typeof text!=='string'||text.length>150000)throw Error('Test JSON is too large.');
  let data;try{data=JSON.parse(text)}catch{throw Error('Invalid test JSON.');}
  if(!Array.isArray(data)||data.length<2||data.length>12)throw Error('Provide 2–12 independent test cases.');
  const cases=data.map(c=>{
    if(!c||typeof c.name!=='string'||!c.name.trim()||c.name.length>80||typeof c.input!=='string'||c.input.length>4000||typeof c.expected!=='string'||c.expected.length>8000)throw Error('Every case needs a name, input and exact expected string.');
    return {name:c.name,input:c.input,expected:c.expected};
  });
  if(new Set(cases.map(c=>c.input)).size!==cases.length)throw Error('Use distinct inputs; duplicates do not add evidence.');
  return cases;
}
export async function fingerprint(files){
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(Object.entries(files).sort())))),x=>x.toString(16).padStart(2,'0')).join('');
}
export async function executeTrial(files,input,expected,run){
  if(typeof input!=='string'||input.length>4000)throw Error('Input must be at most 4,000 characters.');
  if(expected!==null&&(typeof expected!=='string'||expected.length>8000))throw Error('Expected output must be at most 8,000 characters.');
  const start=performance.now();
  try{
    const output=await run(files,input);
    if(typeof output!=='string'||output.length>20000)throw Error('Invalid output from execution runtime.');
    return {status:expected===null?'observed':output===expected?'pass':'fail',input,expected,output,elapsedMs:Math.round(performance.now()-start)};
  }catch(error){return {status:'error',input,expected,error:String(error?.message||error).slice(0,350),elapsedMs:Math.round(performance.now()-start)};}
}
export async function executeSuite(files,cases,run,{signal,progress=()=>{}}={}){
  const sourceSHA256=await fingerprint(files),results=[];
  for(const c of cases){
    if(signal?.aborted)throw Error('Stopped. No verified receipt.');
    const result=await executeTrial(files,c.input,c.expected,run);
    if(signal?.aborted)throw Error('Stopped. No verified receipt.');
    results.push({name:c.name,...result});
    progress(results.length,cases.length);
  }
  return {version:1,sourceSHA256,createdAt:new Date().toISOString(),scope:'Only these independently supplied examples in the isolated offline JavaScript runtime; no external integrations verified.',verified:results.length>=2&&results.every(x=>x.status==='pass'),results};
}

// Local, bounded counters record whole validated suite attempts. No source,
// test inputs, outputs, secrets or goal text are persisted in this history.
export function suiteHistory(raw){
  if(!Array.isArray(raw))return [];
  return raw.filter(x=>x&&['pass','fail','stopped','error'].includes(x.status)&&Number.isInteger(x.passed)&&Number.isInteger(x.total)&&x.total>=2&&x.total<=12&&x.passed>=0&&x.passed<=x.total&&(x.status==='pass'?x.passed===x.total:x.passed<x.total)).slice(-30);
}
export function summarizeSuites(history){
  const valid=suiteHistory(history);
  const passed=valid.filter(x=>x.status==='pass').length;
  const checks=valid.filter(x=>x.status==='pass'||x.status==='fail');
  return {total:valid.length,passed,failed:valid.filter(x=>x.status==='fail').length,
    stopped:valid.filter(x=>x.status==='stopped').length,errors:valid.filter(x=>x.status==='error').length,
    checked:checks.reduce((n,x)=>n+x.total,0),passedChecks:checks.reduce((n,x)=>n+x.passed,0)};
}

export function suiteOutcome(receipt){
  const passed=receipt.results.filter(r=>r.status==='pass').length;
  return {status:receipt.verified?'pass':receipt.results.some(r=>r.status==='error')?'error':'fail',passed,total:receipt.results.length};
}

// Distinct storage keys avoid lost updates when two tabs finish concurrently.
// Sort by timestamp then unique key, prune only old entries and never overwrite
// another tab's record. No user inputs or source are retained.
const historyPrefix='smarthub.lab.suite.v2.';
export function readSuiteHistory(storage){
  const keys=[];
  for(let i=0;i<storage.length;i++){
    const key=storage.key(i);
    if(key?.startsWith(historyPrefix))keys.push(key);
  }
  return keys.sort().map(key=>{
    try{return {key,outcome:JSON.parse(storage.getItem(key))};}catch{return {key,outcome:null};}
  }).filter(x=>suiteHistory([x.outcome]).length);
}
export function appendSuiteHistory(storage,outcome,{now=Date.now(),id=crypto.randomUUID()}={}){
  if(!suiteHistory([outcome]).length)throw Error('Invalid suite outcome.');
  const key=historyPrefix+String(now).padStart(13,'0')+'.'+id;
  storage.setItem(key,JSON.stringify(outcome));
  const rows=readSuiteHistory(storage);
  for(const row of rows.slice(0,-30))storage.removeItem(row.key);
  return rows.slice(-30).map(x=>x.outcome);
}
