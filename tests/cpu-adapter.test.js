import test from 'node:test';
import assert from 'node:assert/strict';
import {decodeModelProposal,checkPrompt} from '../workspace/cpu-adapter.js';
const reply=content=>[{generated_text:[{role:'user',content:'test'},{role:'assistant',content}]}];
test('CPU reply parsing only accepts a complete JSON object',()=>{
  assert.deepEqual(decodeModelProposal(reply('{"name":"bot"}')),{name:'bot'});
  assert.deepEqual(decodeModelProposal(reply('```json\n{"name":"bot"}\n```')),{name:'bot'});
  for(const s of ['Hello {"name":"bot"}','{"name":','[]','null'])assert.equal(decodeModelProposal(reply(s)),null);
  assert.equal(decodeModelProposal([{generated_text:[{role:'user',content:'{"name":"bot"}'}]}]),null);
});
test('CPU context budget is bounded',()=>{
  assert.doesNotThrow(()=>checkPrompt([{role:'system',content:'spec'},{role:'user',content:'idea'}]));
  assert.throws(()=>checkPrompt([{role:'system',content:'spec'},{role:'user',content:'x'.repeat(22001)}]),/context budget/);
});
test('pure code fence only becomes a source package for coding requests',()=>{
  const s='```javascript\nreturn input;\n```';
  assert.equal(decodeModelProposal(reply(s)),null);
  assert.deepEqual(decodeModelProposal(reply(s),{coding:true}),{files:[{path:'src/main.js',content:'export function run(input) {\nreturn input;\n}'}]});
  assert.equal(decodeModelProposal(reply('Here is code '+s),{coding:true}),null);
});

test('a named standalone generated function receives a deterministic entrypoint',()=>{
 const s='```javascript\nfunction dedupe(input){return [...new Set(input.split("\\n"))].join("\\n")}\n```';
 const out=decodeModelProposal(reply(s),{coding:true});
 assert.match(out.files[0].content,/export function run\(input\)\{return dedupe\(input\)\}/);
});
