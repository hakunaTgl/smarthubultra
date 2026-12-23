import {inferGoal,suggestedCases,buildGuidedProject,executeWorkflow,STEPS} from './guided-builder.js';
import {zipProject} from './project-builder.js';
import {compose,renderWav,verifyWav} from './music.js';
const $=id=>document.getElementById(id);
const el=(tag,value)=>{const e=document.createElement(tag);if(value!==undefined)e.textContent=value;return e;};
const field=(id,label,value)=>{const box=el('div'),l=el('label',label),t=el('textarea');l.htmlFor=id;t.id=id;t.rows=3;t.maxLength=label==='Input'?10000:20000;t.value=value;box.append(l,t);return {box,t};};
let plan=null,cases=[],project=null,archive=null,media=null,epoch=0,selectedId=null;
const savedKey='smarthub-guided-bots-v1';
let savedRaw=null,saved=[],savedReadable=false;
function status(message,error=false){$('guided-status').textContent=message;$('guided-status').className=error?'fail':'muted';}
function clearAudio(){if(media){URL.revokeObjectURL(media);media=null;}$('guided-audio').pause();$('guided-audio').removeAttribute('src');$('guided-audio').load();$('guided-audio').hidden=true;}
function clearResult(){project=archive=null;$('guided-download').disabled=true;$('guided-save').disabled=true;$('guided-result').hidden=true;$('guided-preview-out').textContent='';clearAudio();}
function invalidate(hideFaq=true){epoch++;selectedId=null;plan=null;cases=[];clearResult();$('guided-plan').hidden=true;if(hideFaq)$('guided-faq-wrap').hidden=true;status('');}
function list(id,items){$(id).replaceChildren(...items.map(s=>el('li',s)));}
function showPlan(p,restored=null){
 clearResult();plan=p;cases=[];$('guided-plan').hidden=false;$('guided-faq-wrap').hidden=!(p.kind==='workflow'&&p.workflow.steps.some(s=>s.kind==='support'));
 $('guided-title').textContent=p.name;$('guided-summary').textContent=p.summary;list('guided-stages',p.stages);list('guided-assumptions',p.assumptions);
 $('guided-fixtures').replaceChildren();$('guided-negative').textContent='';
 $('guided-tests').hidden=p.kind!=='workflow';$('guided-review').checked=false;
 if(p.kind==='workflow'){
  const f=suggestedCases(p.workflow);p.cases=f.cases;p.rejections=f.rejections;if(restored){if(!Array.isArray(restored)||restored.length!==f.cases.length)throw Error('Saved examples do not match the current plan.');p.cases=restored;}
  for(const [i,c] of p.cases.entries()){
   const row=el('div');row.className='guided-fixture';
   const input=field('guide-input-'+i,'Input',c.input),expected=field('guide-expected-'+i,'Expected result',c.expected);
   input.t.addEventListener('input',()=>{epoch++;$('guided-review').checked=false;$('guided-build').disabled=true;clearResult()});
   expected.t.addEventListener('input',()=>{epoch++;$('guided-review').checked=false;$('guided-build').disabled=true;clearResult()});
   row.append(el('strong',c.name),input.box,expected.box);$('guided-fixtures').append(row);cases.push({name:c.name,input:input.t,expected:expected.t});
  }
  $('guided-negative').textContent=f.rejections.map(c=>c.name+' must stop at step '+c.stage+'.').join(' ');
 }
 $('guided-build').disabled=true;$('guided-preview-input').value=p.kind==='music'?p.prompt:p.cases[0].input;
 $('guided-model').hidden=!document.querySelector('meta[name="local-planner"][content="enabled"]')||p.kind!=='workflow';
 status('Plan ready. Check the interpretation, then build.');
}
function suggest(){
 invalidate(false);
 try{
  const goal=$('guided-goal').value;
  $('guided-faq-wrap').hidden=!inferGoal(goal,'').needsFaq;
  const p=inferGoal(goal,$('guided-faq').value);
  if(p.kind==='clarify'){$('guided-faq-wrap').hidden=!p.needsFaq;status(p.message+' '+p.question,true);return;}
  showPlan(p);
 }catch(e){status(e.message,true);}
}
$('guided-goal').addEventListener('input',()=>invalidate());
$('guided-faq').addEventListener('input',()=>{epoch++;plan=null;clearResult();$('guided-plan').hidden=true;status('Select “Make a plan” when the answers are ready.');});
$('guided-suggest').addEventListener('click',suggest);
document.querySelectorAll('[data-guide-example]').forEach(b=>b.addEventListener('click',()=>{$('guided-goal').value=b.dataset.guideExample;suggest();}));
$('guided-review').addEventListener('change',()=>{$('guided-build').disabled=!$('guided-review').checked;clearResult()});
$('guided-build').addEventListener('click',()=>{
 clearResult();
 try{
  if(!plan||!$('guided-review').checked)throw Error('Review the plan first.');
  project=buildGuidedProject(plan,cases.map(c=>({name:c.name,input:c.input.value,expected:c.expected.value})));
  archive=zipProject(project);
  $('guided-proof').textContent=project.verification;
  $('guided-files').replaceChildren(...Object.keys(project.files).map(path=>{const o=el('option',path);o.value=path;return o;}));
  $('guided-files').value='ARCHITECTURE.md';$('guided-source').textContent=project.files[$('guided-files').value];
  $('guided-download').disabled=false;$('guided-save').disabled=false;$('guided-result').hidden=false;
  status('Codebase ready. Try a new input or download the complete project.');
 }catch(e){clearResult();status('Build stopped: '+e.message,true)}
});
$('guided-files').addEventListener('change',()=>{if(project)$('guided-source').textContent=project.files[$('guided-files').value]});
$('guided-download').addEventListener('click',()=>{
 if(!archive||!project)return;
 const url=URL.createObjectURL(new Blob([archive],{type:'application/zip'})),a=el('a');
 a.href=url;a.download=project.slug+'.zip';a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
});
$('guided-preview').addEventListener('click',()=>{
 clearAudio();$('guided-preview-out').textContent='';
 try{
  if(!archive||!project||!plan)throw Error('Build and verify the project first.');
  const input=$('guided-preview-input').value;
  if(plan.kind==='music'){
   const score=compose(input,crypto.randomUUID()),wav=renderWav(score),proof=verifyWav(wav,score);
   media=URL.createObjectURL(new Blob([wav],{type:'audio/wav'}));$('guided-audio').src=media;$('guided-audio').hidden=false;
   $('guided-preview-out').textContent='Playable instrumental: '+proof.durationSeconds.toFixed(1)+' seconds. Signal validated; artistic quality not scored.';
  }else{
   const r=executeWorkflow(plan.workflow,input);
   $('guided-preview-out').textContent=r.status==='executed'?r.output:'Stopped: '+r.trace.at(-1).reason;
  }
 }catch(e){$('guided-preview-out').textContent=e.message;}
});
// Optional on the loopback workspace only. Independently derived examples stay
// fixed: the model may change the proposed plan, not its acceptance criteria.
$('guided-model').addEventListener('click',async()=>{
 if(!plan||plan.kind!=='workflow')return;
 const original=plan,stamp=++epoch;$('guided-model').disabled=true;
 try{
  status('Asking your local model for another plan…');
  const response=await fetch('/api/local-plan',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({goal:original.goal}),signal:AbortSignal.timeout(48000)});
  const result=await response.json();
  if(!response.ok)throw Error(result.error||'Local model unavailable.');
  if(stamp!==epoch||plan!==original)return;
  const proposed={...original,workflow:result.proposal};
  // Require the original contract, including expected failure location.
  buildGuidedProject(proposed,original.cases,original.rejections);
  // Keep the original test inputs and expected outputs, not freshly generated ones.
  const fixtures=original.cases,negatives=original.rejections;
  plan=proposed;plan.cases=fixtures;plan.rejections=negatives;clearResult();
  list('guided-stages',proposed.workflow.steps.map(s=>STEPS[s.kind]+(s.kind==='require-text'?': '+s.config:'')));
  $('guided-review').checked=false;$('guided-build').disabled=true;
  status('Local model proposal passed the existing example checks. Review this new plan before building.');
 }catch(e){if(stamp===epoch&&plan===original)status('Local model plan was not accepted: '+e.message+' The original plan remains available.',true);}
 finally{$('guided-model').disabled=false;}
});

