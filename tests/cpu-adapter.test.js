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
