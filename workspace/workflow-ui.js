import {STEPS,normalizeWorkflow,normalizeCases,suggestWorkflow,runSuite,successfulPayload} from './workflow.js';
const $=id=>document.getElementById(id), E=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e};
const key='smarthub-ultra-workflow-lab-v2';
const base={workflows:[],reports:[]};
let raw,state,stages=[{kind:'clean',config:''}],editing=null,latest=null;
const status=(text,bad=false)=>{$('wf-status').textContent=text;$('wf-status').className=bad?'fail':'muted'};
function load(){
  raw=localStorage.getItem(key);state=raw===null?base:JSON.parse(raw);
  if(!state||!Array.isArray(state.workflows)||!Array.isArray(state.reports)||state.workflows.length>50||state.reports.length>30) throw Error('Invalid stored workflow records. No data was changed.');
  for(const w of state.workflows){normalizeWorkflow(w);normalizeCases(w.cases);if(typeof w.id!=='string')throw Error('Invalid workflow identity.')}
  for(const r of state.reports){if(!r||!Array.isArray(r.checks)||!r.counts||!r.workflow||typeof r.id!=='string')throw Error('Invalid receipt.')}
}
function save(next){
  if(localStorage.getItem(key)!==raw)throw Error('Another tab changed your workspace. Reload before saving.');
  const serialized=JSON.stringify(next);
  if(serialized.length>1800000)throw Error('Workspace storage limit reached. Export evidence, then clear test history or remove old workflows before saving.');
  localStorage.setItem(key,serialized);
  if(localStorage.getItem(key)!==serialized)throw Error('Storage verification failed.');
  raw=serialized;state=next;
}
function guard(fn){try{fn()}catch(e){status(e.message,true)}}
const B=(text,fn)=>{const e=E('button',text);e.type='button';e.addEventListener('click',()=>guard(fn));return e};
function download(name,data){const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=E('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function invalidate(){latest=null;$('wf-payload').disabled=true;$('wf-project').disabled=true;$('wf-verdict').textContent='Not verified for current draft';$('wf-results').replaceChildren();$('wf-verdict').className='muted'}
function drawStages(){
  const target=$('wf-stages');target.replaceChildren();
  stages.forEach((s,i)=>{
    const row=E('div',undefined,'wf-stage');
    const label=E('label','Stage '+(i+1));const select=E('select');select.setAttribute('aria-label','Stage '+(i+1));
    for(const [kind,name] of Object.entries(STEPS)){const o=E('option',name);o.value=kind;select.append(o)}
    select.value=s.kind;select.addEventListener('change',()=>{stages[i]={kind:select.value,config:''};invalidate();drawStages()});label.append(select);row.append(label);
    if(['support','require-text'].includes(s.kind)){
      const l=E('label',s.kind==='support'?'FAQ: question | answer':'Required text');const input=E('textarea');input.rows=2;input.maxLength=2000;input.value=s.config;
      input.addEventListener('input',()=>{s.config=input.value;invalidate()});l.append(input);row.append(l)
    }
    const a=E('div',undefined,'actions');
    const up=B('Up',()=>{[stages[i-1],stages[i]]=[stages[i],stages[i-1]];invalidate();drawStages()});up.disabled=i===0;
    const down=B('Down',()=>{[stages[i+1],stages[i]]=[stages[i],stages[i+1]];invalidate();drawStages()});down.disabled=i===stages.length-1;
    const remove=B('Remove',()=>{stages.splice(i,1);invalidate();drawStages()});remove.disabled=stages.length===1;
    a.append(up,down,remove);row.append(a);target.append(row);
  });
  $('wf-add').disabled=stages.length>=8;
}
function current(){return normalizeWorkflow({name:$('wf-name').value,goal:$('wf-goal').value,steps:stages})}
let cases=[{name:'Case 1',input:'',expected:''}];
function drawCases(){
  $('wf-cases').replaceChildren();
  cases.forEach((c,i)=>{
    const row=E('div',undefined,'wf-stage');
    for(const [field,label,max] of [['name','Test name',70],['input','Input',10000],['expected','Expected output (exact)',20000]]){
      const l=E('label',label),input=E(field==='name'?'input':'textarea');input.value=c[field];input.maxLength=max;if(field!=='name')input.rows=3;
      input.addEventListener('input',()=>{c[field]=input.value;invalidate()});l.append(input);row.append(l);
    }
    const remove=B('Remove case',()=>{cases.splice(i,1);invalidate();drawCases()});remove.disabled=cases.length===1;row.append(remove);$('wf-cases').append(row)
  });
  $('wf-add-case').disabled=cases.length>=12;
}
function showReport(r){
  $('wf-results').replaceChildren();
  $('wf-verdict').textContent=r.successRate+'% verified · '+r.counts.pass+' passed / '+r.counts.fail+' failed / '+r.counts.blocked+' blocked';
  $('wf-verdict').className=r.successRate===100?'pass':'fail';
  $('wf-payload').disabled=r.successRate!==100;$('wf-project').disabled=r.successRate!==100;
  for(const c of r.checks){
    const card=E('article',undefined,'receipt');
    card.append(E('strong',c.verdict.toUpperCase()+' · '+c.name,c.verdict==='pass'?'pass':'fail'),E('pre','Expected: '+c.expected+'\nActual: '+(c.output??'No output')+'\n'+c.trace.map(t=>'Stage '+t.stage+' ('+t.kind+'): '+t.status+(t.reason?' · '+t.reason:'')).join('\n')));
    $('wf-results').append(card);
  }
}
function list(){
  const out=$('wf-saved');out.replaceChildren();
  if(!state.workflows.length)out.append(E('p','No saved workflows yet.','muted'));
  for(const w of state.workflows){
    const card=E('article',undefined,'bot');card.append(E('h3',w.name),E('p',w.steps.map(s=>STEPS[s.kind]).join(' · '),'muted'));
    const a=E('div',undefined,'actions');
    a.append(B('Open',()=>{editing=w.id;$('wf-name').value=w.name;$('wf-goal').value=w.goal;stages=structuredClone(w.steps);cases=structuredClone(w.cases);invalidate();drawStages();drawCases();status('Loaded '+w.name+'; run the suite to verify.')}),
      B('Remove',()=>{if(!confirm('Remove '+w.name+'? Test receipts remain.'))return;save({...state,workflows:state.workflows.filter(x=>x.id!==w.id)});if(editing===w.id)editing=null;list()}));
    card.append(a);out.append(card);
  }
  const history=$('wf-history');history.replaceChildren();
  if(!state.reports.length)history.append(E('p','No completed test suites.','muted'));
  for(const r of state.reports){const card=E('article',undefined,'receipt');card.append(E('strong',r.workflow.name+' · '+r.successRate+'% verified'),E('p',r.at+' · '+r.counts.pass+' pass, '+r.counts.fail+' fail, '+r.counts.blocked+' blocked','muted'),B('Export receipt',()=>download('workflow-receipt.json',r)));history.append(card)}
  const all=state.reports.flatMap(r=>r.checks),passed=all.filter(c=>c.verdict==='pass').length;
  $('wf-metric').textContent=all.length?Math.floor(passed/all.length*10000)/100+'% ('+passed+'/'+all.length+')':'No tests yet';
}
try{
  load();
  for(const id of ['wf-name','wf-goal'])$(id).addEventListener('input',invalidate);
  $('wf-suggest').addEventListener('click',()=>guard(()=>{stages=suggestWorkflow($('wf-goal').value);invalidate();drawStages();status('Suggested stages loaded. Review their order before running. Rule-based, not an AI model.')}));
  if(location.protocol==='http:'&&location.hostname==='127.0.0.1'&&document.querySelector('meta[name=local-planner][content=enabled]')){
    $('wf-model-local').hidden=false;
    $('wf-model').addEventListener('click',async()=>{
      const button=$('wf-model'),goal=$('wf-goal').value;
      if(!goal.trim())return status('Enter a goal first.',true);
      button.disabled=true;status('Requesting a proposed plan from local Ollama…');
      const snapshot=JSON.stringify({goal,stages,name:$('wf-name').value,editing});
      try{
        const res=await fetch('/api/local-plan',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({goal}),signal:AbortSignal.timeout(50000)});
        const data=await res.json();if(!res.ok)throw Error(data.error||'No model proposal.');
        if(snapshot!==JSON.stringify({goal:$('wf-goal').value,stages,name:$('wf-name').value,editing}))throw Error('Goal or workflow changed; discarded stale model proposal.');
        const plan=normalizeWorkflow(data.proposal);stages=plan.steps;if(!$('wf-name').value)$('wf-name').value=plan.name;
        invalidate();drawStages();status('Local model proposal received. Review its stages and supply independent expected outputs.');
      }catch(e){status(e.message,true)}finally{button.disabled=false}
    });
  }
  $('wf-add').addEventListener('click',()=>{if(stages.length<8){stages.push({kind:'echo',config:''});invalidate();drawStages()}});
  $('wf-add-case').addEventListener('click',()=>{if(cases.length<12){cases.push({name:'Case '+(cases.length+1),input:'',expected:''});invalidate();drawCases()}});
  $('wf-example').addEventListener('click',()=>{$('wf-name').value='Clean task list';$('wf-goal').value='Clean duplicates and make a checklist';stages=[{kind:'clean',config:''},{kind:'unique',config:''},{kind:'checklist',config:''}];cases=[{name:'Duplicate and spacing',input:'  Review code\nRun tests\nReview code ',expected:'1. Review code\n2. Run tests'},{name:'Single task',input:'Back up notes',expected:'1. Back up notes'}];editing=null;invalidate();drawStages();drawCases();status('Example loaded. Run the suite to see the actual result.')});
  $('wf-new').addEventListener('click',()=>{$('wf-name').value='';$('wf-goal').value='';editing=null;stages=[{kind:'clean',config:''}];cases=[{name:'Case 1',input:'',expected:''}];invalidate();drawStages();drawCases();status('New workflow draft.')});
  $('wf-save').addEventListener('click',()=>guard(()=>{const w={...current(),cases:normalizeCases(cases),id:editing??crypto.randomUUID()};if(!editing&&state.workflows.length>=50)throw Error('Maximum 50 saved workflows.');save({...state,workflows:[w,...state.workflows.filter(x=>x.id!==w.id)]});editing=w.id;list();status('Workflow and test cases saved. Run the tests to verify.')}));
  $('wf-run').addEventListener('click',()=>guard(()=>{invalidate();const r=runSuite(current(),cases);save({...state,reports:[r,...state.reports].slice(0,30)});latest=r;showReport(r);list();status('Recorded test suite. Success is based on exact expected results.');}));
  $('wf-payload').addEventListener('click',()=>guard(()=>{if(!latest)throw Error('Run tests first.');download('verified-workflow-payload.json',successfulPayload(latest));status('Verified result payload exported. Nothing sent or executed externally.')}));
  $('wf-project').addEventListener('click',()=>guard(()=>{if(!latest)throw Error('Run tests first.');successfulPayload(latest);document.dispatchEvent(new CustomEvent('smarthub-project-from-workflow',{detail:{workflow:latest.workflow,cases:latest.checks.map(({name,input,expected})=>({name,input,expected}))}}));}));
  $('wf-clear').addEventListener('click',()=>guard(()=>{if(!confirm('Clear all workflow test receipts? Saved workflows remain. Export evidence first if needed.'))return;save({...state,reports:[]});invalidate();list();status('Test history cleared. Saved workflows retained.')}));
  window.addEventListener('storage',e=>{if(e.key===key&&e.newValue!==raw)status('Another tab changed this workspace. Reload before saving.',true)});
  $('wf-export').addEventListener('click',()=>guard(()=>download('workflow-evidence.json',{version:2,...state})));
  drawStages();drawCases();list();invalidate();
}catch(e){status(e.message,true);document.querySelectorAll('#workflow-lab button,#workflow-lab input,#workflow-lab textarea,#workflow-lab select').forEach(x=>x.disabled=true)}
