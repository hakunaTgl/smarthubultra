import test from 'node:test';
import assert from 'node:assert/strict';
import {sampleSource,sampleCases,parseLabSource,parseLabCases,executeTrial,executeSuite,fingerprint} from '../workspace/lab-core.js';
import {runIsolated} from '../scripts/ai-sandbox.js';

const source=()=>parseLabSource(JSON.stringify(sampleSource));
const cases=()=>parseLabCases(JSON.stringify(sampleCases));
test('runtime lab executes genuine multi-file source and binds receipts to exact bytes',async()=>{
  const f=source(),r=await executeSuite(f,cases(),runIsolated);
  assert.equal(r.verified,true);assert.equal(r.results.length,3);
  assert.equal(r.results[0].output,'1. Buy milk\n2. Read');
  assert.equal(r.sourceSHA256,await fingerprint(f));
  const edited={...f,'src/main.js':f['src/main.js']+'\n// changed'};
  assert.notEqual(await fingerprint(edited),r.sourceSHA256);
});
test('incorrect expectations, runtime errors and observation are not verified',async()=>{
  const f=source(),c=cases();c[0].expected='wrong';
  assert.equal((await executeSuite(f,c,runIsolated)).verified,false);
  assert.equal((await executeTrial(f,'A',null,runIsolated)).status,'observed');
  const broken={'src/main.js':'export function run(){while(true){}}'};
  const r=await executeTrial(broken,'','', (files,input)=>runIsolated(files,input,{budgetMs:35}));
  assert.equal(r.status,'error');
});
test('independent suite requires distinct bounded tests; restricts untrusted source',()=>{
  assert.throws(()=>parseLabCases(JSON.stringify([sampleCases[0],sampleCases[0]])),/distinct/);
  assert.throws(()=>parseLabCases('[]'),/2–12/);
  assert.throws(()=>parseLabCases(JSON.stringify([{name:'a',input:'x',expected:5},sampleCases[1]])));
  assert.throws(()=>parseLabSource(JSON.stringify({files:[{path:'../main.js',content:'x'}]})));
});
test('stopped suite cannot issue a verified receipt',async()=>{
  const controller=new AbortController();
  await assert.rejects(executeSuite(source(),cases(),async()=>{controller.abort();return 'anything'},{signal:controller.signal}),/Stopped/);
});

test('suite session reuses one worker across independent cases and shuts down on Stop',async()=>{
  const {createLabSession}=await import('../workspace/lab-session.js');
  const ctl=new AbortController();let starts=0,stops=0;
  const session=createLabSession(()=>{starts++;return {terminate(){stops++},postMessage({files,input}){runIsolated(files,input).then(output=>this.onmessage({data:{output}}),e=>this.onmessage({data:{error:e.message}}));}}},{signal:ctl.signal});
  const r=await executeSuite(source(),cases(),session.run);
  assert.equal(r.verified,true);assert.equal(starts,1);assert.equal(stops,0);
  ctl.abort();assert.equal(stops,1);await assert.rejects(session.run(source(),'A'),/closed/);
  session.close();assert.equal(stops,1);
});
test('failed case does not close healthy worker; timeout closes it without hanging',async()=>{
  const {createLabSession}=await import('../workspace/lab-session.js');let starts=0,stops=0;
  const s=createLabSession(()=>{starts++;return {terminate(){stops++},postMessage({input}){if(input==='fail')this.onmessage({data:{error:'failed'}});if(input==='ok')this.onmessage({data:{output:'ok'}});}}},{timeoutMs:25});
  await assert.rejects(s.run({},'fail'),/failed/);assert.equal(await s.run({},'ok'),'ok');
  await assert.rejects(s.run({},'hang'),/timed out/);await assert.rejects(s.run({},'ok'),/closed/);
  assert.equal(starts,1);assert.equal(stops,1);
});
test('suite reuse does not share mutable state between cases',async()=>{
  const f={'src/main.js':'let count=0;export function run(){return String(++count)}'};
  const r=await executeSuite(f,[{name:'a',input:'a',expected:'1'},{name:'b',input:'b',expected:'1'}],runIsolated);
  assert.equal(r.verified,true);
});
test('rolling ratio counts failures and stops, excludes observations and invalid records',async()=>{
  const {suiteHistory,summarizeSuites}=await import('../workspace/lab-core.js');
  const records=[{status:'pass',passed:3,total:3},{status:'fail',passed:2,total:3},{status:'stopped',passed:0,total:3},{status:'error',passed:0,total:2},{status:'observed',passed:1,total:1},{status:'pass',passed:1,total:3}];
  assert.deepEqual(summarizeSuites(records),{total:4,passed:1,failed:1,stopped:1,errors:1,checked:6,passedChecks:5});
  assert.equal(suiteHistory(Array(45).fill(records[0])).length,30);
});

test('runtime errors count separately and do not inflate completed exact checks',async()=>{
  const {suiteOutcome,summarizeSuites}=await import('../workspace/lab-core.js');
  const record=await executeSuite(source(),cases(),async()=>{throw Error('worker timed out')});
  const outcome=suiteOutcome(record);assert.equal(outcome.status,'error');
  assert.deepEqual(summarizeSuites([outcome]),{total:1,passed:0,failed:0,stopped:0,errors:1,checked:0,passedChecks:0});
});
test('distinct storage keys preserve failed and passing suites across tabs and prune older history',async()=>{
  const {appendSuiteHistory,readSuiteHistory,summarizeSuites}=await import('../workspace/lab-core.js');
  const records=new Map();const storage={get length(){return records.size},key:i=>[...records.keys()][i],getItem:k=>records.get(k),setItem:(k,v)=>records.set(k,v),removeItem:k=>records.delete(k)};
  const fail={status:'fail',passed:1,total:2},pass={status:'pass',passed:2,total:2};
  appendSuiteHistory(storage,fail,{now:1,id:'tab-a'});
  appendSuiteHistory(storage,pass,{now:1,id:'tab-b'});
  let m=summarizeSuites(readSuiteHistory(storage).map(x=>x.outcome));assert.equal(m.total,2);assert.equal(m.passed,1);assert.equal(m.failed,1);
  for(let i=2;i<32;i++)appendSuiteHistory(storage,pass,{now:i,id:'tab-b'});
  assert.equal(storage.length,30);assert.equal(readSuiteHistory(storage).length,30);
});
