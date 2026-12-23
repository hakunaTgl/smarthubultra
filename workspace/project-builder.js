import {normalizeWorkflow,normalizeCases,runSuite,successfulPayload,executeWorkflow,STEPS} from './workflow.js';
import {compose,renderWav,verifyWav} from './music.js';
import {RUNTIME_SOURCES} from './project-sources.js';
const json=x=>JSON.stringify(x,null,2)+'\n';
const slug=name=>name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,50)||'smarthub-agent';
const base=(name,goal,architecture,run,test)=>{
  const files={
    'package.json':json({name:slug(name),version:'1.0.0',private:true,type:'module',engines:{node:'>=22'},scripts:{start:'node src/cli.js',test:'node --test tests/agent.test.js'}}),
    'ARCHITECTURE.md':architecture,
    'README.md':'# '+name+'\n\nGoal: '+goal+'\n\nRequirements: Node.js 22 or newer. No package installation required.\n\nRun `npm test` first. Launch using the command in ARCHITECTURE.md.\n\nLocal only. No external dispatch, credentials, arbitrary shell actions or model calls. Tests prove only their stated assertions, not unrestricted capability.\n',
    'src/cli.js':run,'tests/agent.test.js':test
  };
  return files;
};
export function buildWorkflowProject(raw,cases,{fixtureOrigin="independent expected outputs from the project designer",rejections=[]}={}){
  const workflow=normalizeWorkflow(raw),fixtures=normalizeCases(cases);
  const receipt=runSuite(workflow,fixtures);successfulPayload(receipt);
  if(!Array.isArray(rejections)||rejections.length>8)throw Error('Use at most eight rejection checks.');
  const negative=rejections.map(c=>{
    if(!c||typeof c.name!=='string'||!c.name.trim()||c.name.length>70||typeof c.input!=='string'||!c.input.trim()||c.input.length>10000||
       !Number.isInteger(c.stage)||c.stage<1||c.stage>workflow.steps.length)throw Error('Invalid rejection check.');
    const r=executeWorkflow(workflow,c.input);
    if(r.status!=='blocked'||r.output!==null||r.trace.length!==c.stage||r.trace.at(-1).status!=='blocked')throw Error('Expected rejection failed: '+c.name);
    return {name:c.name,input:c.input,stage:c.stage};
  });
  const stages=workflow.steps.map((s,i)=>(i+1)+'. '+STEPS[s.kind]).join('\n');
  const architecture='# Architecture\n\nUser goal → validated configuration → bounded stages → checked output → result.\n\n'+stages+'\n\nContracts: one to eight local stages; validate input/config; halt at first blocked stage; no external actions.\n\nRun: `node src/cli.js "your input"` (or pipe multiline text into stdin).\n\nTests: '+fixtures.length+' '+fixtureOrigin+'; '+negative.length+' expected rejection checks.\n';
  const cli=`import fs from 'node:fs';\nimport {executeWorkflow} from './workflow.js';\nconst spec=JSON.parse(fs.readFileSync(new URL('../workflow.json',import.meta.url),'utf8'));\ntry{const input=process.argv.length>2?process.argv.slice(2).join(' '):fs.readFileSync(0,'utf8');const result=executeWorkflow(spec,input);if(result.status!=='executed')throw Error(JSON.stringify(result.trace));process.stdout.write(result.output+'\\n');}catch(e){console.error(e.message);process.exitCode=1;}\n`;
  const test=`import test from 'node:test';\nimport assert from 'node:assert/strict';\nimport fs from 'node:fs';\nimport {executeWorkflow} from '../src/workflow.js';\nconst spec=JSON.parse(fs.readFileSync(new URL('../workflow.json',import.meta.url)));\nconst fixtures=JSON.parse(fs.readFileSync(new URL('./fixtures.json',import.meta.url)));\nfor (const c of fixtures)test(c.name,()=>{const r=executeWorkflow(spec,c.input);assert.equal(r.status,'executed');assert.equal(r.output,c.expected)});\ntest('empty input rejected',()=>assert.throws(()=>executeWorkflow(spec,'')));\n`+(negative.length?`import {spawnSync} from 'node:child_process';\nimport {fileURLToPath} from 'node:url';\nconst rejected=JSON.parse(fs.readFileSync(new URL('./rejections.json',import.meta.url)));\nfor(const c of rejected)test(c.name,()=>{const r=executeWorkflow(spec,c.input);assert.equal(r.status,'blocked');assert.equal(r.output,null);assert.equal(r.trace.length,c.stage);const cli=spawnSync(process.execPath,[fileURLToPath(new URL('../src/cli.js',import.meta.url))],{input:c.input,encoding:'utf8'});assert.equal(cli.status,1);assert.equal(cli.stdout,'')});\n`:'');
  const files=base(workflow.name,workflow.goal,architecture,cli,test);
  Object.assign(files,{'workflow.json':json(workflow),'tests/fixtures.json':json(fixtures),'src/workflow.js':RUNTIME_SOURCES.workflow,'src/engine.js':RUNTIME_SOURCES.engine,'evidence/verification.json':json(receipt)});
  if(negative.length)files['tests/rejections.json']=json(negative);
  if(negative.length||fixtureOrigin.startsWith('guided'))files['evidence/verification.json']=json({...receipt,fixtureOrigin,rejections:negative.map(c=>({...c,verdict:'pass',expected:'blocked with no output'}))});
  return {name:workflow.name,slug:slug(workflow.name),architecture,files,verification:receipt.counts.pass+' / '+fixtures.length+' exact-output tests passed in browser; '+negative.length+' expected rejection '+(negative.length===1?'check':'checks')+' passed. Run exported tests independently.'};
}
export function buildMusicProject(name,goal,prompt){
  if(typeof name!=='string'||!name.trim()||name.length>70||typeof goal!=='string'||goal.length>500)throw Error('Invalid project name or goal.');
  const score=compose(prompt,'project-test'),proof=verifyWav(renderWav(score),score);
  const architecture='# Architecture\n\nPrompt → mood/tempo selection → seeded arrangement → PCM synthesis → WAV validation → local file.\n\nModules: input validation, arrangement engine, pad/bass/lead/drum synthesis, signal validator, CLI.\n\nRun: `node src/cli.js "Make a chill song"`. Writes a new WAV in the current directory; existing files are not overwritten.\n\nThis is a procedural instrumental engine; learned music generation, singing and live trend analysis are outside its capabilities.\n';
  const cli=`import fs from 'node:fs';\nimport {compose,renderWav,verifyWav} from './music.js';\ntry{const prompt=process.argv.slice(2).join(' ');const score=compose(prompt,crypto.randomUUID());const wav=renderWav(score);const evidence=verifyWav(wav,score);const path='song-'+crypto.randomUUID()+'.wav';fs.writeFileSync(path,Buffer.from(wav),{flag:'wx'});console.log(JSON.stringify({path,evidence}));}catch(e){console.error(e.message);process.exitCode=1;}\n`;
  const test=`import test from 'node:test';\nimport assert from 'node:assert/strict';\nimport fs from 'node:fs';\nimport {compose,renderWav,verifyWav} from '../src/music.js';\nconst {prompt}=JSON.parse(fs.readFileSync(new URL('./fixtures.json',import.meta.url),'utf8'));\ntest('valid audio generated',()=>{const s=compose(prompt,'project-test');assert.ok(verifyWav(renderWav(s),s).durationSeconds>10)});\ntest('invalid input rejected',()=>assert.throws(()=>compose('')));\n`;
  const files=base(name,goal,architecture,cli,test);
  Object.assign(files,{'src/music.js':RUNTIME_SOURCES.music,'tests/fixtures.json':json({prompt}),'evidence/verification.json':json(proof)});
  return {name,slug:slug(name),architecture,files,verification:'Instrumental score and WAV validated in browser; run exported tests independently.'};
}
// ZIP store (uncompressed), fixed bounded project paths, no dynamic code evaluation.
const enc=new TextEncoder();
// 12 fixtures can contain 10k input and 20k expected/output chars each.
// JSON control-character escapes can require six bytes per character.
const MAX_FILE_BYTES=8*1024*1024, MAX_ZIP_BYTES=12*1024*1024;
function crc32(bytes){let crc=0xffffffff;for(const byte of bytes){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}return (crc^0xffffffff)>>>0}
export function zipProject(project){
  const parts=[],central=[];let offset=0,centralSize=0;
  if(typeof project.slug!=='string'||!/^[a-z0-9-]{1,50}$/.test(project.slug))throw Error('Invalid project directory.');
  const entries=Object.entries(project.files);
  if(!entries.length||entries.length>30)throw Error('Invalid project file count.');
  for(const [path,source] of entries){
    if(!/^[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*$/.test(path)||path.split('/').some(p=>p==='.'||p==='..'))throw Error('Invalid project path.');
    const name=enc.encode(project.slug+'/'+path),data=enc.encode(source);
    if(data.length>MAX_FILE_BYTES||offset+data.length+30+name.length+centralSize+46+name.length+22>MAX_ZIP_BYTES)throw Error('Project exceeds the bounded export size; shorten the fixture data.');
    const crc=crc32(data);
    const local=new Uint8Array(30+name.length),a=new DataView(local.buffer);
    a.setUint32(0,0x04034b50,true);a.setUint16(4,20,true);a.setUint32(14,crc,true);a.setUint32(18,data.length,true);a.setUint32(22,data.length,true);a.setUint16(26,name.length,true);local.set(name,30);
    const entry=new Uint8Array(46+name.length),b=new DataView(entry.buffer);
    b.setUint32(0,0x02014b50,true);b.setUint16(4,20,true);b.setUint16(6,20,true);b.setUint32(16,crc,true);b.setUint32(20,data.length,true);b.setUint32(24,data.length,true);b.setUint16(28,name.length,true);b.setUint32(42,offset,true);entry.set(name,46);
    parts.push(local,data);central.push(entry);offset+=local.length+data.length;centralSize+=entry.length;
  }
  const end=new Uint8Array(22),v=new DataView(end.buffer);v.setUint32(0,0x06054b50,true);v.setUint16(8,entries.length,true);v.setUint16(10,entries.length,true);v.setUint32(12,centralSize,true);v.setUint32(16,offset,true);
  const output=new Uint8Array(offset+centralSize+end.length);let i=0;for(const part of [...parts,...central,end]){output.set(part,i);i+=part.length}return output;
}
