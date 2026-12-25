import {zipProject} from './project-builder.js';
const $=id=>document.getElementById(id);
const node=(tag,text)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=text;return x;};
const enabled=Boolean(document.querySelector('meta[name="local-planner"][content="enabled"]'));
let plan,project,archive,epoch=0,busy=false,fields=[];
function status(s,fail=false){$('ai-status').textContent=s;$('ai-status').className=fail?'fail':'muted';}
function clearDelivery(){project=archive=null;$('ai-delivery').hidden=true;$('ai-download').disabled=true;}
function clearReview(){epoch++;plan=null;fields=[];clearDelivery();$('ai-plan-review').hidden=true;$('ai-approved').checked=false;$('ai-build').disabled=true;}
function setBusy(value){busy=value;$('ai-plan-button').disabled=value;$('ai-build').disabled=value||!plan||!$('ai-approved').checked;$('ai-blueprint').disabled=value;}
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
  $('ai-goal').addEventListener('input',()=>{clearReview();status('')});
  $('ai-blueprint').addEventListener('change',async()=>{
    const file=$('ai-blueprint').files[0];if(!file)return;
    if(file.size>40000){status('Blueprint is too large; use up to 10,000 characters.',true);return;}
    const stamp=epoch;
    try{const data=await file.text();if(stamp!==epoch)return;if(data.length>10000)throw Error('Blueprint is longer than 10,000 characters.');$('ai-goal').value=data;clearReview();status('Blueprint loaded. Select Design my project.');}catch(e){status(e.message,true)}
  });
  $('ai-plan-button').addEventListener('click',async()=>{
    if(busy)return;clearReview();const stamp=epoch;setBusy(true);status('Asking the local coding model to design your project…');
    try{const {plan:p}=await request('/api/ai-plan',{goal:$('ai-goal').value},100000);if(stamp!==epoch)return;if(p.question){status(p.question+' Add your answer to the idea above and select Design my project again.',true);return;}renderPlan(p);}
    catch(e){if(stamp===epoch)status(e.message,true);}finally{setBusy(false)}
  });
  $('ai-approved').addEventListener('change',()=>{epoch++;clearDelivery();setBusy(busy)});
  $('ai-build').addEventListener('click',async()=>{
    if(busy||!plan||!$('ai-approved').checked)return;clearDelivery();const stamp=++epoch;setBusy(true);status('Generating original source, running the reviewed examples, and repairing failures. This can take several minutes…');
    try{
      const reviewed={...plan,cases:fields.map(f=>({name:f.name,input:f.input.value,expected:f.expected.value}))};
      const data=await request('/api/ai-build',{plan:reviewed});
      if(stamp!==epoch)return;
      if(!data.verified){status(data.error+' '+JSON.stringify(data.attempts),true);return;}
      project=data.project;archive=zipProject(project);
      $('ai-evidence').textContent=project.results.length+'/'+project.results.length+' exact reviewed checks passed · '+project.attempts.length+' candidate(s) · '+project.model;
      $('ai-file').replaceChildren(...Object.keys(project.files).map(path=>{const o=node('option',path);o.value=path;return o;}));
      $('ai-file').value='src/main.js';$('ai-source').textContent=project.files['src/main.js'];$('ai-download').disabled=false;$('ai-delivery').hidden=false;status('Original codebase passed the reviewed examples. Download it to test independently.');
    }catch(e){if(stamp===epoch){clearDelivery();status(e.message,true)}}finally{setBusy(false)}
  });
  $('ai-file').addEventListener('change',()=>{if(project)$('ai-source').textContent=project.files[$('ai-file').value]});
  $('ai-download').addEventListener('click',()=>{if(!archive||!project)return;const url=URL.createObjectURL(new Blob([archive],{type:'application/zip'})),a=node('a');a.href=url;a.download=project.slug+'.zip';a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);});
}
