// Hit sounds that sit inside the song. Attacks are unpitched. The few tonal
// layers take their note from the melody under the target, and every hit
// follows the loudness of the passage it lands in.
import {feedbackBank} from './sfx.js';

export const KIT_NAMES={groove:'沙铃律动',band:'沙铃合奏',shaker:'纯沙铃',wood:'木质',classic:'原版'};
// Relative strength of the attack and by the tonal layer.
export const KIT_LEVELS={
  tap:[1,0],double:[1.05,.15],start:[1,.25],finish:[.9,.2],
  star:[1,.36],link:[.95,.3],twinStar:[1.05,.3],linkEnd:[1,.4],
  wrong:[.55,0],key:[.25,0],select:[.5,.4]
};
export const MUSIC_GAIN=.52;
// The layered kits share these instruments. None of them carries a clear note.
export const PARTS=['shake','back','tamb','clap','rim','thump','shimmer'];
const LAYERED=new Set(['groove','band']);
// Which instruments sound together, each with its level in decibels.
export function hitLayers(kit,kind,{k=0,slot=-1,step=0,roll=0,hot=false}={}){
  if(kind==='wrong')return null;
  let out;
  if(kind==='double'||kind==='twinStar')out=[['clap',0],['tamb',-3],['thump',-3]];
  else if(kind==='start')out=[['shimmer',0],[kit==='band'?'rim':'shake',-5]];
  else if(kind==='finish')out=[['tamb',0],['back',-4]];
  else if(kind==='linkEnd')out=[['tamb',0],['shake',-3]];
  else if(kind==='star'||kind==='link'||kind==='key'||kind==='select')out=[[step%2?'back':'shake',0]];
  else if(roll)out=step%2?[['back',0]]:[['shake',0],...(kit==='band'?[['rim',-4]]:[])];
  else out=(kit==='groove'?
    [[['shake',0]],[['shake',0],['tamb',-7]],[['shake',-1],['thump',-2]],[['back',0],['rim',-8]]]:
    [[['tamb',0]],[['clap',0],['back',-7]],[['thump',0],['shake',-2]],[['rim',0],['shake',-6]]])[k&3];
  if(kind==='tap'||kind==='start'){
    // The head of a phrase lands heavier. The bonus section adds a tambourine.
    if(slot===0&&!out.some(x=>x[0]==='thump'))out=[...out,['thump',-3]];
    if(hot&&!out.some(x=>x[0]==='tamb'))out=[...out,['tamb',-5]];
  }
  const total=Math.sqrt(out.reduce((s,x)=>s+10**(x[1]/10),0));
  return out.map(([name,level])=>[name,10**(level/20)/total]);
}
export function renderHit(kit,kind,variant,sr){
  const tau=2*Math.PI,low=kind==='wrong',big=kind==='double'||kind==='twinStar';
  const a=new Float32Array(Math.round(sr*({tamb:.13,shimmer:.17,clap:.1,thump:.1}[kind]||(big?.085:.065))));
  let seed=90173+7919*variant+(kit==='wood'?0:523);
  const noise=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2147483648-1;};
  function dust(at,amp,decay,lo,hi){
    const l=1-Math.exp(-tau*lo/sr),h=1-Math.exp(-tau*Math.min(hi,sr*.45)/sr),r=Math.exp(-1000/(sr*decay));
    let x=0,y=0,x2=0,y2=0;
    for(let i=Math.round(at*sr/1000),n=0;i<a.length;i++,n++){
      // Two passes make the edges steep enough to stay clear of the vocal range.
      x+=h*(noise()-x);y+=l*(x-y);const band=x-y;
      x2+=h*(band-x2);y2+=l*(x2-y2);
      a[i]+=amp*(x2-y2)*Math.min(1,n/(sr*.0004));amp*=r;
    }
  }
  function knock(at,hz,decay,amp,drop=0){
    let phase=0;
    for(let i=Math.round(at*sr/1000),n=0;i<a.length;i++,n++){
      const t=n/sr;phase+=tau*hz*(1+drop*Math.exp(-t*160))/sr;
      a[i]+=amp*Math.sin(phase)*Math.exp(-t*1000/decay)*Math.min(1,n/(sr*.0007));
    }
  }
  const j=1+[0,.031,-.027,.014][variant];
  if(kit==='part'){
    if(kind==='shake'){dust(0,1.5,3.1,3900,11500);dust(2.6,.72,15,5200,13000);}
    else if(kind==='back'){dust(0,1.1,2.2,6200,14000);dust(9,.6,8,6800,14500);}
    else if(kind==='tamb'||kind==='shimmer'){
      const long=kind==='shimmer';
      dust(0,1.3,2.6,5000,13500);dust(1,.42,long?44:24,6500,14500);
      for(const [hz,d,g] of [[5230,17,.13],[6870,22,.12],[8340,15,.1],[9710,19,.07]])knock(.5,hz*j,d*(long?1.7:1),g);
      if(long)for(const at of [24,47,71])dust(at,.5-at*.004,5,5600,13500);
    }else if(kind==='clap'){for(const at of [0,5.5,11])dust(at,1.15,2.5,850,4300);dust(13,.75,14,1000,5200);}
    else if(kind==='rim'){knock(0,1710*j,2.7,.5,.25);knock(0,2690*j,2,.32);dust(0,.6,1.6,2400,8200);}
    else{knock(0,150,17,.55,1.2);knock(0,415*j,6,.34,.6);dust(0,.9,2.4,1500,5200);}
  }else if(low){dust(0,.8,9,140,900);knock(0,132,16,.55,.35);}
  else if(kit==='wood'){
    // Decays of a few milliseconds and unrelated partials leave no clear note.
    knock(0,610*j,5.2,.62,.55);knock(0,1437*j,3.4,.38,.2);knock(0,2890*j,1.9,.2);
    dust(0,.95,2.4,1700,6800);
    if(big){knock(7,540*j,6.5,.42,.5);dust(7,.6,3,1500,6200);knock(0,196,14,.34,.5);}
  }else{
    dust(0,1.5,3.1,3900,11500);dust(2.6,.72,13,5200,13000);knock(0,870*j,2.6,.2,.6);
    if(big){dust(9,1.05,3.6,3600,10500);dust(11,.5,17,5200,13000);knock(0,214,13,.3,.5);}
  }
  const tail=Math.round(sr*.006);
  let sum=0;const span=Math.round(sr*.02);
  for(let i=0;i<a.length;i++){a[i]*=Math.min(1,(a.length-1-i)/tail);if(i<span)sum+=a[i]*a[i];}
  // Equal energy over the first 20 ms, so switching kits does not change balance.
  const gain=.082/Math.sqrt(sum/span||1);let peak=0;
  for(let i=0;i<a.length;i++){a[i]*=gain;peak=Math.max(peak,Math.abs(a[i]));}
  if(peak>.34)for(let i=0;i<a.length;i++)a[i]=.34*Math.tanh(a[i]/.34);
  return a;
}
// One soft mallet at C6. Playback rate moves it by at most half an octave.
const MALLET_PEAK=.085;
export function renderMallet(sr){
  const a=new Float32Array(Math.round(sr*.21)),w=2*Math.PI*1046.502/sr;
  for(let i=0;i<a.length;i++){
    const t=i/sr;
    a[i]=MALLET_PEAK*Math.min(1,t/.0025)*Math.min(1,(a.length-1-i)/(sr*.03))*
      (Math.sin(w*i)*Math.exp(-t/.052)+.22*Math.sin(2*w*i)*Math.exp(-t/.022)+.07*Math.sin(4*w*i)*Math.exp(-t/.008));
  }
  return a;
}
// Key and tuning come from the pitches already found for the chart.
export function songScale(notes){
  const weight=new Float64Array(12),cents=[];
  for(const n of notes)if(n.pitch){
    const p=Math.round(n.pitch);cents.push(n.pitch-p);
    weight[(p%12+12)%12]+=.25+Math.min(1,n.end-n.t);
  }
  const major=[6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88];
  const minor=[6.33,2.68,3.52,5.38,2.60,3.53,2.54,4.75,3.98,2.69,3.34,3.17];
  let best=-Infinity,tonic=0,mode='major';
  for(const [name,profile] of [['major',major],['minor',minor]]){
    const mean=profile.reduce((x,y)=>x+y)/12,size=Math.sqrt(profile.reduce((x,y)=>x+(y-mean)**2,0));
    for(let k=0;k<12;k++){
      let v=0;for(let i=0;i<12;i++)v+=weight[(k+i)%12]*(profile[i]-mean)/size;
      if(v>best){best=v;tonic=k;mode=name;}
    }
  }
  const steps=mode==='major'?[0,2,4,5,7,9,11]:[0,2,3,5,7,8,10];
  cents.sort((x,y)=>x-y);
  return {tonic,mode,tune:cents[cents.length>>1]||0,set:new Set(steps.map(s=>(s+tonic)%12))};
}
export function noteTone(notes,i,scale){
  let pitch=null;
  for(let j=i;j>=0&&notes[i].t-notes[j].t<2;j--)if(notes[j].pitch){pitch=Math.round(notes[j].pitch);break;}
  if(pitch===null)return scale.tonic;
  for(const d of [0,-1,1,-2,2])if(scale.set.has(((pitch+d)%12+12)%12))return ((pitch+d)%12+12)%12;
  return scale.tonic;
}
// Loudness (RMS) and peak of the song every quarter second, smoothed over a phrase.
export function loudnessCurve(buffer){
  const step=.25,size=Math.round(buffer.sampleRate*step),power=[],peak=[];
  const channels=Math.min(2,buffer.numberOfChannels||1);
  for(let c=0;c<channels;c++){
    const v=buffer.getChannelData(c);
    for(let from=0,j=0;from<v.length;from+=size,j++){
      let top=0,sum=0,n=0;const end=Math.min(v.length,from+size);
      for(let i=from;i<end;i+=2){const a=Math.abs(v[i]);if(a>top)top=a;sum+=a*a;n++;}
      power[j]=(power[j]||0)+sum/n/channels;peak[j]=Math.max(peak[j]||0,top);
    }
  }
  const smooth=raw=>raw.map((_,i)=>{let s=0,w=0;for(let j=-5;j<=5;j++){const x=raw[i+j];if(x!=null){const g=6-Math.abs(j);s+=g*x;w+=g;}}return Math.sqrt(s/w);});
  return {step,rms:smooth(power),peak:smooth(peak.map(x=>x*x))};
}
// The floor keeps a hit audible over a silent introduction.
export function hitLevel(curve,t){
  if(!curve)return {rms:.18,peak:.7};
  const i=Math.max(0,Math.min(curve.rms.length-1,Math.floor(t/curve.step)));
  return {rms:Math.max(.035,curve.rms[i]||0),peak:Math.max(.14,curve.peak[i]||0)};
}
// Straight up to 0.85, then rounded off, for a hit landing on a full-scale song peak.
export function safeOutput(ac){
  const input=ac.createGain(),shape=ac.createWaveShaper(),n=4097,curve=new Float32Array(n);
  for(let i=0;i<n;i++){const x=(i/(n-1)*2-1)*2,a=Math.abs(x);curve[i]=Math.sign(x)*(a<=.85?a:.85+.14*Math.tanh((a-.85)/.14));}
  input.gain.value=.5;shape.curve=curve;input.connect(shape);shape.connect(ac.destination);
  return input;
}
// Waveforms are made while the page is idle. The first press only wraps them.
const KIT_RATE=44100,kitWaves=new Map();
function kitWave(kit,kind='',v=0){
  const id=kit+kind+v;
  if(!kitWaves.has(id))kitWaves.set(id,kit==='mallet'?renderMallet(KIT_RATE):renderHit(kit,kind,v,KIT_RATE));
  return kitWaves.get(id);
}
export function prepareKit(kit){
  if(kit==='classic')return;
  kitWave('mallet');
  for(const [group,kind,v] of kitParts(kit))kitWave(group,kind,v);
}
function kitParts(kit){
  const rows=[];
  for(let v=0;v<4;v++){
    if(LAYERED.has(kit)){rows.push(['shaker','wrong',v]);for(const name of PARTS)rows.push(['part',name,v]);}
    else for(const kind of ['tap','double','wrong'])rows.push([kit,kind,v]);
  }
  return rows;
}
// Everything a hit needs to know about its place in the song.
export function hitInfo(notes,i,scale,curve,chance,when=0){
  const n=notes[i];
  return {tone:noteTone(notes,i,scale),tune:scale.tune,level:hitLevel(curve,n.t),when,k:n.k,slot:n.slot,
    step:n.star==='link'?n.chainPos:n.step||0,roll:n.roll||0,hot:!!chance&&i>=chance.l&&i<=chance.r};
}
export function hitBank(ac,dest=ac.destination){
  let old=null;const classic=()=>old||(old=feedbackBank(ac));
  const cache=new Map(),voices=new Set(),out=ac.createGain();
  out.connect(dest);
  let kit='groove',volume=.95,enabled=true,last=-1,lastKind='',count=0,mallet=null;
  // The first 20 ms of the summed layers are matched to the song's loudness, so
  // 0.95 means 95%. The peak limit only catches a click over a very dense song.
  const sizes=new Map();
  function sizeOf(rows){
    const id=rows.map(([name,g])=>name+g.toFixed(3)).join();
    if(!sizes.has(id)){
      const waves=rows.map(([name,g])=>[cache.get(name).getChannelData(0),g]);let top=1e-6,sum=1e-12;const span=Math.round(KIT_RATE*.02);
      for(let i=0;i<Math.max(...waves.map(w=>w[0].length));i++){let v=0;for(const [d,g] of waves)v+=g*(d[i]||0);top=Math.max(top,Math.abs(v));if(i<span)sum+=v*v;}
      sizes.set(id,{peak:top,rms:Math.sqrt(sum/span)});
    }
    return sizes.get(id);
  }
  function buffer(data){const b=ac.createBuffer(1,data.length,KIT_RATE);b.getChannelData(0).set(data);return b;}
  function warm(){
    if(kit==='classic'){classic();return;}
    mallet=mallet||buffer(kitWave('mallet'));
    for(const [group,kind,v] of kitParts(kit)){
      const id=group+kind+v;if(!cache.has(id))cache.set(id,buffer(kitWave(group,kind,v)));
    }
  }
  function release(v){
    const now=ac.currentTime;voices.delete(v);
    v.gain.gain.setValueAtTime(v.gain.gain.value,now);v.gain.gain.linearRampToValueAtTime(0,now+.005);
    v.src.stop(now+.006);
  }
  function voice(data,level,when,rate=1,dull=false){
    if(voices.size>=20)release(voices.values().next().value);
    const src=ac.createBufferSource(),gain=ac.createGain(),v={src,gain};let soft=null;
    src.buffer=data;src.playbackRate.value=rate;gain.gain.value=level;
    if(dull){soft=ac.createBiquadFilter();soft.type='lowpass';soft.frequency.value=1500;src.connect(soft);soft.connect(gain);}
    else src.connect(gain);
    gain.connect(out);voices.add(v);
    src.onended=()=>{voices.delete(v);src.disconnect();soft?.disconnect();gain.disconnect();};
    src.start(when);
  }
  function stop(){old?.stop();for(const v of [...voices])release(v);last=-1;lastKind='';}
  // `info` holds the pitch class, tuning and local level of the target.
  function play(kind,k=0,quality=0,info={}){
    if(!enabled||!volume)return;
    if(kit==='classic'||['clear','perfect','fail'].includes(kind)){
      // The closing phrases are written in D. Move them to the key of the song.
      const move=info.key==null?0:(info.key-2+18)%12-6;
      classic().play(kind,k,quality,2**(move/12));return;
    }
    const spec=KIT_LEVELS[kind];if(!spec)return;
    const when=Math.max(ac.currentTime,info.when||0);
    if(Math.abs(when-last)<.013&&(kind===lastKind||kind==='key'||kind==='wrong'))return;
    last=when;lastKind=kind;
    // Off-beat hits lose brightness and level, never their tuning.
    const grade=quality===2?.7:quality===3?.5:1,dull=quality>=2&&quality<4;
    const song=info.level||hitLevel(null),level=volume*MUSIC_GAIN*grade,shape=kind==='wrong'?'wrong':kind==='double'||kind==='twinStar'?'double':'tap';
    const take=count++%4,parts=LAYERED.has(kit)&&hitLayers(kit,kind,{k,...info});
    const swell=info.roll?Math.min(1,.9+.04*(info.step||0)):1;
    const rows=parts?parts.map(([name,g])=>['part'+name+take,g]):[[(LAYERED.has(kit)?'shaker':kit)+shape+take,1]];
    const size=sizeOf(rows),unit=level*swell*spec[0]*Math.min(song.rms/size.rms,2.2*song.peak/size.peak);
    for(const [name,g] of rows)voice(cache.get(name),unit*g,when,1,dull);
    if(!spec[1]||dull)return;
    const pc=info.tone??0,up=kind==='finish'||kind==='linkEnd'?12:0;
    const semis=(pc>6?pc-12:pc)+(info.tune||0)+up;
    voice(mallet,level*spec[1]*Math.min(song.peak,song.rms*3)/MALLET_PEAK,when+(kind==='select'?0:.002),2**(semis/12));
  }
  warm();
  return {play,stop,
    enable(on){enabled=!!on;if(!enabled)stop();},
    setKit(name){stop();kit=KIT_NAMES[name]?name:'groove';warm();},
    setVolume(v){volume=Math.max(0,Math.min(1.5,v));},
    get kit(){return kit;},get scheduled(){return kit!=='classic';}};
}