function renderSaved(){
 $('guided-saved-wrap').hidden=!saved.length;
 $('guided-saved').replaceChildren(...saved.map(x=>{const o=el('option',x.name+' · '+x.goal.slice(0,90));o.value=x.id;return o;}));
 if(selectedId)$('guided-saved').value=selectedId;
}
function loadSaved(){
 savedRaw=localStorage.getItem(savedKey);
 saved=savedRaw===null?[]:JSON.parse(savedRaw);
 if(!Array.isArray(saved)||saved.length>30||saved.some(x=>!x||typeof x.id!=='string'||typeof x.name!=='string'||typeof x.goal!=='string'||!x.plan))throw Error('Saved guided bots could not be read. Nothing changed.');
 savedReadable=true;renderSaved();
}
function persistSaved(next){
 if(!savedReadable)throw Error('Stored bots could not be validated. Reload or recover the existing records first.');
 if(localStorage.getItem(savedKey)!==savedRaw)throw Error('Another tab changed saved bots. Reload before saving.');
 const serialized=JSON.stringify(next);if(serialized.length>800000)throw Error('Saved bot storage is full. Export or remove an old bot.');
 localStorage.setItem(savedKey,serialized);
 if(localStorage.getItem(savedKey)!==serialized)throw Error('Could not verify saved bot storage.');
 savedRaw=serialized;saved=next;renderSaved();
}
$('guided-save').addEventListener('click',()=>{
 try{
  if(!project||!archive||!plan)throw Error('Build first.');
  const id=selectedId||crypto.randomUUID(),entry={id,name:project.name,goal:plan.goal,faq:$('guided-faq').value,plan:plan.kind==='workflow'?{kind:'workflow',workflow:plan.workflow}: {kind:'music'},cases:cases.map(c=>({name:c.name,input:c.input.value,expected:c.expected.value}))};
  const next=[entry,...saved.filter(b=>b.id!==id)];if(next.length>30)throw Error('Save up to 30 guided bots. Remove one first.');
  selectedId=id;persistSaved(next);status('Saved in this browser. Open it again from Your saved guided bots.');
 }catch(e){status(e.message,true);}
});
$('guided-open').addEventListener('click',()=>{
 try{
  const record=saved.find(x=>x.id===$('guided-saved').value);if(!record)throw Error('Choose a saved bot.');
  invalidate();$('guided-goal').value=record.goal;$('guided-faq').value=record.faq||'';
  $('guided-faq-wrap').hidden=!inferGoal(record.goal,'').needsFaq;
  const fresh=inferGoal(record.goal,record.faq||'');
  if(fresh.kind!==record.plan.kind||fresh.kind==='clarify')throw Error('This saved bot needs a fresh plan.');
  if(fresh.kind==='workflow'){
   const original=suggestedCases(fresh.workflow);
   const proposal={...fresh,workflow:record.plan.workflow};
   // Recheck saved source against current capabilities and the original acceptance boundary.
   buildGuidedProject(proposal,record.cases,original.rejections);
   fresh.workflow=proposal.workflow;fresh.stages=fresh.workflow.steps.map(s=>STEPS[s.kind]+(s.kind==='require-text'?': '+s.config:''));
  }
  selectedId=record.id;showPlan(fresh,record.cases);
  status('Saved plan opened. Review and build again to verify the current code.');
 }catch(e){invalidate(false);status(e.message,true);}
});
$('guided-remove').addEventListener('click',()=>{
 try{const id=$('guided-saved').value;if(!id||!confirm('Remove this saved guided bot? Downloaded ZIPs will not be affected.'))return;persistSaved(saved.filter(x=>x.id!==id));if(selectedId===id)selectedId=null;status('Saved bot removed.');}catch(e){status(e.message,true);}
});
try{loadSaved()}catch(e){savedReadable=false;saved=[];$('guided-saved-wrap').hidden=true;status(e.message,true);}
