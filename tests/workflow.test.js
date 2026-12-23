import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeWorkflow,suggestWorkflow,executeWorkflow,runSuite,successfulPayload} from '../workspace/workflow.js';
const flow=(...kinds)=>({name:'Workflow test',goal:'',steps:kinds.map(kind=>({kind,config:''}))});
test('goal suggestion composes reusable steps but rejects ambiguous or unsupported goals',()=>{
 assert.deepEqual(suggestWorkflow('Clean duplicates and make a checklist').map(x=>x.kind),['clean','unique','checklist']);
 assert.throws(()=>suggestWorkflow('send a text externally'));
 assert.throws(()=>suggestWorkflow('count tasks as a checklist'));
});
test('actual composed data payload is correct',()=>{
 const r=executeWorkflow(flow('clean','unique','sort','payload'),' b\na\nb ');
 assert.deepEqual(JSON.parse(r.output),{type:'local_text',text:'a\nb'});
 assert.equal(r.trace.length,4);
});
test('bad JSON blocks workflow and does not execute subsequent stages',()=>{
 const r=executeWorkflow(flow('json','payload'),'not json');
 assert.equal(r.output,null); assert.equal(r.status,'blocked'); assert.equal(r.trace.length,1);
});
test('required text gates downstream activity',()=>{
 const f=flow('require-text','payload');f.steps[0].config='approved';
 assert.equal(executeWorkflow(f,'pending').status,'blocked');
 assert.equal(executeWorkflow(f,'approved').status,'executed');
});
test('suite counts failures and blocked cases in denominator',()=>{
 const r=runSuite(flow('json'),[{input:'{"x":1}',expected:'{\n  "x": 1\n}'},{input:'{}',expected:'wrong'},{input:'bad',expected:'bad'}]);
 assert.deepEqual(r.counts,{pass:1,fail:1,blocked:1});assert.equal(r.successRate,33.33);
 assert.throws(()=>successfulPayload(r));
});
test('export only after replay; forged verdict rejected',()=>{
 const r=runSuite(flow('echo'),[{input:'a',expected:'a'}]);
 assert.equal(successfulPayload(r).verification.passed,1);
 r.checks[0].output='forged';r.checks[0].expected='forged';
 assert.throws(()=>successfulPayload(r));
});
test('bounded validated stages and cases reject invalid data',()=>{
 assert.throws(()=>normalizeWorkflow(flow('constructor')));
 assert.throws(()=>normalizeWorkflow(flow(...Array(9).fill('echo'))));
 assert.throws(()=>runSuite(flow('echo'),Array(13).fill({input:'a',expected:'a'})));
 assert.throws(()=>runSuite(flow('echo'),[{input:'x'.repeat(10001),expected:'a'}]));
 assert.throws(()=>normalizeWorkflow(flow('require-text')));
});
test('structured output handles literal HTML as data',()=>{
 const r=executeWorkflow(flow('payload'),'<script>test</script>');
 assert.equal(JSON.parse(r.output).text,'<script>test</script>');
});
