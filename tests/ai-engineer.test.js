import test from 'node:test';
import assert from 'node:assert/strict';
import {buildAI,proposeAI,validatePlan,validateSource,packageAI} from '../scripts/ai-engineer.js';
import {runIsolated} from '../scripts/ai-sandbox.js';
import {zipProject} from '../workspace/project-builder.js';
const goal='Convert words into a title with a word count.';
const plan={goal,name:'Title counter',summary:'Title and count',architecture:['Normalize, count, format'],assumptions:['Blank input returns zero'],cases:[{name:'Two words',input:'hello world',expected:'Hello World (2)'},{name:'Blank',input:'',expected:' (0)'}]};
const source={files:[{path:'src/main.js',content:'import {format} from "./format.js"; export function run(s){return format(s)}'},{path:'src/format.js',content:'export function format(s){const w=s.trim().split(/\\s+/).filter(Boolean); return w.map(x=>x[0].toUpperCase()+x.slice(1)).join(" ")+" ("+w.length+")"}'}]};
function fixture(answers,observe=()=>{}){
  let i=0;return async(url,opts)=>{
    assert.equal(url,'http://127.0.0.1:11434/api/chat');assert.equal(opts.redirect,'error');observe(JSON.parse(opts.body));
    if(i>=answers.length)throw Error('Unexpected retry');
    return new Response(JSON.stringify({message:{content:JSON.stringify(answers[i++])}}));
  };
}
test('architect model receives raw idea and returns structured reviewed plan',async()=>{
  const result=await proposeAI(goal,{fetcher:fixture([plan],body=>assert.equal(body.messages[1].content,goal))});
  assert.equal(result.plan.name,plan.name);assert.deepEqual(result.plan.cases,plan.cases);
});
test('clarification and unsupported proposals are not verification',async()=>{
  assert.deepEqual((await proposeAI(goal,{fetcher:fixture([{question:'Which format?'}])})).plan,{question:'Which format?'});
  await assert.rejects(proposeAI(goal,{fetcher:fixture([{unsupported:true}])}),/outside/);
});
test('strict files and reviewed cases reject duplicates and invalid paths',()=>{
  for(const path of ['../main.js','src/../main.js','src/.hidden.js','package.json','src/a/b.js','src/MAIN.js'])assert.throws(()=>validateSource({files:[{path,content:'x'}]}));
  assert.throws(()=>validateSource({files:[source.files[0],source.files[0]]}));
  assert.throws(()=>validatePlan({...plan,cases:[plan.cases[0],plan.cases[0]]},goal));
});
test('original multi-file bot runs without host functions',async()=>{
  const files=validateSource(source);assert.equal(await runIsolated(files,'one two three'),'One Two Three (3)');
  assert.equal(await runIsolated({'src/main.js':'export function run(){return [typeof process,typeof require,typeof fetch,typeof WebSocket].join(",")}'},''),'undefined,undefined,undefined,undefined');
});
test('isolated runner denies host modules and terminates stuck source',async()=>{
  for(const code of ['import fs from "node:fs";export function run(){return ""}','import x from "./missing.js";export function run(){return ""}','export function run(){while(true){}}','export function run(){return Promise.resolve("x")}','export function run(){return 12}']){
    await assert.rejects(runIsolated({'src/main.js':code},'',{budgetMs:60}));
  }
});
test('repair loop tests exact reviewed fixtures without transmitting expected values to coder',async()=>{
  const bad={files:[{path:'src/main.js',content:'export function run(){return "wrong"}'}]};
  const calls=[];
  const result=await buildAI(plan,{fetcher:fixture([bad,source],b=>calls.push(b))});
  assert.equal(result.verified,true);assert.equal(result.attempts.length,2);assert.equal(result.attempts[0].passed,0);assert.equal(result.attempts[1].passed,2);
  assert.ok(!calls[0].messages[1].content.includes('Hello World (2)'));
  assert.ok(!calls[1].messages.at(-1).content.includes('Hello World (2)'));
  assert.equal(result.results[0].output,'Hello World (2)');
  const project=await packageAI(result);
  assert.ok(project.files['runner/sandbox.js']);assert.ok(project.files['tests/acceptance.test.js']);assert.ok(zipProject(project).length>1000);
  assert.equal(JSON.parse(project.files['evidence/verification.json']).sourceSHA256,result.sourceSHA256);
});
test('failed repair loop remains failed and cannot package',async()=>{
  const bad={files:[{path:'src/main.js',content:'export function run(){return "wrong"}'}]};
  const r=await buildAI(plan,{fetcher:fixture([bad,bad,bad])});
  assert.equal(r.verified,false);assert.equal(r.attempts.length,3);await assert.rejects(packageAI(r),/No verified/);
});
test('model transport failure does not manufacture code or retry',async()=>{
  let calls=0;await assert.rejects(buildAI(plan,{fetcher:async()=>{calls++;throw Error('offline');}}),/offline/);assert.equal(calls,1);
});
test('shared provider-neutral core verifies independently and agrees on browser SHA256',async()=>{
 const {buildWith,packageWith}=await import('../workspace/ai-core.js');
 const out=await buildWith(plan,{complete:async()=>({model:'synthetic browser adapter',proposal:source}),run:runIsolated,digest:async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),n=>n.toString(16).padStart(2,'0')).join('')});
 const local=await buildAI(plan,{fetcher:fixture([source])});
 assert.equal(out.verified,true);assert.equal(out.sourceSHA256,local.sourceSHA256);
 const p=packageWith(out,'// runner source fixture');assert.equal(p.files['src/main.js'],source.files[0].content);
});
test('malformed model JSON is a repairable candidate, not an accepted package',async()=>{
 let calls=0;const fetcher=async()=>new Response(JSON.stringify({message:{content:calls++===0?'not JSON':JSON.stringify(source)}}));
 const result=await buildAI(plan,{fetcher});assert.equal(result.verified,true);assert.match(result.attempts[0].error,/source files/);assert.equal(result.attempts.length,2);
});
test('latest blueprint read wins regardless of completion order; typing cancels a pending read',async()=>{
 const {createBlueprintReader}=await import('../workspace/ai-blueprint.js');
 const reader=createBlueprintReader();let a,b;
 const first=reader.read({size:3,text:()=>new Promise(r=>{a=r})});
 const second=reader.read({size:3,text:()=>new Promise(r=>{b=r})});
 a('old');assert.deepEqual(await first,{stale:true});assert.equal(reader.isPending(),true);
 b('new');assert.deepEqual(await second,{text:'new'});assert.equal(reader.isPending(),false);
 let c;const third=reader.read({size:3,text:()=>new Promise(r=>{c=r})});
 reader.cancel();c('old');assert.deepEqual(await third,{stale:true});
});

