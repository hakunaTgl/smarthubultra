import {buildWorkflowProject,buildMusicProject,zipProject} from './project-builder.js';
import {suggestWorkflow,STEPS} from './workflow.js';
const $=id=>document.getElementById(id);let project=null,archive=null;
const status=(msg,bad=false)=>{$('project-status').textContent=msg;$('project-status').className=bad?'fail':'muted'};
function clear(){project=null;archive=null;$('project-download').disabled=true;$('project-files').replaceChildren();$('project-output').textContent='No generated project yet.';$('project-architecture').textContent='';}
function show(p){const prepared=zipProject(p);project=p;archive=prepared;$('project-architecture').textContent=p.architecture;$('project-files').replaceChildren();for(const path of Object.keys(p.files)){const opt=document.createElement('option');opt.value=path;opt.textContent=path;$('project-files').append(opt)}$('project-output').textContent=p.files[$('project-files').value];$('project-download').disabled=false;status(p.verification+' '+Object.keys(p.files).length+' source files ready.')}
function build(fn){clear();try{show(fn())}catch(e){status(e.message,true)}}
function toggle(){const music=$('project-kind').value==='music';$('project-stages-wrap').hidden=music;$('project-cases-wrap').hidden=music;$('project-music-wrap').hidden=!music;clear()}
$('project-kind').addEventListener('change',toggle);
for(const id of ['project-name','project-goal','project-stages','project-cases','project-prompt'])$(id).addEventListener('input',clear);
$('project-example').addEventListener('click',()=>{$('project-kind').value='workflow';toggle();$('project-name').value='Task List Agent';$('project-goal').value='Clean duplicates and make a checklist';$('project-stages').value='clean, unique, checklist';$('project-cases').value=JSON.stringify([{name:'Duplicate input',input:' Review code\nRun tests\nReview code ',expected:'1. Review code\n2. Run tests'}],null,2);status('Example ready. Build and verify to generate real code.')});
$('project-suggest').addEventListener('click',()=>{clear();try{$('project-stages').value=suggestWorkflow($('project-goal').value).map(s=>s.kind).join(', ');status('Review proposed stages and provide exact examples; unknown goals require a capability implementation.')}catch(e){status(e.message,true)}});
$('project-build').addEventListener('click',()=>build(()=>{
 const name=$('project-name').value.trim(),goal=$('project-goal').value.trim();
 if(!name||!goal)throw Error('Enter name and purpose.');
 if($('project-kind').value==='music')return buildMusicProject(name,goal,$('project-prompt').value);
 const steps=$('project-stages').value.split(',').map(s=>({kind:s.trim(),config:''}));
 return buildWorkflowProject({name,goal,steps},JSON.parse($('project-cases').value));
}));
$('project-files').addEventListener('change',()=>{if(project)$('project-output').textContent=project.files[$('project-files').value]});
$('project-download').addEventListener('click',()=>{try{if(!project||!archive)throw Error('Generate a verified project first.');const blob=new Blob([archive],{type:'application/zip'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=project.slug+'.zip';a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);status('Project source exported. Extract and run npm test; no installation is required.')}catch(e){status(e.message,true)}});
document.addEventListener('smarthub-project-from-workflow',e=>{const {workflow,cases}=e.detail;build(()=>buildWorkflowProject(workflow,cases));$('project-builder').scrollIntoView({block:'start'})});
$('project-stage-help').textContent=Object.keys(STEPS).filter(x=>!['support','require-text'].includes(x)).join(', ');toggle();
