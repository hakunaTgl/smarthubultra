import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
import {buildWorkflowProject,buildMusicProject,zipProject} from '../workspace/project-builder.js';
import {RUNTIME_SOURCES} from '../workspace/project-sources.js';
const spec={name:'Task List Agent',goal:'Clean duplicates and make a checklist',steps:['clean','unique','checklist'].map(kind=>({kind}))};
const fixtures=[{name:'Known result',input:'A\nB\nA',expected:'1. A\n2. B'}];
function runProject(p,input){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'smarthub-project-'));
 try{
  for(const [f,content] of Object.entries(p.files)){const dest=path.join(root,f);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,content)}
  const tests=spawnSync(process.execPath,['--test','tests/agent.test.js'],{cwd:root,encoding:'utf8'});assert.equal(tests.status,0,tests.stderr+tests.stdout);
  const cli=spawnSync(process.execPath,['src/cli.js',input],{cwd:root,encoding:'utf8'});assert.equal(cli.status,0,cli.stderr);
  return {stdout:cli.stdout,outputs:fs.readdirSync(root)};
 }finally{fs.rmSync(root,{recursive:true,force:true})}
}
test('source bundle corresponds exactly to tested runtime',()=>{for(const name of ['workflow','engine','music'])assert.equal(RUNTIME_SOURCES[name],fs.readFileSync(new URL('../workspace/'+name+'.js',import.meta.url),'utf8'))});
test('generated workflow project actually runs and passes independent exported tests',()=>{
 const p=buildWorkflowProject(spec,fixtures);assert.equal(runProject(p,fixtures[0].input).stdout,'1. A\n2. B\n');assert.ok(p.files['ARCHITECTURE.md']);assert.ok(p.files['evidence/verification.json']);assert.equal(Buffer.from(zipProject(p)).readUInt32LE(0),0x04034b50);
});
test('failed case prevents generating a project',()=>assert.throws(()=>buildWorkflowProject(spec,[{...fixtures[0],expected:'wrong'}])));
test('generated music project creates actual WAV and passes its tests',()=>{
 const p=buildMusicProject('Music Composer','Create instrumental','Make a song');const r=runProject(p,'Make a dance song');assert.ok(r.outputs.some(x=>x.endsWith('.wav')));assert.ok(JSON.parse(r.stdout).evidence.durationSeconds>10);
});

test('all twelve accepted large newline or multibyte fixtures are downloadable',()=>{
 const echo={name:'Large fixture',steps:[{kind:'echo'}]};
 for(const input of ['x'+'\n'.repeat(9999),'x'+'\u0000'.repeat(9999),'x'+'界'.repeat(9999)]){
  const cases=Array.from({length:12},(_,i)=>({name:'case '+i,input,expected:input}));
  const p=buildWorkflowProject(echo,cases);
  const zip=zipProject(p);
  assert.ok(zip.byteLength>500000);
  assert.equal(Buffer.from(zip).readUInt32LE(0),0x04034b50);
  assert.equal(Buffer.from(zip).readUInt32LE(zip.length-22),0x06054b50);
 }
});
test('oversized or invalid project archive is rejected before download',()=>{
 assert.throws(()=>zipProject({slug:'../escape',files:{'README.md':'x'}}),/Invalid project directory/);
 assert.throws(()=>zipProject({slug:'large',files:{'note.txt':'x'.repeat(8*1024*1024+1)}}),/bounded export size/);
 assert.throws(()=>zipProject({slug:'large',files:{'one.txt':'x'.repeat(7*1024*1024),'two.txt':'x'.repeat(7*1024*1024)}}),/bounded export size/);
});
