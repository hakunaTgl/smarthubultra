import test from 'node:test';
import assert from 'node:assert/strict';
import {compose,renderWav,verifyWav,validateScore,musicReceipt,needsMusicTemplate} from '../workspace/music.js';
import {executeBot} from '../workspace/engine.js';
test('user prompt yields a playable structured non-silent instrumental',()=>{
 const {wav,receipt}=musicReceipt({id:'m',name:'Music ai'},'Make a song ','user-test');
 assert.equal(receipt.verdict,'pass');assert.ok(receipt.verification.durationSeconds>15);
 assert.equal(receipt.verification.sampleRate,22050);assert.ok(receipt.verification.rms>.01);
 assert.equal(Buffer.from(wav).subarray(0,4).toString(),'RIFF');
});
test('variation changes notes; mood changes tempo',()=>{
 const a=compose('Make a song','a'),b=compose('Make a song','b');
 assert.notDeepEqual(a.notes,b.notes);assert.equal(compose('chill instrumental').bpm,86);assert.equal(compose('dance song').bpm,124);
 assert.deepEqual(a,compose('Make a song','a'));
});
test('audio contract rejects silence and malformed score',()=>{
 const score=compose('Make a song');const wav=renderWav(score);
 new Uint8Array(wav,44).fill(0);assert.throws(()=>verifyWav(wav,score));assert.throws(()=>renderWav({...score,notes:[]}));
});
test('detects user template mismatch without treating arbitrary text as music',()=>{
 assert(needsMusicTemplate('Music ai','The Analysis and creates trending songs','Make a song '));
 assert(!needsMusicTemplate('Data count','Count words','hello world'));
 assert.throws(()=>executeBot({name:'Music ai',template:'music'},'Make a song'));
});

test('every sampled melody variation remains within the validated pitch range',()=>{
 const failing=compose('Make a dance song','seed-1');
 assert.doesNotThrow(()=>validateScore(failing));
 assert.ok(verifyWav(renderWav(failing),failing).rms>.01);
 for(const prompt of ['Make a dance song','Make a chill song','Make a song'])for(let i=0;i<1000;i++){
   const score=compose(prompt,'seed-'+i);
   assert.doesNotThrow(()=>validateScore(score),prompt+' seed-'+i);
 }
});
