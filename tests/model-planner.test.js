import test from 'node:test';
import assert from 'node:assert/strict';
import {planWithModel} from '../scripts/model-planner.js';
const fixture=proposal=>async(url,opt)=>{
 assert.equal(url,'http://127.0.0.1:11434/api/chat');
 assert.equal(opt.redirect,'error');
 const req=JSON.parse(opt.body);assert.equal(req.stream,false);assert.equal(req.format,'json');assert.equal(req.messages[1].content,'Clean my list');
 return new Response(JSON.stringify({message:{content:JSON.stringify(proposal)}}));
};
test('validated model proposal is local and does not execute',async()=>{
 const p=await planWithModel('Clean my list',{fetcher:fixture({name:'Clean list',steps:[{kind:'clean'},{kind:'unique'}]})});
 assert.deepEqual(p.steps,[{kind:'clean',config:''},{kind:'unique',config:''}]);
});
test('unsupported model outputs cannot add new capabilities',async()=>{
 await assert.rejects(planWithModel('Clean my list',{fetcher:fixture({name:'Bad',steps:[{kind:'shell'}]})}));
 await assert.rejects(planWithModel('Clean my list',{fetcher:fixture({unsupported:true})}));
 await assert.rejects(planWithModel('Clean my list',{fetcher:async()=>new Response('x'.repeat(33000))}));
});
