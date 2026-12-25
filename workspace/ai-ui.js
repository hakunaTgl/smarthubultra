import {zipProject} from './project-builder.js';
import {createBlueprintReader} from './ai-blueprint.js';
const blueprintReader=createBlueprintReader();
const $=id=>document.getElementById(id);
const node=(tag,text)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=text;return x;};
const enabled=Boolean(document.querySelector('meta[name="local-planner"][content="enabled"]'));
let plan,project,archive,epoch=0,busy=false,fields=[],browserSession=null,operation=null,loadController=null;
function status(s,fail=false){$('ai-status').textContent=s;$('ai-status').className=fail?'fail':'muted';}
function clearDelivery(){project=archive=null;$('ai-delivery').hidden=true;$('ai-download').disabled=true;}
function clearReview(){epoch++;plan=null;fields=[];clearDelivery();$('ai-plan-review').hidden=true;$('ai-approved').checked=false;$('ai-build').disabled=true;}
const selectedCpu=()=>$('ai-browser-model').value==='cpu-qwen-coder';
const unavailable=()=>!selectedCpu()&&!navigator.gpu;
function setBusy(value){busy=value;$('ai-plan-button').disabled=value||blueprintReader.isPending();$('ai-build').disabled=value||!plan||!$('ai-approved').checked;$('ai-blueprint').disabled=value;$('ai-load-model').disabled=value||Boolean(loadController)||Boolean(browserSession)||unavailable();$('ai-browser-model').disabled=value||Boolean(loadController)||Boolean(browserSession);}
function list(id,items){$(id).replaceChildren(...items.map(s=>node('li',s)));}
function renderPlan(p){
  plan=p;fields=[];$('ai-plan-name').textContent=p.name;$('ai-plan-summary').textContent=p.summary;
  list('ai-architecture',p.architecture);list('ai-assumptions',p.assumptions);$('ai-cases').replaceChildren();
  for(const [i,c] of p.cases.entries()){
    const row=node('div');row.className='guided-fixture';row.append(node('strong',c.name));
    const f={name:c.name};
    for(const [key,label,max] of [['input','Input',4000],['expected','Expected output',8000]]){
      const col=node('div'),l=node('label',label),t=node('textarea');t.id='ai-'+key+'-'+i;l.htmlFor=t.id;t.maxLength=max;t.rows=3;t.value=c[key];
      t.addEventListener('input',()=>{epoch++;$('ai-approved').checked=false;$('ai-build').disabled=true;clearDelivery()});
      col.append(l,t);row.append(col);f[key]=t;
    }
    fields.push(f);$('ai-cases').append(row);
  }
  $('ai-plan-review').hidden=false;$('ai-approved').checked=false;status('Review the architecture, assumptions and examples before generating code.');
}
async function request(path,body,timeout=300000){
  const response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(timeout)});
  const data=await response.json();if(!response.ok)throw Error(data.error||'Local AI request failed.');return data;
}
if(enabled){
  $('ai-controls').hidden=false;$('ai-availability').textContent='Local Ollama coding model · no cloud calls. Source runs in a restricted JavaScript sandbox. External APIs, device access and unsupported integrations are not connected.';
}else{
  $('ai-browser-setup').hidden=false;
  if(!navigator.gpu){$('ai-browser-model').value='cpu-qwen-coder';$('ai-model-status').textContent='No WebGPU. CPU inference is available as an experimental, opt-in alternative.';}
  $('ai-browser-model').addEventListener('change',()=>{setBusy(busy);$('ai-model-status').textContent=selectedCpu()?'CPU mode needs an approximately 1.92 GB model download and enough free RAM.':'';});
  $('ai-load-model').addEventListener('click',async()=>{
    if(loadController||browserSession||busy)return;
    const controller=new AbortController();loadController=controller;$('ai-load-model').disabled=true;$('ai-browser-model').disabled=true;$('ai-stop-model').disabled=false;$('ai-model-status').textContent='Preparing browser coding model…';
    try{const opts={signal:controller.signal,progress:text=>{if(loadController===controller)$('ai-model-status').textContent=text;}};const session=selectedCpu()?await (await import('./cpu-ai.js')).openCpuAI(opts):await (await import('./browser-ai.js')).openBrowserAI($('ai-browser-model').value,opts);if(controller.signal.aborted){session.dispose();return;}browserSession=session;$('ai-controls').hidden=false;$('ai-model-status').textContent='Browser model loaded. Ready to design a bot.';}catch(e){$('ai-model-status').textContent='Model not loaded: '+e.message;}finally{if(loadController===controller)loadController=null;$('ai-stop-model').disabled=!browserSession;$('ai-load-model').disabled=Boolean(browserSession)||unavailable();$('ai-browser-model').disabled=Boolean(browserSession);}
  });
  $('ai-stop-model').addEventListener('click',()=>{loadController?.abort();operation?.abort();browserSession?.dispose();browserSession=null;blueprintReader.cancel();clearReview();$('ai-controls').hidden=true;$('ai-model-status').textContent='Browser model unloaded.';$('ai-stop-model').disabled=true;if(!busy&&!loadController){$('ai-load-model').disabled=unavailable();$('ai-browser-model').disabled=false;}});
}
{
  $('ai-goal').addEventListener('input',()=>{blueprintReader.cancel();clearReview();setBusy(busy);status('')});
  $('ai-blueprint').addEventListener('change',async()=>{
    const file=$('ai-blueprint').files[0];if(!file)return;
    clearReview();const stamp=epoch;const reading=blueprintReader.read(file);setBusy(busy);status('Reading blueprint…');
    const result=await reading;
    if(stamp!==epoch||result.stale)return;
    setBusy(busy);
    if(result.error){$('ai-goal').value='';status(result.error,true);return;}
    $('ai-goal').value=result.text;clearReview();status('Blueprint loaded. Select Design my project.');
  });
  $('ai-plan-button').addEventListener('click',async()=>{
    if(busy||blueprintReader.isPending()||(!enabled&&!browserSession))return;clearReview();const stamp=epoch;setBusy(true);status('Asking the coding model to design your project…');
    try{operation=new AbortController();const result=enabled?await request('/api/ai-plan',{goal:$('ai-goal').value},100000):await browserSession.propose($('ai-goal').value,operation.signal);const {plan:p}=result;if(stamp!==epoch)return;if(p.question){status(p.question+' Add your answer to the idea above and select Design my project again.',true);return;}renderPlan(p);}
    catch(e){if(stamp===epoch)status(e.message,true);}finally{operation=null;if(browserSession&&!browserSession.isAlive()){browserSession.dispose();browserSession=null;$('ai-controls').hidden=true;$('ai-stop-model').disabled=true;$('ai-model-status').textContent='Browser model stopped. Load it again.';}setBusy(false)}
  });
  $('ai-approved').addEventListener('change',()=>{epoch++;clearDelivery();setBusy(busy)});
  $('ai-build').addEventListener('click',async()=>{
    if(busy||!plan||!$('ai-approved').checked||(!enabled&&!browserSession))return;clearDelivery();const stamp=++epoch;setBusy(true);status('Generating original source, running the reviewed examples, and repairing failures. This can take several minutes…');
    try{
      const reviewed={...plan,cases:fields.map(f=>({name:f.name,input:f.input.value,expected:f.expected.value}))};
      operation=new AbortController();const data=enabled?await request('/api/ai-build',{plan:reviewed}):await browserSession.build(reviewed,operation.signal);
      if(stamp!==epoch)return;
      if(!data.verified){status(data.error+' '+JSON.stringify(data.attempts),true);return;}
      project=data.project;archive=zipProject(project);
      $('ai-evidence').textContent=project.results.length+'/'+project.results.length+' exact reviewed checks passed · '+project.attempts.length+' candidate(s) · '+project.model;
      $('ai-file').replaceChildren(...Object.keys(project.files).map(path=>{const o=node('option',path);o.value=path;return o;}));
      $('ai-file').value='src/main.js';$('ai-source').textContent=project.files['src/main.js'];$('ai-download').disabled=false;$('ai-delivery').hidden=false;status('Original codebase passed the reviewed examples. Download it to test independently.');
    }catch(e){if(stamp===epoch){clearDelivery();status(e.message,true)}}finally{operation=null;if(browserSession&&!browserSession.isAlive()){browserSession.dispose();browserSession=null;$('ai-controls').hidden=true;$('ai-stop-model').disabled=true;$('ai-model-status').textContent='Browser model stopped. Load it again.';}setBusy(false)}
  });
  $('ai-lab').addEventListener('click',()=>{if(project)document.dispatchEvent(new CustomEvent('smarthub:lab-project',{detail:project}));});
  $('ai-file').addEventListener('change',()=>{if(project)$('ai-source').textContent=project.files[$('ai-file').value]});
  $('ai-download').addEventListener('click',()=>{if(!archive||!project)return;const url=URL.createObjectURL(new Blob([archive],{type:'application/zip'})),a=node('a');a.href=url;a.download=project.slug+'.zip';a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);});
}
