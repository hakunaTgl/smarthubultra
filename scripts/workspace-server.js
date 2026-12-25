import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import {planWithModel} from './model-planner.js';
import {runIsolated} from './ai-sandbox.js';
import {validateSource} from '../workspace/ai-core.js';
import {proposeAI,buildAI,packageAI} from './ai-engineer.js';
const files = new Map([['/','index.html'],['/index.html','index.html'],['/workspace/index.html','index.html'],['/studio.css','studio.css'],['/workspace/studio.css','studio.css'],['/studio.js','studio.js'],['/workspace/studio.js','studio.js'],['/engine.js','engine.js'],['/workspace/engine.js','engine.js']]);
for (const name of ["workflow.js","workflow-ui.js","music.js","project-ui.js","project-builder.js","project-sources.js","guided-builder.js","guided-ui.js","ai-ui.js","ai-blueprint.js","ai-core.js","lab-ui.js","lab-core.js","lab-session.js"]) {files.set("/"+name,name);files.set("/workspace/"+name,name);}
const mime = {html:'text/html; charset=utf-8',css:'text/css; charset=utf-8',js:'text/javascript; charset=utf-8'};
const port = Number(process.env.PORT || 4177);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Invalid port');
let planning=false;
createServer(async(req,res)=>{
  const host='127.0.0.1:'+port,origin='http://'+host;
  if(req.headers.host!==host){res.writeHead(403).end('Use the exact local address printed by the launcher.');return}
  const path = new URL(req.url,origin).pathname;
  if(['/api/local-plan','/api/ai-plan','/api/ai-build','/api/lab-run'].includes(path)){
    const reply=(status,data)=>res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}).end(JSON.stringify(data));
    if(req.method!=='POST'||req.headers.origin!==origin||req.headers['content-type']!=='application/json')return reply(403,{error:'Only same-origin local requests are allowed.'});
    if(planning)return reply(429,{error:'A model request is already running.'});
    planning=true;
    try{
      let bytes=0,parts=[];
      for await(const part of req){bytes+=part.length;if(bytes>(path==='/api/local-plan'?4096:240000)){reply(413,{error:'Request too large.'});return}parts.push(part)}
      const body=JSON.parse(Buffer.concat(parts).toString('utf8'));
      if(path==='/api/lab-run'){
        const source=validateSource({files:Object.entries(body.files||{}).map(([path,content])=>({path,content}))});
        if(typeof body.input!=='string'||body.input.length>4000)throw Error('Invalid input.');
        return reply(200,{output:await runIsolated(source,body.input)});
      }
      if(path==='/api/ai-plan')return reply(200,await proposeAI(body.goal));
      if(path==='/api/ai-build'){
        const result=await buildAI(body.plan);
        return reply(200,result.verified?{verified:true,project:await packageAI(result)}:result);
      }
      const proposal=await planWithModel(body.goal,{model:process.env.SMART_HUB_MODEL||'qwen2.5:1.5b'});
      reply(200,{proposal});
    }catch(e){reply(422,{error:(path==='/api/lab-run'?'Isolated execution failed. ':'Local AI request failed. Ensure Ollama and the selected model are running. ')+String(e.message).slice(0,250)})}
    finally{planning=false}
    return;
  }
  const file = files.get(path);
  if (req.method!=='GET' && req.method!=='HEAD') {res.writeHead(405).end();return}
  if(!file){res.writeHead(404).end('Not found');return}
  try {
    let data=await readFile(new URL('../workspace/'+file,import.meta.url));
    if(file==='index.html')data=Buffer.from(data.toString('utf8').replace('</head>','<meta name="local-planner" content="enabled"></head>'));
    res.writeHead(200,{'Content-Type':mime[file.split('.').pop()],'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; media-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"});
    res.end(req.method==='HEAD'?undefined:data);
  } catch {res.writeHead(500).end('Workspace asset unavailable');}
}).listen(port,'127.0.0.1',()=>console.log('Smart Hub Ultra local workspace: http://127.0.0.1:'+port));
