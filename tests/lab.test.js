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
