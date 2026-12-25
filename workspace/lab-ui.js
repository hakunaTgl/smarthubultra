import {sampleSource,sampleCases,parseLabSource,parseLabCases,executeTrial,executeSuite,suiteHistory,summarizeSuites,suiteOutcome,readSuiteHistory,appendSuiteHistory} from './lab-core.js';
import {createLabSession} from './lab-session.js';
const $=id=>document.getElementById(id);
const loc=Boolean(document.querySelector('meta[name="local-planner"][content="enabled"]'));
let revision=0,receipt=null,controller=null;
const pretty=x=>JSON.stringify(x,null,2);
function invalidate(){
  revision++;receipt=null;$('lab-export').disabled=true;
  $('lab-output').textContent='No result for the current draft.';
  $('lab-status').textContent='Not verified for this draft.';
}
function setBusy(on){
  for(const id of ['lab-sample','lab-source','lab-cases','lab-input','lab-exact','lab-expected','lab-run','lab-suite','lab-add'])$(id).disabled=on;
  $('lab-stop').disabled=!on;
}
let history=[],volatile=false;
function refreshHistory(){
  if(!volatile)try{history=readSuiteHistory(localStorage).slice(-30).map(x=>x.outcome);}catch{volatile=true;}
  showHistory();
}
function showHistory(){
  const m=summarizeSuites(history);
  $('lab-metric').textContent=(m.total?m.passed+'/'+m.total+' full suites verified ('+Math.round(100*m.passed/m.total)+'%) · '+m.failed+' failed · '+m.stopped+' stopped · '+m.errors+' errors. '+m.passedChecks+'/'+m.checked+' exact checks in completed suites.':'No suite attempts recorded yet.')+(volatile?' Storage unavailable; counts are for this tab only.':'');
}
function rememberSuite(outcome){
  if(!volatile){
    try{history=appendSuiteHistory(localStorage,outcome);}
    catch{volatile=true;history=suiteHistory([...history,outcome]);}
  }else history=suiteHistory([...history,outcome]);
  showHistory();
}
window.addEventListener('storage',e=>{if(e.key===null||e.key.startsWith('smarthub.lab.suite.v2.'))refreshHistory();});
refreshHistory();
function createExecution(signal){
  if(loc)return {close:()=>{},run:(files,input)=>fetch('/api/lab-run',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({files,input}),signal:AbortSignal.any([signal,AbortSignal.timeout(12000)])}).then(async r=>{const d=await r.json();if(!r.ok)throw Error(d.error||'Local execution failed.');return d.output;})};
  return createLabSession(()=>new Worker(new URL('./lab-worker.js',import.meta.url),{type:'module'}),{signal});
}
function load(source,cases,label){
  controller?.abort();invalidate();
  $('lab-source').value=pretty(source);$('lab-cases').value=pretty(cases);$('lab-input').value=cases[0]?.input||'';$('lab-expected').value=cases[0]?.expected||'';$('lab-exact').checked=true;
  $('lab-status').textContent=label+' loaded. Execute it to obtain evidence; nothing is certified yet.';
}
$('lab-sample').addEventListener('click',()=>load(sampleSource,sampleCases,'Runnable example'));
for(const id of ['lab-source','lab-cases','lab-input','lab-exact','lab-expected'])$(id).addEventListener('input',invalidate);
$('lab-stop').addEventListener('click',()=>{controller?.abort();invalidate();$('lab-status').textContent='Stopped. No verified receipt.';});
$('lab-add').addEventListener('click',()=>{
  if(controller)return;
  try{
    if(!$('lab-exact').checked)throw Error('Enable exact expected output before adding a case.');
    const cases=JSON.parse($('lab-cases').value||'[]');
    if(!Array.isArray(cases)||cases.length>=12)throw Error('Maximum 12 cases.');
    const input=$('lab-input').value,expected=$('lab-expected').value;
    if(cases.some(c=>c.input===input))throw Error('This input is already in your suite.');
    cases.push({name:'Independent case '+(cases.length+1),input,expected});
    $('lab-cases').value=pretty(cases);invalidate();$('lab-status').textContent='Added case '+cases.length+'. Run the suite when ready.';
  }catch(e){$('lab-status').textContent=e.message;}
});
$('lab-run').addEventListener('click',()=>perform(false));
$('lab-suite').addEventListener('click',()=>perform(true));
async function perform(suite){
  if(controller)return;invalidate();const stamp=revision;let execution,outcome=null;
  try{
    const files=parseLabSource($('lab-source').value),signal=(controller=new AbortController()).signal;
    setBusy(true);$('lab-status').textContent='Executing isolated source…';
    execution=createExecution(signal);
    const run=execution.run;
    if(suite){
      const cases=parseLabCases($('lab-cases').value);
      outcome={status:'error',passed:0,total:cases.length};
      const actual=await executeSuite(files,cases,run,{signal,progress:(n,total)=>{if(stamp===revision)$('lab-status').textContent='Executed '+n+' of '+total+' cases…';}});
      if(stamp!==revision||signal.aborted){outcome.status='stopped';return;}
      receipt=actual;$('lab-output').textContent=pretty(actual);
      const passed=actual.results.filter(r=>r.status==='pass').length;
      outcome=suiteOutcome(actual);
      $('lab-status').textContent=actual.verified?'PASS · '+passed+'/'+actual.results.length+' exact outputs. Verified only for this suite.':'FAIL · '+passed+'/'+actual.results.length+' passed. No verified export.';
      $('lab-export').disabled=!actual.verified;
    }else{
      const result=await executeTrial(files,$('lab-input').value,$('lab-exact').checked?$('lab-expected').value:null,run);
      if(stamp!==revision||signal.aborted)return;
      $('lab-output').textContent=pretty(result);$('lab-status').textContent=result.status.toUpperCase()+' · single run only. Run a test suite for verification.';
    }
  }catch(e){if(stamp===revision)$('lab-status').textContent='Not verified: '+e.message;}
  finally{if(outcome){if(controller?.signal.aborted)outcome={status:'stopped',passed:0,total:outcome.total};rememberSuite(outcome);}execution?.close();controller=null;setBusy(false);}
}
$('lab-export').addEventListener('click',()=>{
  if(!receipt?.verified)return;
  const url=URL.createObjectURL(new Blob([pretty(receipt)+'\n'],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='smarthub-runtime-evidence.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
});
document.addEventListener('smarthub:lab-project',({detail})=>{
  const files=Object.entries(detail.files).filter(([path])=>path.startsWith('src/')).map(([path,content])=>({path,content}));
  load({files},[],'AI candidate');$('lab-status').textContent='AI candidate loaded. Add independent cases with exact expected outputs. The original model-suggested tests are not reused here.';
  $('runtime-lab').scrollIntoView({behavior:'smooth',block:'start'});
});
