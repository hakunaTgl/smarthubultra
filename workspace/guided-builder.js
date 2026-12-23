import {normalizeWorkflow, STEPS, executeWorkflow} from './workflow.js';
import {buildWorkflowProject, buildMusicProject} from './project-builder.js';

// Bounded intent composition. Never infer credentials, external authority, or
// new executable capabilities from an ambiguous goal.
const EXTERNAL=/\b(?:send(?:s|ing)?|post(?:s|ing)?|publish\w*|upload\w*|download\w*|delet\w*|purchas\w*|buy(?:s|ing)?|trad(?:e|es|ing)|scrap\w*|hack\w*|exploit\w*|bypass\w*|passwords?|credentials?|log\s*in|login|connect\w*|schedul\w*|monitor\w*|control\w*|automat\w*|deploy\w*|integrat\w*|api|webhooks?|live\s+trends?|trending|brows\w*|search\s+(?:the\s+)?web|record\w*|voice\s+clone)\b/i;
const UNKNOWN=/\b(?:predict|forecast|research|summariz(?:e|ation)|translate|generate\s+(?:images?|videos?|code)|write\s+(?:an?\s+)?(?:app|software)|web\s+app|website|vocal[s]?|lyrics|singing|chatbot|respond\s+to\s+anything)\b/i;
const LABELS={
 clean:'Trim spaces and remove blank lines',unique:'Remove duplicate lines',sort:'Alphabetize lines',
 checklist:'Turn lines into numbered tasks',analytics:'Count words, characters and nonempty lines',
 payload:'Wrap the result in a JSON data object',json:'Check and format a JSON document',
 'require-text':'Stop if required text is missing',greeting:'Create a welcome message',
 notification:'Prepare a message draft (do not send)',support:'Look up a supplied answer',echo:'Return text unchanged'
};
function step(kind,config=''){return {kind,config}}
function blocked(message,question){return {kind:'clarify',message,question};}
function describe(steps){return steps.map(({kind,config})=>LABELS[kind]+(config&&kind==='require-text'?': '+config:''));}
function identifyGuard(goal){
 // Capture precisely one operand adjacent to a recognized condition.
 const m=goal.match(/(\b(?:if\s+(?:it|the\s+(?:input|list|text))\s+(?:does\s+not|doesn['’]t)\s+contain|must\s+contain|require(?:d)?\s+text|require)\s+)("([^"\r\n]{1,120})"|“([^”\r\n]{1,120})”|([^"“”'\s,.;!?&+\/]+))/i);
 if(!m)return null;
 const value=m[3]??m[4]??m[5];
 const after=goal.slice(m.index+m[0].length);
 if(!value.trim()||/^\s*[&+\/]/.test(after))return null;
 if(/^\s+(?:and|or)\b/i.test(after)&&!/^\s+and\s+(?:stop|halt|reject|block|export|package|sort|deduplicate|clean|format)\b/i.test(after))return null;
 // Never truncate an unquoted multi-word requirement to its first word.
 if(m[5]&&/^\s+[a-z]/i.test(after)&&!/^\s+(?:then|otherwise|and\s+(?:stop|halt|reject|block|export|package|sort|deduplicate|clean|format)|before|to\s+continue)\b/i.test(after))return null;
 const from=m.index+m[1].length,to=m.index+m[0].length;
 return {value,masked:goal.slice(0,from)+' '.repeat(to-from)+goal.slice(to)};
}
export function inferGoal(raw,extra=''){
 const goal=typeof raw==='string'?raw.trim():'';
 if(!goal||goal.length>500)return blocked('Give SmartHub a short goal.','What should the bot help you accomplish?');
 const parsedGuard=identifyGuard(goal),intent=parsedGuard?.masked??goal;
 // Only discard an entire, clearly bounded no-send clause. Never remove a
 // partial negation and accidentally interpret its object as an action.
 const actionText=intent.replace(/\b(?:do not|don['’]t|never)\s+send(?:\s+(?:it|anything|the message|a notification|notifications?|messages?))?(?=\s*(?:[.;,!?]|$))/gi,'');
 // Do not let a negated or preservation instruction become a positive action.
 // The required-text predicate and explicit draft-only/no-external constraint
 // are already supported boundaries; other negative modifiers need review.
 const modifiers=actionText.replace(/\b(?:does not|doesn['’]t)\s+contain\b/gi,'contain').replace(/\bno external (?:actions|accounts|dispatch)\b/gi,'');
 if(/\b(?:keep|preserve|retain|leave|avoid|skip|omit|without|no|not|never|don['’]t|doesn['’]t)\b/i.test(modifiers))
   return blocked('I found a preservation or exclusion instruction. I will not guess which transformations it rules out.','State the positive operations you want, or use Advanced tools to explicitly select only the permitted stages.');
 if(EXTERNAL.test(actionText)||UNKNOWN.test(actionText))return blocked('That request needs a capability outside the current local builder. Nothing has been generated.','Can a local draft, checklist, data transform or instrumental composer solve part of the goal?');
 const has=re=>re.test(actionText);
 const musical=has(/\b(?:music|song|beat|instrumental|soundtrack|composer)\b/i);
 const data=has(/\b(?:json|payload|data\s+object)\b/i);
 const faq=has(/\b(?:faq|frequently asked questions|support answers?|question.answer)\b/i);
 const checklist=has(/\b(?:checklist|to.do|tasks?|reminders?|prepare|prep|organize|rehearsal)\b/i);
 const clean=has(/\b(?:clean|tidy|trim|organize|organise|normalize|normalise)\b/i);
 const unique=has(/\b(?:dedup\w*|duplicat\w*|unique|repeat(?:ed|s)?)\b/i);
 const sort=has(/\b(?:sort\w*|alphabeti[sz]\w*|alphabetical(?:ly)?|a\s+to\s+z)\b/i);
 // The supported sort stage is ascending lexical order, not a generic order-by.
 // Do not infer ascending output from an explicit contrary ordering request.
 if(has(/\b(?:descending|reverse|z\s+to\s+a|z\s*[-–]\s*a|largest\s+first|highest\s+first|newest\s+first|latest\s+first|oldest\s+first|numeric(?:ally)?|case[- ]insensitive|by\s+(?:date|time|length|size|number|priority))\b/i))
   return blocked('The current sort stage only supports ascending text order.','Use A to Z text sorting, or clarify the ordering you need before building.');
 const count=has(/\b(?:count|analytics|statistics|word\s+count)\b/i);
 const greeting=has(/\b(?:welcome|greet\w*)\b/i);
 const draft=has(/\b(?:draft|notification|announcement)\b/i);
 const echo=has(/\b(?:echo|unchanged)\b/i);
 // A recognized guard may not mask an additional or unrepresentable branch.
 const markers=actionText.match(/\b(?:if|unless|must\s+contain|require(?:d)?(?:\s+text)?|except|when)\b/gi)||[];
 const requires=markers.length>0||has(/\b(?:doesn['’]t\s+contain|does\s+not\s+contain)\b/i);
 if(markers.length>1||has(/\b(?:else|unless|except)\b/i)||
    (requires&&has(/\b(?:or|and)\s+["“']/i))||
    (requires&&has(/\b(?:or)\b/i))||
    (has(/\bif\b/i)&&!has(/\b(?:stop|halt|reject|block)\b/i)))
   return blocked('The goal has multiple or unsupported conditions. I cannot safely reduce them to one guard.','Describe one exact required-text rule first, or use Advanced tools to specify all of the conditions.');
 const guard=parsedGuard?.value;
 if(requires&&!guard)return blocked('The condition is unclear.','What exact text must be present before the bot continues? Put it in double quotes after “must contain”.');
 if(musical){
   if(data||faq||count||greeting||draft||requires||unique||sort||checklist||clean||echo)return blocked('The goal mixes music and text processing.','Which output do you want first: an instrumental track or a text workflow?');
   return {kind:'music',name:'Music Composer',goal,prompt:goal,summary:'Build a local instrumental composer that creates a playable WAV.',assumptions:['Instrumental only, with no vocals or live trend data.','Uses procedural composition, not a learned music model.'],stages:['Choose mood and tempo','Arrange melody, chords, bass and drums','Synthesize audio','Verify WAV structure and signal']};
 }
 if([faq,count,greeting,draft,echo].filter(Boolean).length>1 || (checklist&&(count||greeting||draft||faq||echo)) || (echo&&(clean||unique||sort||requires)))
   return blocked('Several different outputs are requested.','Which output should the bot produce: a checklist, a draft, a welcome, an FAQ answer, or analytics?');
 const steps=[];
 const jsonFormat=has(/\b(?:format|validate|pretty.print)\s+json\b/i);
 if(jsonFormat&&(clean||unique||sort||checklist||faq||count||greeting||draft||requires||echo))return blocked('JSON documents and line-by-line processing need different input contracts.','Should the input be a JSON document or plain text?');
 if(jsonFormat)steps.push(step('json'));
 else {
  if(clean||unique||sort||checklist)steps.push(step('clean'));
  if(guard)steps.push(step('require-text',guard));
  if(unique||checklist)steps.push(step('unique'));
  if(sort)steps.push(step('sort'));
  if(faq){
   if(!extra.trim())return {kind:'clarify',message:'I can build a FAQ responder from your own answers.',question:'Add at least one real question | answer pair. I will not invent your business facts.',needsFaq:true};
   steps.push(step('support',extra));
  }else if(count)steps.push(step('analytics'));
  else if(greeting)steps.push(step('greeting'));
  else if(draft)steps.push(step('notification'));
  else if(checklist&&!data)steps.push(step('checklist'));
  else if(echo)steps.push(step('echo'));
 }
 if(data&&(!jsonFormat||has(/\b(?:payload|data\s+object|package)\b/i)))steps.push(step('payload'));
 if(!steps.length)return blocked('I could not identify a supported output from those words.','What should it produce? For example: “music bot”, “organize tasks”, “welcome guests”, or “clean duplicates and export JSON”.');
 if(faq&&(clean||unique||sort||guard))return blocked('FAQ lookup expects one question at a time.','Use a FAQ goal without list processing, or build the list processor separately.');
 const name=faq?'FAQ Assistant':count?'Text Insights Bot':greeting?'Welcome Bot':draft?'Draft Assistant':jsonFormat?'JSON Formatter':data?'Data Workflow Bot':checklist?'Task Organizer':'Text Workflow Bot';
 const workflow=normalizeWorkflow({name,goal,steps});
 return {kind:'workflow',name,goal,workflow,summary:'Build '+name+' as a local project with '+steps.length+' step'+(steps.length===1?'':'s')+'. The exact behavior is shown below.',
  assumptions:['Input is '+(jsonFormat?'a JSON document':faq?'one question':greeting?'a guest name':'text or one item per line')+'.','No external accounts, messages, or PC actions.',...(checklist&&data?['JSON output contains cleaned plain lines; no numbering is added.']:[]),...(checklist?['Task lists are cleaned and duplicates removed.']:[]),...(guard?['The required text is case-sensitive.']:[])],stages:describe(workflow.steps)};
}

// Independent fixture oracle: derive expected values from the reviewed contract,
// never from executeWorkflow's output. These are generated examples, not user
// acceptance criteria. Users can replace expected fields before release.
function reference(input,steps){
 let value=input;
 for(const {kind,config} of steps){
  switch(kind){
   case 'clean':value=value.match(/[^\r\n]+/g)?.map(x=>x.trim()).filter(x=>x.length).join('\n')??'';break;
   case 'unique':{const lines=value.split('\n');value=lines.filter((x,i)=>x!==''&&lines.indexOf(x)===i).join('\n');break;}
   case 'sort':{const lines=value.split('\n');for(let i=1;i<lines.length;i++){const x=lines[i];let j=i-1;while(j>=0&&lines[j]>x){lines[j+1]=lines[j];j--}lines[j+1]=x;}value=lines.join('\n');break;}
   case 'checklist':value=value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean).map((x,i)=>`${i+1}. ${x}`).join('\n');break;
   case 'analytics':value=JSON.stringify({words:(value.trim().match(/\S+/gu)||[]).length,characters:[...value].length,lines:value.split(/\r?\n/).reduce((n,x)=>n+Number(!!x.trim()),0)});break;
   case 'greeting':value=`Welcome, ${value.trim()}!`;break;
   case 'notification':value=`Draft: ${value.trim()}`;break;
   case 'payload':value=JSON.stringify({type:'local_text',text:value});break;
   case 'json':value=JSON.stringify(JSON.parse(value),null,2);break;
   case 'support':{const pairs=config.split('\n').filter(x=>x.trim());const match=pairs.find(x=>x.substring(0,x.indexOf('|')).trim().toLowerCase()===value.trim().toLowerCase());value=match?match.substring(match.indexOf('|')+1).trim():'No matching answer. Human review needed.';break;}
   case 'require-text':if(value.indexOf(config)<0)throw Error('Required text absent');break;
   case 'echo':break;
   default:throw Error('Unsupported test contract: '+kind);
  }
 }
 return value;
}
export function suggestedCases(workflow){
 const spec=normalizeWorkflow(workflow),steps=spec.steps;
 const first=kind=>steps.find(s=>s.kind===kind);
 const guard=first('require-text');
 let inputs=['  Zebra cue \nCue lights\n\nCue lights ','Review code\nRun tests\nReview code'];
 if(first('json'))inputs=['{"b":2,"a":1}','{"items":["one","two"]}'];
 if(first('greeting'))inputs=['Alex','  Morgan  '];
 if(first('notification'))inputs=['Meeting starts at 7.','  Bring your notes.  '];
 if(first('support')){
   const config=first('support').config;
   const question=config.split('\n').find(x=>x.trim()).split('|')[0].trim();
   let missing='Unlisted question';
   while(config.split('\n').some(x=>x.split('|')[0].trim().toLowerCase()===missing.toLowerCase()))missing+='?';
   inputs=[question,missing];
 }
 if(guard){
  // A line-cleaning stage trims edges. Keep exact leading/trailing guard
  // whitespace inside a non-whitespace line when making positive examples.
  const sample=guard.config===guard.config.trim()?guard.config:'Example:'+guard.config+':end';
  inputs=inputs.map(x=>sample+'\n'+x);
 }
 const cases=inputs.map((input,i)=>({name:'Example '+(i+1),input,expected:reference(input,steps)}));
 const rejections=[];
 if(guard){
  const absent=guard.config==='A'?'B':'A';
  rejections.push({name:'Required text missing',input:absent,stage:steps.indexOf(guard)+1});
 }
 if(first('json'))rejections.push({name:'Invalid JSON',input:'not a JSON document',stage:steps.indexOf(first('json'))+1});
 return {cases,rejections};
}
export function buildGuidedProject(plan,cases=plan.cases,rejections=plan.rejections){
 if(plan.kind==='music')return buildMusicProject(plan.name,plan.goal,plan.prompt);
 if(plan.kind!=='workflow')throw Error('Resolve the goal first.');
 const project=buildWorkflowProject(plan.workflow,cases,{fixtureOrigin:'guided examples for the accepted plan',rejections:rejections??[]});
 return project;
}
export {STEPS,executeWorkflow};
