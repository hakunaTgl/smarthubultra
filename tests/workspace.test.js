import test from 'node:test';
import assert from 'node:assert/strict';
import {executeBot, normalizeBot, runWithReceipt, importBlueprint} from '../workspace/engine.js';
const bot=(template,config='')=>({id:'test',name:'Test bot',purpose:'',template,config});
test('six templates return real, deterministic outputs',()=>{
  assert.equal(executeBot(bot('echo'),'hello'),'hello');
  assert.equal(executeBot(bot('greeting'),'Tylor'),'Welcome, Tylor!');
  assert.deepEqual(JSON.parse(executeBot(bot('analytics'),'one two\nthree')),{words:3,characters:13,lines:2});
  assert.equal(executeBot(bot('checklist'),'a\n\nb'),'1. a\n2. b');
  assert.equal(executeBot(bot('support','Hello | Welcome'),'HELLO'),'Welcome');
  assert.equal(executeBot(bot('support','Hello | Welcome'),'unknown'),'No matching answer. Human review needed.');
  assert.equal(executeBot(bot('notification'),'Note'),'Draft: Note');
});
test('receipt derives verdict from actual output',()=>{
  assert.equal(runWithReceipt(bot('echo'),'a','a').verdict,'pass');
  assert.equal(runWithReceipt(bot('echo'),'a','b').verdict,'fail');
  assert.equal(runWithReceipt(bot('echo'),'a','').verdict,'executed');
});
test('reject malformed and unsupported blueprints',()=>{
  assert.throws(()=>normalizeBot(bot('missing')));
  assert.throws(()=>normalizeBot(bot('support','invalid')));
  assert.throws(()=>importBlueprint({version:2,bot:bot('echo')}));
  assert.throws(()=>executeBot(bot('echo'),''));
  assert.throws(()=>executeBot(bot('echo'),'x'.repeat(10001)));
  assert.deepEqual(importBlueprint({version:1,bot:bot('echo')}),normalizeBot(bot('echo')));
});
