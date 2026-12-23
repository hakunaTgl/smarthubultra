// Local procedural instrumental generator. No external models or samples.
const RATE=22050, BARS=8, STEPS=16, TAU=Math.PI*2;
const hash=s=>{let h=2166136261;for(const c of s){h^=c.codePointAt(0);h=Math.imul(h,16777619)}return h>>>0};
function random(seed){let x=seed||1;return()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)/4294967296}}
const choose=(xs,r)=>xs[Math.floor(r()*xs.length)];
export function compose(prompt,variation='default'){
  if(typeof prompt!=='string'||!prompt.trim()||prompt.length>1000)throw Error('Describe the instrumental in 1–1000 characters.');
  if(typeof variation!=='string'||variation.length>100)throw Error('Invalid variation.');
  const seed=hash(prompt+'|'+variation),r=random(seed);
  const mood=/chill|lo.?fi|calm|slow|sad/i.test(prompt)?'Chill':/dance|house|edm|upbeat|fast/i.test(prompt)?'Dance':'Pop groove';
  const bpm=mood==='Chill'?86:mood==='Dance'?124:108;
  const root=choose([48,50,53,55,57],r);
  const scale=mood==='Chill'?[0,2,3,5,7,8,10]:[0,2,4,5,7,9,11];
  const chordDegrees=[0,4,5,3,0,4,5,3];
  const notes=[];
  for(let bar=0;bar<BARS;bar++){
    const degree=chordDegrees[bar],chord=[0,2,4].map(d=>scale[(degree+d)%7]+(degree+d>=7?12:0));
    const bass=root+scale[degree]-12;
    for(const semitone of chord)notes.push({step:bar*STEPS,length:16,midi:root+semitone,instrument:'pad'});
    for(const s of [0,6,8,14])notes.push({step:bar*STEPS+s,length:2,midi:bass+(s===14?12:0),instrument:'bass'});
    for(const s of [0,3,6,8,11,14]){
      if(s!==0&&r()<.16)continue;
      const melody=choose(chord,r)+12+(r()<.13?12:0);
      // Preserve the pitch class when the optional upper octave exceeds the score contract.
      const pitch=root+melody;
      notes.push({step:bar*STEPS+s,length:s%2?1:2,midi:pitch>96?pitch-12:pitch,instrument:'lead'});
    }
  }
  return {version:1,style:'procedural instrumental',mood,bpm,bars:BARS,seed,root,notes};
}
export function validateScore(s){
  if(!s||s.version!==1||s.bars!==BARS||!Number.isInteger(s.bpm)||s.bpm<70||s.bpm>150||!Number.isInteger(s.seed)||s.seed<0||s.seed>4294967295||!Array.isArray(s.notes)||s.notes.length<40||s.notes.length>200)throw Error('Invalid composition.');
  for(const n of s.notes){
    if(!n||!Number.isInteger(n.step)||n.step<0||n.step>=BARS*STEPS||!Number.isInteger(n.length)||n.length<1||n.length>16||n.step+n.length>BARS*STEPS||
        !Number.isInteger(n.midi)||n.midi<24||n.midi>96||!['pad','bass','lead'].includes(n.instrument))throw Error('Invalid note.');
  }
  for(const instrument of ['pad','bass','lead'])if(!s.notes.some(n=>n.instrument===instrument))throw Error('Missing instrument.');
  return s;
}
export function renderWav(score){
  const s=validateScore(score),stepSeconds=60/s.bpm/4,frames=Math.ceil(BARS*STEPS*stepSeconds*RATE);
  const mix=new Float32Array(frames),noise=random(s.seed^0xfedcba98);
  function add(start,len,fn){const offset=Math.round(start*stepSeconds*RATE),count=Math.min(frames-offset,Math.round(len*stepSeconds*RATE));for(let i=0;i<count;i++)mix[offset+i]+=fn(i/RATE,i/count)}
  for(const n of s.notes){
    const f=440*Math.pow(2,(n.midi-69)/12);
    add(n.step,n.length,(t,u)=>{
      const attack=Math.min(1,t/(n.instrument==='pad'?.07:.009)),release=Math.min(1,(1-u)*8),env=attack*release,phase=TAU*f*t;
      if(n.instrument==='pad')return .062*env*(Math.sin(phase)+.28*Math.sin(2*phase));
      if(n.instrument==='bass')return .17*env*(Math.sin(phase)+.22*Math.sin(2*phase))*Math.exp(-t*1.5);
      return .11*env*(Math.sin(phase)+.24*Math.sin(3*phase))*Math.exp(-t*2);
    });
  }
  for(let bar=0;bar<BARS;bar++){
    for(const i of [0,8])add(bar*STEPS+i,3,t=>.24*Math.sin(TAU*(48*t+2.6*(1-Math.exp(-t*22))))*Math.exp(-t*14));
    for(const i of [4,12])add(bar*STEPS+i,2,t=>.13*(noise()*2-1)*Math.exp(-t*24));
    for(let i=0;i<STEPS;i+=2)add(bar*STEPS+i,1,t=>.035*(noise()*2-1)*Math.exp(-t*55));
  }
  let peak=0;for(const sample of mix)peak=Math.max(peak,Math.abs(sample));
  if(!Number.isFinite(peak)||peak<.001)throw Error('Rendered audio is silent or invalid.');
  const wav=new ArrayBuffer(44+frames*2),v=new DataView(wav);
  const label=(off,str)=>{for(let i=0;i<str.length;i++)v.setUint8(off+i,str.charCodeAt(i))};
  label(0,'RIFF');v.setUint32(4,wav.byteLength-8,true);label(8,'WAVE');label(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,RATE,true);v.setUint32(28,RATE*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);label(36,'data');v.setUint32(40,frames*2,true);
  const gain=.88/peak;
  for(let i=0;i<frames;i++){const fade=Math.min(1,i/(RATE*.02),(frames-1-i)/(RATE*.08));v.setInt16(44+i*2,Math.round(mix[i]*gain*fade*32767),true)}
  return wav;
}
export function verifyWav(wav,score){
  validateScore(score);
  const v=new DataView(wav),label=(o,n)=>String.fromCharCode(...new Uint8Array(wav,o,n));
  const rate=v.getUint32(24,true),frames=(wav.byteLength-44)/2;
  if(label(0,4)!=='RIFF'||label(8,4)!=='WAVE'||label(36,4)!=='data'||v.getUint16(20,true)!==1||v.getUint16(22,true)!==1||v.getUint16(34,true)!==16||v.getUint32(40,true)!==frames*2||rate!==RATE||Math.abs(frames/rate-BARS*4*60/score.bpm)>.001)throw Error('WAV format/duration validation failed.');
  let energy=0,peak=0;for(let i=0;i<frames;i++){const x=v.getInt16(44+i*2,true)/32768;energy+=x*x;peak=Math.max(peak,Math.abs(x))}
  const rms=Math.sqrt(energy/frames);
  if(rms<.01||peak>.95)throw Error('WAV signal validation failed.');
  return {method:'score-and-wav-structure',durationSeconds:Math.round(frames/rate*100)/100,sampleRate:rate,notes:score.notes.length,rms:Math.round(rms*1000)/1000};
}
export function musicReceipt(bot,prompt,variation=crypto.randomUUID()){
  const start=performance.now(),score=compose(prompt,variation),wav=renderWav(score),verification=verifyWav(wav,score);
  return {wav,receipt:{id:crypto.randomUUID(),botId:bot.id,botName:bot.name,template:'music',input:prompt,output:JSON.stringify(score),expected:'Valid non-silent instrumental WAV with composition structure',verdict:'pass',verification,durationMs:Math.round((performance.now()-start)*100)/100,at:new Date().toISOString()}};
}
export function needsMusicTemplate(name,purpose,input=''){
  return /\b(?:music ai|make (?:a |an )?song|create(?:s)? (?:trending )?songs?|compose(?:s)? (?:a |an )?(?:song|music)|generate (?:a |an )?(?:song|music|instrumental))\b/i.test([name,purpose,input].join(' '));
}
