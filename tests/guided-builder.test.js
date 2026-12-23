import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {inferGoal,suggestedCases,buildGuidedProject,executeWorkflow} from '../workspace/guided-builder.js';
import {suggestWorkflow} from '../workspace/workflow.js';
import {zipProject} from '../workspace/project-builder.js';
const make=goal=>{const p=inferGoal(goal);assert.equal(p.kind,'workflow',p.message);return {...p,...suggestedCases(p.workflow)}};
test('short goals select actual output rather than requiring configuration',()=>{
 const examples=[
  ['organize my tasks','  A\nB\nA ','1. A\n2. B'],
  ['welcome guests','Morgan','Welcome, Morgan!'],
  ['notification draft','Come at 7','Draft: Come at 7'],
  ['notification draft, do not send it','Come at 7','Draft: Come at 7'],
  ['word count','Hi there','{"words":2,"characters":8,"lines":1}'],
  ['clean duplicates and sort and export JSON',' b\na\nb ','{"type":"local_text","text":"a\\nb"}'],
  ['format JSON','{"x":1}','{\n  "x": 1\n}']
 ];
 for(const [goal,input,expected] of examples){const p=make(goal);assert.equal(executeWorkflow(p.workflow,input).output,expected);assert.ok(zipProject(buildGuidedProject(p)).length>100);}
 assert.equal(inferGoal('Music AI').kind,'music');assert.ok(zipProject(buildGuidedProject(inferGoal('Music AI'))).length>100);
});
test('conditional goal preserves the required gate, output contract and held-out cases',()=>{
 const goal="Clean up a rehearsal checklist. If it doesn’t contain Soundcheck, stop. Otherwise deduplicate and alphabetize the lines, and package it as JSON.";
 const p=make(goal);
 assert.deepEqual(p.workflow.steps.map(s=>s.kind),['clean','require-text','unique','sort','payload']);
 assert.equal(p.workflow.steps[1].config,'Soundcheck');
 assert.equal(executeWorkflow(p.workflow,'  Soundcheck \nCue lights\n  \nCue lights ').output,'{"type":"local_text","text":"Cue lights\\nSoundcheck"}');
 assert.equal(executeWorkflow(p.workflow,'Zebra cue\nSoundcheck\nCue lights\nSoundcheck').output,'{"type":"local_text","text":"Cue lights\\nSoundcheck\\nZebra cue"}');
 const negative=executeWorkflow(p.workflow,'Cue lights\nClose room');assert.equal(negative.output,null);assert.equal(negative.trace.length,2);
 assert.throws(()=>suggestWorkflow(goal),/Conditional goals/);
 const project=buildGuidedProject(p);assert.ok(project.files['tests/rejections.json']);const temp=fs.mkdtempSync(path.join(os.tmpdir(),'guided-bot-'));
 try{
  for(const [name,content] of Object.entries(project.files)){const dest=path.join(temp,name);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,content);}
  const result=spawnSync(process.execPath,['--test','tests/agent.test.js'],{cwd:temp,encoding:'utf8'});assert.equal(result.status,0,result.stdout+result.stderr);
  const cli=spawnSync(process.execPath,['src/cli.js'],{cwd:temp,input:'Cue lights\nClose room',encoding:'utf8'});assert.equal(cli.status,1);assert.equal(cli.stdout,'');
 }finally{fs.rmSync(temp,{recursive:true,force:true})}
});
test('quoted condition, unknown requirements, and ambiguous outputs are explicit',()=>{
 const p=make('Clean duplicates; must contain "Ready to go"; export JSON');assert.equal(p.workflow.steps[1].config,'Ready to go');
 for(const goal of ['magic bot','make a song and send it','welcome guests and sends messages automatically','music AI makes trending songs','predict trends in music','make a checklist and count words','clean lines unless ready','make music with vocals','must contain Ready to go','Clean lines; must contain "Ready" and must contain "Approved"; export JSON','Must contain "Ready" and stop if it contains "Cancelled"; export JSON','Must contain "Ready" and "Approved"; export JSON','Must contain Ready or Approved; export JSON','Clean duplicate lines; must contain "Ready"; must contain "Approved"; export JSON','Must contain "Ready" and Approved; export JSON','Must contain "Ready" & "Approved"; export JSON','If it doesn’t contain Soundcheck, then draft a notification','Sort lines when approved'])assert.equal(inferGoal(goal).kind,'clarify',goal);
 assert.equal(inferGoal('FAQ assistant').needsFaq,true);
 const faq=inferGoal('FAQ assistant','What time? | Seven');const f={...faq,...suggestedCases(faq.workflow)};assert.equal(executeWorkflow(f.workflow,'what time?').output,'Seven');assert.ok(buildGuidedProject(f).files['workflow.json']);
});
test('tests cannot be passed by changing the displayed verdict or accepting wrong expectations',()=>{
 const p=make('Clean duplicates and export JSON');
 assert.throws(()=>buildGuidedProject(p,[{...p.cases[0],expected:'wrong'}]),/requires every test/);
 const guarded=make('Clean duplicates; must contain Soundcheck; export JSON');
 const stripped={...guarded,workflow:{...guarded.workflow,steps:guarded.workflow.steps.filter(s=>s.kind!=='require-text')}};
 assert.throws(()=>buildGuidedProject(stripped,guarded.cases,guarded.rejections),/Expected rejection failed/);
});