test('identical failed code is not executed twice and third attempt can recover',async()=>{
  const {buildWith}=await import('../workspace/ai-core.js');
  const {createHash}=await import('node:crypto');
  const bad={files:[{path:'src/main.js',content:'export function run(){return "wrong"}'}]};
  const answers=[bad,bad,source];let calls=0,executions=0;
  const result=await buildWith(plan,{complete:async()=>({model:'fixture',proposal:answers[calls++]}),run:async(f,i)=>{executions++;return runIsolated(f,i);},digest:s=>createHash('sha256').update(s).digest('hex')});
  assert.equal(result.verified,true);assert.equal(executions,4);assert.equal(result.attempts[1].status,'duplicate');
});
test('repair keeps the highest-scoring predecessor, not an expanding transcript or test data',async()=>{
  const bad={files:[{path:'src/main.js',content:'export function run(){return "wrong"}'}]};
  const partial={files:[{path:'src/main.js',content:'export function run(input){return input ? "incorrect" : " (0)"}'}]};
  const calls=[];const result=await buildAI({...plan,cases:plan.cases.map(c=>({...c,name:'SECRET '+c.expected}))},{fetcher:fixture([partial,bad,source],b=>calls.push(b))});
  assert.equal(result.verified,true);
  assert.equal(calls[2].messages.length,4);
  assert.equal(calls[2].messages[2].content,JSON.stringify(partial));
  assert.ok(!calls[2].messages.at(-1).content.includes('SECRET'));
  assert.ok(!calls[2].messages.at(-1).content.includes('hello world'));
  assert.ok(!calls[2].messages.at(-1).content.includes('Hello World (2)'));
});

test('malformed architectural proposal gets one bounded recovery; unsupported goals do not retry',async()=>{
  const calls=[];const r=await proposeAI(goal,{fetcher:fixture([{},plan],b=>calls.push(b))});
  assert.equal(r.plan.name,plan.name);assert.equal(calls.length,2);
  assert.equal(calls[1].messages.length,3);
  let rejected=0;await assert.rejects(proposeAI(goal,{fetcher:fixture([{unsupported:true}],()=>rejected++)}),/outside/);
  assert.equal(rejected,1);
});
