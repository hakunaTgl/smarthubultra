import {TEMPLATES, normalizeBot, runWithReceipt, importBlueprint} from './engine.js';
import {musicReceipt,needsMusicTemplate,renderWav,verifyWav} from './music.js';
const $ = id => document.getElementById(id);
const key = 'smarthub-ultra-verified-workspace-v1';
let state,raw;
try {
  const saved = localStorage.getItem(key);raw=saved;
  state = saved ? JSON.parse(saved) : {bots:[], receipts:[]};
  if (!Array.isArray(state.bots) || !Array.isArray(state.receipts)) throw new Error('Invalid saved data.');
} catch (e) {
  $('notice').textContent = 'Storage could not be read. Refusing to overwrite existing records. ' + e.message;
  for (const el of document.querySelectorAll('button,input,select,textarea')) el.disabled = true;
  throw e;
}
function save(next) {
  if(localStorage.getItem(key)!==raw)throw Error('Another tab updated your bots or receipts. Reload before saving.');
  const serialized = JSON.stringify(next);
  if(serialized.length>1500000)throw Error('Bot history storage limit reached. Export receipts, then clear receipt history; bots will be retained.');
  localStorage.setItem(key, serialized);
  if (localStorage.getItem(key) !== serialized) throw new Error('Storage readback failed.');
  raw=serialized;state = next;
}
function status(message, error=false) { $('notice').textContent = message; $('notice').className = error ? 'fail' : ''; }
function element(tag, value, cls) { const e=document.createElement(tag); if(value!==undefined)e.textContent=value; if(cls)e.className=cls; return e; }
function button(label, fn) { const e=element('button',label); e.type='button'; e.addEventListener('click',()=>{try{fn()}catch(x){status(x.message,true)}}); return e; }
function download(name, data) {
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  const a=document.createElement('a'); a.href=url; a.download=name; a.click(); setTimeout(()=>URL.revokeObjectURL(url),1000);
}
let audioUrl=null;
function clearAudio(){if(audioUrl)URL.revokeObjectURL(audioUrl);audioUrl=null;$('music-panel').hidden=true;$('song-player').removeAttribute('src');$('song-player').load();}
function showAudio(receipt,wav){
  clearAudio();const score=JSON.parse(receipt.output);
  audioUrl=URL.createObjectURL(new Blob([wav],{type:'audio/wav'}));
  $('song-player').src=audioUrl;$('download-song').href=audioUrl;$('download-song').download='smarthub-instrumental-'+score.seed+'.wav';
  $('music-panel').hidden=false;$('song-info').textContent=score.mood+' · '+score.bpm+' BPM · '+receipt.verification.durationSeconds+' seconds · '+receipt.verification.notes+' notes';
}
function upgradeMusic(b){
  const upgraded={...b,template:'music',config:''};
  save({...state,bots:state.bots.map(x=>x.id===b.id?upgraded:x)});render();$('selected-bot').value=b.id;updateRun();status('Music composer enabled. Prior receipts retained. Enter a song prompt and execute.');
}
function updateRun(){
  const b=state.bots.find(x=>x.id===$('selected-bot').value),music=b?.template==='music';
  $('exact-wrap').hidden=music;$('music-contract').hidden=!music;
  $('upgrade-selected').hidden=!(b&&b.template!=='music'&&needsMusicTemplate(b.name,b.purpose,$('input').value));
}
function render() {
  const selected=$('selected-bot').value;
  $('bot-count').textContent=state.bots.length;
  $('run-count').textContent=state.receipts.length;
  $('pass-count').textContent=state.receipts.filter(r=>r.verdict==='pass').length;
  $('fail-count').textContent=state.receipts.filter(r=>r.verdict==='fail').length;
  $('bots').replaceChildren(); $('selected-bot').replaceChildren();
  for(const b of state.bots) {
    const opt=element('option',b.name+' · '+TEMPLATES[b.template]?.label); opt.value=b.id; $('selected-bot').append(opt);
    const card=element('article',undefined,'bot'); card.append(element('h3',b.name),element('p',TEMPLATES[b.template]?.label+' · '+(b.purpose||'No purpose set'),'muted'));
    const actions=element('div',undefined,'actions');
    actions.append(button('Select',()=>{$('selected-bot').value=b.id;updateRun();status('Selected '+b.name)}),button('Export',()=>download('bot-blueprint.json',{version:1,bot:normalizeBot(b)})),button('Delete',()=>{if(!confirm('Delete '+b.name+'? Existing run receipts will be retained.'))return;save({...state,bots:state.bots.filter(x=>x.id!==b.id)});render();status('Bot deleted.')})); if(b.template!=='music'&&needsMusicTemplate(b.name,b.purpose)){card.append(element('p','Capability mismatch: this template does not create music.','fail'));actions.append(button('Switch to music composer',()=>upgradeMusic(b)))} card.append(actions);$('bots').append(card);
  }
  if(state.bots.some(b=>b.id===selected))$('selected-bot').value=selected;
  if(!state.bots.length){$('bots').append(element('p','No bots yet. Create your first bot.','muted'));$('selected-bot').append(element('option','Create a bot first'));}
  $('run').disabled=!state.bots.length; $('example').disabled=!state.bots.length;
  $('history').replaceChildren();
  if(!state.receipts.length)$('history').append(element('p','No receipts yet. Execute a bot to see evidence.','muted'));
  for(const r of state.receipts){const card=element('article',undefined,'receipt');const label=element('strong',(r.verification?'AUDIO CHECK PASS':r.verdict.toUpperCase())+' · '+r.botName,r.verdict);card.append(label,element('p',r.at+' · '+r.durationMs+' ms','muted'),element('pre','Input: '+r.input+'\nOutput: '+r.output+(r.expected!==''?'\nExpected: '+r.expected:'')));if(r.template==='music'&&r.verification)card.append(button('Replay / export song',()=>{const score=JSON.parse(r.output),wav=renderWav(score);verifyWav(wav,score);showAudio(r,wav);$('music-panel').scrollIntoView({block:'nearest'})}));$('history').append(card)}
  updateRun();
}
function addBot(raw) {
  if(state.bots.length>=100)throw new Error('Workspace limit: 100 bots.');
  const b={...normalizeBot(raw),id:crypto.randomUUID(),createdAt:new Date().toISOString()};
  save({...state,bots:[b,...state.bots]});render();$('selected-bot').value=b.id;updateRun();status('Created and saved '+b.name+'.');return b;
}
for(const [value,t] of Object.entries(TEMPLATES).sort(([a],[b])=>a==='echo'?-1:b==='echo'?1:0)){const opt=element('option',t.label);opt.value=value;$('template').append(opt)}
function updateTemplate(){const v=$('template').value;$('template-description').textContent=TEMPLATES[v].description;$('config-wrap').hidden=v!=='support'}
$('template').addEventListener('change',updateTemplate);updateTemplate();
for(const id of ['name','purpose'])$(id).addEventListener('input',()=>{if(needsMusicTemplate($('name').value,$('purpose').value)){$('template').value='music';updateTemplate()}});
$('selected-bot').addEventListener('change',()=>{clearAudio();updateRun()});$('input').addEventListener('input',updateRun);$('upgrade-selected').addEventListener('click',()=>{const b=state.bots.find(x=>x.id===$('selected-bot').value);if(b)upgradeMusic(b)});
$('build-form').addEventListener('submit',e=>{e.preventDefault();try{addBot({name:$('name').value,purpose:$('purpose').value,template:$('template').value,config:$('config').value});e.currentTarget.reset();updateTemplate()}catch(x){status(x.message,true)}});
$('run-form').addEventListener('submit',e=>{e.preventDefault();try{
  const b=state.bots.find(x=>x.id===$('selected-bot').value);if(!b)throw new Error('Select a bot.');
  clearAudio();
  if(b.template!=='music'&&needsMusicTemplate(b.name,b.purpose,$('input').value)){updateRun();throw Error('This template cannot create music. Switch to music composer first.');}
  if(b.template==='music'){
    const {receipt:r,wav}=musicReceipt(b,$('input').value);
    save({...state,receipts:[r,...state.receipts].slice(0,200)});render();showAudio(r,wav);
    $('result').textContent='New instrumental rendered. Score and WAV structure verified. Listening quality is for you to judge.';
    $('latency').textContent=r.durationMs+' ms';$('verdict').textContent='PASS · Audio file validated';$('verdict').className='pass';status('Instrumental generated and receipt saved.');return;
  }
  const r=runWithReceipt(b,$('input').value,$('expected').value);
  save({...state,receipts:[r,...state.receipts].slice(0,200)});render();$('result').textContent=r.output;$('latency').textContent=r.durationMs+' ms';$('verdict').textContent=r.verdict==='pass'?'PASS · Exact match':r.verdict==='fail'?'FAIL · Output differs':'Executed · Not independently checked';$('verdict').className=r.verdict;
  status('Execution receipt saved.');
}catch(x){$('result').textContent='No verified result.';$('verdict').textContent='Execution failed';$('verdict').className='fail';status(x.message,true)}});
$('example').addEventListener('click',()=>{const b=state.bots.find(x=>x.id===$('selected-bot').value);if(!b)return;const examples={music:['Make a chill pop instrumental',''],echo:['Hello Studio','Hello Studio'],greeting:['Tylor','Welcome, Tylor!'],analytics:['hello world','{"words":2,"characters":11,"lines":1}'],checklist:['Review code\nRun tests','1. Review code\n2. Run tests'],support:['Unknown question','No matching answer. Human review needed.'],notification:['Meeting at 5','Draft: Meeting at 5']};[$('input').value,$('expected').value]=examples[b.template];status('Example loaded; execute to verify.')});
$('import').addEventListener('change',async e=>{try{const f=e.target.files[0];if(!f)return;if(f.size>100000)throw new Error('Blueprint is too large.');addBot(importBlueprint(JSON.parse(await f.text())))}catch(x){status(x.message,true)}finally{e.target.value=''}});
$('clear-receipts').addEventListener('click',()=>{try{if(!confirm('Clear all bot receipts? Saved bots will remain. Export receipts first if you want a backup.'))return;save({...state,receipts:[]});render();clearAudio();status('Receipt history cleared. Bots retained.')}catch(e){status(e.message,true)}});
window.addEventListener('storage',e=>{if(e.key===key&&e.newValue!==raw)status('Another tab changed this workspace. Reload before saving.',true)});
$('export-receipts').addEventListener('click',()=>download('smart-hub-receipts.json',{version:1,receipts:state.receipts}));
render();