test('required text remains data, never a requested operation',()=>{
 for(const literal of ['notification','sort','Welcome','post','if approved or cancelled','music','forecast']){
  const p=make('Clean duplicate lines; must contain "'+literal+'"; export JSON');
  assert.deepEqual(p.workflow.steps.map(s=>s.kind),['clean','require-text','unique','payload'],literal);
  assert.equal(p.workflow.steps[1].config,literal);
  const raw='Zebra\n'+literal+'\nZebra';
  assert.equal(executeWorkflow(p.workflow,raw).output,JSON.stringify({type:'local_text',text:'Zebra\n'+literal}));
  assert.equal(executeWorkflow(p.workflow,'Cue lights').status,'blocked');
  assert.ok(buildGuidedProject(p).files['tests/rejections.json']);
 }
 assert.throws(()=>inferGoal('FAQ assistant','Malformed answer'));// caller must leave editor available
});

test('preservation or negative operations never become positive transformations',()=>{
 for(const goal of ['Clean lines but keep duplicates; export JSON','Clean duplicates but do not remove any duplicate','Clean lines; preserve blank lines; export JSON','Sort lines but retain original order','Clean lines without sorting','Clean lines, don’t deduplicate','Clean lines, no numbering','Clean lines but leave whitespace unchanged','Clean lines, do not format JSON']){
  assert.equal(inferGoal(goal).kind,'clarify',goal);
 }
 const normal=make('Clean lines; export JSON');assert.equal(executeWorkflow(normal.workflow,'Ready\nCancelled\nReady').output,JSON.stringify({type:'local_text',text:'Ready\nCancelled\nReady'}));
 assert.equal(inferGoal('notification draft, do not send it').kind,'workflow');
});

test('complete no-send clauses cannot add a notification stage',()=>{
 for(const exclusion of ['do not send a notification','do not send notifications','never send messages','do not send it']){
  const plan=make('Clean lines; export JSON; '+exclusion);
  assert.deepEqual(plan.workflow.steps.map(s=>s.kind),['clean','payload'],exclusion);
  assert.equal(executeWorkflow(plan.workflow,' Ready ').output,JSON.stringify({type:'local_text',text:'Ready'}));
 }
 for(const exclusion of ['do not send a notification or email','do not send a welcome message','do not send it yet']){
  assert.equal(inferGoal('Clean lines; export JSON; '+exclusion).kind,'clarify');
 }
 assert.deepEqual(make('notification draft, do not send it').workflow.steps.map(s=>s.kind),['notification']);
});

test('conflicting output requests clarify rather than silently dropping a stage',()=>{
 for(const goal of ['Create a checklist and a notification draft','Create a checklist and a welcome message','Create a checklist and count words, export JSON','Create a checklist and echo unchanged','Create a checklist and FAQ assistant','Format JSON and echo unchanged','Create music and clean lines','Create music and echo unchanged']){
  assert.equal(inferGoal(goal).kind,'clarify',goal);
 }
 assert.equal(executeWorkflow(make('Create a checklist').workflow,'Alice\nBob').output,'1. Alice\n2. Bob');
 assert.equal(executeWorkflow(make('Create a notification draft').workflow,'Alice\nBob').output,'Draft: Alice\nBob');
});

test('unsupported explicit sort direction is clarified instead of ignored',()=>{
 for(const goal of ['Sort lines in descending order; export JSON','Reverse alphabetical order, export JSON','Sort Z to A','Sort numerically','Sort by date and export JSON','Sort largest first','Sort case-insensitive']){
  assert.equal(inferGoal(goal).kind,'clarify',goal);
 }
 const ascending=make('Sort lines A to Z; export JSON');
 assert.equal(executeWorkflow(ascending.workflow,'Zulu\nAlpha').output,JSON.stringify({type:'local_text',text:'Alpha\nZulu'}));
});

test('generated examples preserve exact whitespace in a required-text guard',()=>{
 for(const literal of [' Ready ',' Ready','Ready ','\tReady\t']){
  const plan=make('Clean lines; must contain "'+literal+'"; export JSON');
  assert.equal(plan.workflow.steps.find(s=>s.kind==='require-text').config,literal);
  for(const c of plan.cases){const r=executeWorkflow(plan.workflow,c.input);assert.equal(r.status,'executed');assert.equal(r.output,c.expected)}
  assert.ok(buildGuidedProject(plan).files['tests/rejections.json']);
  assert.equal(executeWorkflow(plan.workflow,'Missing').status,'blocked');
 }
});
