import {executeBot, normalizeBot, TEMPLATES} from './engine.js';

const MAX_INPUT=10000, MAX_OUTPUT=20000, MAX_STEPS=8, MAX_CASES=12;
const own=(obj,key)=>Object.hasOwn(obj,key);
const fail=msg=>{throw new Error(msg)};
function str(v,max,label,empty=false){
  if(typeof v!=='string'||v.length>max||(!empty&&!v.trim())) fail(label+' is missing or too long.');
  return v;
}
const creators={
  clean: {label:'Clean lines',run:s=>s.split(/\r?\n/u).map(x=>x.trim()).filter(Boolean).join('\n')},
  unique: {label:'Remove duplicate lines',run:s=>[...new Set(s.split('\n').filter(Boolean))].join('\n')},
  sort: {label:'Sort lines',run:s=>s.split('\n').sort().join('\n')},
  json: {label:'Format JSON',run:s=>JSON.stringify(JSON.parse(s),null,2)},
  payload: {label:'Create JSON data payload',run:s=>JSON.stringify({type:'local_text',text:s})},
  'require-text': {label:'Require text',run:(s,c)=>{if(!s.includes(c))fail('Required text was not present.');return s}},
};
export const STEPS=Object.freeze({...Object.fromEntries(Object.entries(TEMPLATES).filter(([id])=>id!=='music').map(([id,t])=>[id,t.label])),...Object.fromEntries(Object.entries(creators).map(([id,t])=>[id,t.label]))});
export function normalizeWorkflow(raw){
  if(!raw||typeof raw!=='object'||Array.isArray(raw)) fail('Invalid workflow.');
  const name=str(raw.name,70,'Workflow name').trim();
  const goal=str(raw.goal??'',500,'Goal',true).trim();
  if(!Array.isArray(raw.steps)||!raw.steps.length||raw.steps.length>MAX_STEPS) fail('Use one to eight stages.');
  const steps=raw.steps.map(step=>{
    if(!step||typeof step!=='object'||!own(STEPS,step.kind)) fail('Unknown stage.');
    const config=str(step.config??'',2000,'Stage configuration',true);
    if(step.kind==='require-text')str(config,2000,'Required text');
    if(step.kind==='support')normalizeBot({name:'Workflow stage',template:'support',config});
    return {kind:step.kind,config:['support','require-text'].includes(step.kind)?config:''};
  });
  return {name,goal,steps};
}
export function normalizeCases(raw){
  if(!Array.isArray(raw)||!raw.length||raw.length>MAX_CASES)fail('Add one to twelve test cases.');
  return raw.map((c,index)=>{
    if(!c||typeof c!=='object'||Array.isArray(c))fail('Invalid test case.');
    return {name:str(c.name??'Case '+(index+1),70,'Case name'),input:str(c.input,MAX_INPUT,'Input'),expected:str(c.expected,MAX_OUTPUT,'Expected result',true)};
  });
}
export function suggestWorkflow(goal){
  str(goal,500,'Goal');
  if(/\b(?:must\s+contain|require|unless|stop\s+if|doesn['’]t\s+contain|does\s+not\s+contain)\b/i.test(goal))fail('Conditional goals require a reviewed guard. Use Create from an idea, or configure a Require text stage manually.');
  const match=[
    [/\b(?:dedup(?:licate)?|duplicates?|unique|clean|organize)\b/i,['clean','unique']],
    [/\b(?:sort|alphabetize)\b/i,['sort']],
    [/\b(?:checklist|to.do|tasks)\b/i,['checklist']],
    [/\b(?:count|analytics|statistics)\b/i,['analytics']],
    [/\b(?:format|pretty.print|validate)\s+json\b/i,['json']],
    [/\b(?:draft|notification)\b/i,['notification']],
    [/\b(?:payload|package)\b/i,['payload']],
    [/\b(?:echo|unchanged)\b/i,['echo']]
  ].filter(([re])=>re.test(goal)).flatMap(([,kinds])=>kinds);
  if(!match.length)fail('No supported goal recognized. Choose stages manually.');
  const stages=[...new Set(match)];
  // Incompatible transformations are not silently combined.
  if((stages.includes('echo')&&stages.length>1)||(stages.includes('json')&&stages.some(x=>!['json','payload'].includes(x)))||
     (stages.includes('analytics')&&stages.includes('notification'))||
     (stages.includes('checklist')&&stages.includes('analytics'))) fail('That goal combines different outputs. Choose the stage order manually.');
  return stages.map(kind=>({kind,config:''}));
}
export function executeWorkflow(raw,input){
  const workflow=normalizeWorkflow(raw);
  str(input,MAX_INPUT,'Input');
  const trace=[]; let result=input;
  for(let i=0;i<workflow.steps.length;i++){
    const {kind,config}=workflow.steps[i];
    try{
      if(result.length>MAX_INPUT)fail('Intermediate data exceeds processing limit.');
      const next=own(creators,kind)?creators[kind].run(result,config):executeBot({name:'Workflow stage',template:kind,config},result);
      str(next,MAX_OUTPUT,'Stage output',true);
      result=next;
      trace.push({stage:i+1,kind,status:'executed',characters:result.length});
    }catch(error){
      trace.push({stage:i+1,kind,status:'blocked',reason:String(error.message).slice(0,300)});
      return {status:'blocked',output:null,trace};
    }
  }
  return {status:'executed',output:result,trace};
}
export function runSuite(raw,rawCases){
  const workflow=normalizeWorkflow(raw),cases=normalizeCases(rawCases),start=performance.now();
  const checks=cases.map(c=>{
    const r=executeWorkflow(workflow,c.input);
    return {...c,...r,verdict:r.status==='blocked'?'blocked':r.output===c.expected?'pass':'fail'};
  });
  const counts={pass:0,fail:0,blocked:0};
  checks.forEach(c=>counts[c.verdict]++);
  return {version:1,id:crypto.randomUUID(),at:new Date().toISOString(),workflow,checks,counts,
    successRate:Math.floor(counts.pass/checks.length*10000)/100,durationMs:Math.max(0,Math.round((performance.now()-start)*100)/100)};
}
export function successfulPayload(report){
  if(!report||!Array.isArray(report.checks)||!report.checks.length||report.checks.some(c=>c.verdict!=='pass'||c.output!==c.expected||c.status!=='executed'))fail('Payload release requires every test case to pass.');
  // Replay independently of the stored verdict before exporting.
  const fresh=runSuite(report.workflow,report.checks.map(({name,input,expected})=>({name,input,expected})));
  if(fresh.counts.pass!==fresh.checks.length||fresh.checks.some((c,i)=>c.output!==report.checks[i].output))fail('Replay did not match the recorded results.');
  return {version:1,kind:'verified-local-workflow-data',receiptId:report.id,at:fresh.at,workflow:fresh.workflow,
    results:fresh.checks.map(({name,output})=>({name,output})),verification:{method:'exact-output-replay',passed:fresh.counts.pass,total:fresh.checks.length}};
}
