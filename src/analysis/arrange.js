import {normalizeMix} from './audio-clean.js';
import {resolvePulse} from './pulse.js';
import {detectTempoMap} from './tempo-map.js';
import {analyze,quarterRate} from './engine.js';
import {traceMelody} from './pitch.js';
import {hearAttacks} from './attacks.js';

/* Curve / melodic events -> four logical targets. Times are seconds. */
export function extractMix(pcm,sr=11025,attacks=null){
  const total=pcm.length/sr;
  const {samples,offset,rejected}=normalizeMix(pcm,sr);
  if(rejected)return {beat:{bpm:0,dur:total,phase:0,lock:0,events:[]},pitched:[],rejected:true};
  const meter=resolvePulse;
  const tempoReader=detectTempoMap;
  const beat=analyze(samples,sr,meter,tempoReader);
  const melody=traceMelody(samples,sr,beat);
  const f=melody.frames;
  const heard=attacks?.length?voiced(attacks.map(a=>({...a,t:a.t-offset})).filter(a=>a.t>=0),melody):melody.events;
  // Retain musical features instead of the audio or a separate vocal track.
  const pitched=heard.map(e=>{
    let start=Math.floor(e.t/melody.dt),stop=Math.min(f.length,Math.round(e.end/melody.dt)),stable=0,sum=0;
    for(let i=start;i<stop;i++){const m=f[i];if(!m)continue;
      if(Math.abs(m.pitch-e.pitch)<1.2&&m.conf>.32)stable++;
      sum+=m.energy;
    }
    let n=Math.max(1,stop-start);
    return {...e,stable:stable/n,energy:sum/n};
  });
  // Convert analysis-frame positions to the original audio clock exactly once.
  beat.dur=total;
  if(offset){
    beat.phase+=offset;
    for(const [i,segment] of (beat.tempoMap||[]).entries()){
      if(i)segment.t+=offset;
      segment.phase+=offset;
    }
    for(const e of beat.events)e.t+=offset;
    for(const e of pitched){e.t+=offset;e.end+=offset;}
  }
  return {beat,pitched};
}
// Notes start where an attack was heard. The pitch trace only says how high the
// note is and how long it lasts; its own guesses count when nothing else is near.
function voiced(attacks,{frames:f,events,dt}){
  const out=[];let m=0;
  for(let i=0;i<attacks.length;i++){
    const a=attacks[i],next=attacks.slice(i+1).find(b=>b.force>=.45)?.t??Infinity;
    if(a.force<.3)continue;
    const from=Math.round(a.t/dt)+2,stop=Math.min(f.length,Math.round(Math.min(next,a.t+2.5)/dt));
    const seen=[];
    for(let k=from;k<Math.min(stop,from+16);k++)if(f[k]?.pitch&&f[k].conf>.2)seen.push(f[k]);
    if(seen.length<4)continue;
    const pitch=seen.map(x=>x.pitch).sort((x,y)=>x-y)[seen.length>>1],conf=seen.reduce((v,x)=>v+x.conf,0)/seen.length;
    let end=from,off=0;
    for(let k=from;k<stop&&off<6;k++){if(f[k]?.pitch&&Math.abs(f[k].pitch-pitch)<1.7){off=0;end=k;}else off++;}
    const e=Math.max(a.t+.06,end*dt);
    // A melody change at the same moment sets a sung or played note apart from a drum.
    while(m<events.length&&events[m].t<a.t-.07)m++;
    let sung=0;for(let k=m;k<events.length&&events[k].t<a.t+.09;k++)sung=Math.max(sung,events[k].score);
    out.push({t:a.t,pitch,conf,end:e,score:Math.min(1,.05+.35*Math.min(1,a.force)+.15*conf+.6*sung)});
  }
  let j=0;
  for(const e of events){
    while(j<attacks.length&&attacks[j].t<e.t-.09)j++;
    if(e.score>.8&&!(j<attacks.length&&attacks[j].t<e.t+.09))out.push({...e,score:e.score*.8});
  }
  return out.sort((x,y)=>x.t-y.t);
}
export function arrange(data,level='normal'){
  const easy=level==='easy',hard=level==='hard';
  const {beat, pitched}=data,{bpm,dur,tempoMap}=beat;
  const dt=bpm?60/bpm:.5,clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
  const hits=beat.events;
  if(!dur||(!hits.length&&!pitched.length))return [];
  // Per-section beat anchors prevent cumulative drift during a tempo ramp.
  function clock(t){
    if(!tempoMap?.length)return beat;
    let lo=0,hi=tempoMap.length;
    while(lo+1<hi){
      const mid=(lo+hi)>>1;
      if(tempoMap[mid].t<=t)lo=mid;else hi=mid;
    }
    return tempoMap[lo];
  }
  const period=t=>tempoMap?.length?60/clock(t).bpm:dt;
  const grid=(t,frac=4)=>{
    const {phase}=clock(t),step=period(t);
    const point=phase+Math.round((t-phase)*frac/step)*step/frac;
    return clock(point)===clock(t)?point:t;
  };
  const snap=t=>clock(t).lock>.24&&Math.abs(t-grid(t))<.03?grid(t)*.72+t*.28:t;
  const accents=hits.map(h=>h.accent).sort((a,b)=>a-b);
  const ref=accents[Math.floor(accents.length*.8)]||1;
  const scores=pitched.map(m=>m.score).sort((a,b)=>a-b);
  const powers=pitched.map(m=>m.energy).sort((a,b)=>a-b);
  const front=powers[Math.floor(powers.length*.68)]||.5;
  const threshold=clamp((scores[Math.floor(scores.length*.78)]||.9)*.625,.48,.59);
  let candidates=[],j=0;
  const importance=p=>(p.score+.09*p.stable+.06*p.energy+.035*p.force);
  for(const p of pitched){
    if(p.t>=dur-.045||!p.pitch)continue;
    while(j+1<hits.length&&hits[j+1].t<=p.t)j++;
    const h=[hits[j],hits[j+1]].filter(Boolean).sort((u,v)=>Math.abs(u.t-p.t)-Math.abs(v.t-p.t))[0];
    const force=h&&Math.abs(h.t-p.t)<.064?clamp(h.accent/ref,0,1.55):0;
    // The attack can precede the stable pitch of a sung note. Let a nearby
    // measured onset pull it forward, but never across a different syllable.
    const onset=p.end-p.t<.20&&force>.12&&h.t<p.t?p.t+.6*(h.t-p.t):Infinity;
    const t=clamp(Math.min(snap(p.t),onset),0,dur-.045);
    const confidence=p.score+.075*(p.stable-.8)+.055*(p.conf-.7);
    // A brief pickup can be weak in the average yet have a distinct transient.
    const articulated=force>.35&&p.stable>.74&&p.conf>.53&&p.end-p.t>=.065;
    if(confidence<threshold-(articulated?.055:0))continue;
    candidates.push({...p,force,t,source:'melody'});
  }
  // In quieter passages use a two-sided envelope to lower the foreground
  // reference. Time differences keep the result independent of leading silence.
  let ahead=0,behind=0;
  for(let i=0;i<candidates.length;i++){
    const j=candidates.length-1-i,a=candidates[i],b=candidates[j];
    ahead=Math.max(a.energy,i?ahead-front*.15*(a.t-candidates[i-1].t):0);
    behind=Math.max(b.energy,i?behind-front*.15*(candidates[j+1].t-b.t):0);
    a.local=Math.max(a.local||0,ahead);
    b.local=Math.max(b.local||0,behind);
  }
  // Sparse instrumental breaks and rhythm-only tracks retain a playable pulse.
  // Do not fill the space under a sustained note with percussion. For a
  // fast vocal mix give rhythm-only answers twice the space between accents.
  let n=0,last=-5;
  const extra=[];
  for(const h of hits){
    const dt=period(h.t),pulse=candidates.length&&dt*.85<.35?2*dt:dt;
    while(n<candidates.length&&candidates[n].t<=h.t)n++;
    const l=candidates[n-1],r=candidates[n];
    if(l&&h.t<Math.max(l.end+.1,l.t+pulse*.92)||r&&r.t-h.t<pulse*.82) continue;
    if(l&&r&&r.t-l.t<2.65*pulse)continue;
    if(h.accent<ref*.68||h.t-last<.85*pulse)continue;
    last=h.t;
    extra.push({t:Math.max(0,snap(h.t)),end:h.t,score:.5,energy:0,stable:0,force:h.accent/ref,pitch:0,source:'rhythm'});
  }
  candidates=candidates.concat(extra).sort((a,b)=>a.t-b.t);
  // Find short repeated subdivisions in the mix before thinning. Every note
  // must come from a measured attack. A metronome alone cannot create a run.
  const runs=[],options=[];
  for(let i=0;i<candidates.length;i++){
    const first=candidates[i],dt=period(first.t),lock=clock(first.t).lock;
    const steps=[dt,dt/2,dt/3,dt/4].filter(v=>v>=.193&&v<=.308);
    if(!first.pitch||first.stable<.52)continue;
    for(const step of steps){
      const seq=[first],slack=Math.min(.039,step*.175);
      let pos=i+1;
      for(let k=1;k<4;k++){
        const target=first.t+k*step;
        while(pos<candidates.length&&candidates[pos].t<target-slack)pos++;
        const p=candidates[pos],last=seq.at(-1);
        if(!p||Math.abs(period(p.t)/dt-1)>.04||p.t>target+slack||!p.pitch||p.stable<.52||
            Math.abs(p.t-last.t-step)>slack||p.t-last.t<.182||p.t-last.t>.312||
            last.end-last.t>step+.072)break;
        seq.push(p);
        if(seq.length<3)continue;
        const score=seq.reduce((v,n)=>v+n.score,0)/seq.length;
        const clear=seq.filter(n=>n.force>.115||n.score>.82).length;
        const deviation=seq.reduce((v,n,j)=>v+Math.abs(n.t-first.t-j*step),0)/seq.length;
        if(score<(lock>.29?.625:.735)||clear<seq.length-1||deviation>.022)continue;
        const repeated=seq.filter(n=>Math.abs(n.pitch-first.pitch)<1.15).length;
        const weight=score+.14*clear+.07*repeated-deviation*5+
          (Math.abs(first.t-grid(first.t,1))<.052?.105:0);
        options.push({a:first.t,b:p.t,seq:seq.slice(),weight});
      }
    }
  }
  // Resolve close attacks together. A steady beat and a clear pitch carry more
  // weight than two fragments of a glide. Keep off-beat singing in place.
  const minGap=t=>clamp(period(t)*.60,.318,.346);
  const strength=p=>{
    const dt=period(p.t),reliable=clock(p.t).lock>.29;
    const delta=Math.abs(p.t-grid(p.t,1)),sub=Math.abs(p.t-grid(p.t,2));
    const beatBonus=reliable?(delta<.052?.18:sub<.045?.10:0):0;
    const quiet=p.pitch?clamp((.86-p.energy/Math.max(1e-6,Math.min(front,p.local)))*1.8,0,1):0;
    return importance(p)+beatBonus+.08*Math.min(1,p.force)+.33*p.energy
      +.12*clamp((p.end-p.t)/dt,0,1)-.51-1.1*quiet;
  };
  // Weighted interval scheduling keeps both sides of a syncopation when
  // their combined evidence outweighs a single stronger middle transient.
  function spaced(src,gap){
    const best=new Float64Array(src.length+1),back=new Int32Array(src.length),out=[];
    let j=0;
    for(let i=0;i<src.length;i++){
      const p=src[i],spacing=typeof gap==='function'?gap(p.t):gap;
      while(j<i&&p.t-src[j].t>=spacing)j++;
      const take=best[j]+strength(p)+(p.stable>.85&&p.score>.72&&p.end-p.t>=.59?.17:0);
      back[i]=take>best[i]?j:-1;
      best[i+1]=Math.max(best[i],take);
    }
    for(let i=src.length-1;i>=0;){
      if(back[i]<0){i--;continue;}
      out.push(src[i]);i=back[i]-1;
    }
    return out.reverse();
  }
  const picked=spaced(candidates,minGap);
  if(picked.length<2)return [];

  // Favour a complete phrase with space on both sides. Preserve other beats.
  const space=.316;
  for(const o of options.sort((x,y)=>y.weight-x.weight||x.a-y.a)){
    const rest=Math.max(1.38,period(o.a)*3.25);
    if(runs.some(r=>o.b+rest>r.a&&o.a<r.b+rest))continue;
    const l=picked.findLast(p=>p.t<o.a),r=picked.find(p=>p.t>o.b);
    if((l&&o.a-l.t<space)||(r&&r.t-o.b<space))continue;
    runs.push(o);
  }
  runs.sort((a,b)=>a.a-b.a);
  for(const o of runs){
    const from=picked.findIndex(p=>p.t>=o.a);
    if(from<0||picked[from].t>o.b)continue;
    let end=from;
    while(end<picked.length&&picked[end].t<=o.b)end++;
    // Ease timing jitter inside the run but preserve its first and last attacks.
    const interval=(o.b-o.a)/(o.seq.length-1);
    const group=o.seq.map((p,j)=>{
      const t=p.t+clamp((o.a+interval*j-p.t)*.72,-.020,.020);
      return {...p,t,burst:true,echo:j>0,reserved:true};
    });
    picked.splice(from,end-from,...group);
  }

  // Keep an articulated pickup or answer even when a half-time estimate
  // puts it off the grid. Use the measured attack and leave space to reset.
  const line=[];let lastBurst=-9,scan=0;
  for(let i=0;i<picked.length;i++){
    const p=picked[i],prev=picked[i-1],next=picked[i+1];
    line.push(p);
    if(p.burst||next?.burst||!next||!p.pitch||!next.pitch||p.t-lastBurst<1.22||
        next.t-p.t<.410||p.end-p.t>.46)continue;
    while(scan<candidates.length&&candidates[scan].t<p.t+.205)scan++;
    let sub=null;
    for(let j=scan;j<candidates.length&&candidates[j].t<=next.t-.205;j++){
      const q=candidates[j],a=q.t-p.t,b=next.t-q.t;
      if(!q.pitch||q.score<.64||q.stable<.65||q.energy<front*.82||
          q.force<.1&&q.score<.77||p.end-q.t>.03)continue;
      if(a<space&&b<space&&Math.abs(a-b)>.052)continue;
      if(a<space&&prev&&p.t-prev.t<.35||b<space&&picked[i+2]&&picked[i+2].t-next.t<.35)continue;
      if(!sub||strength(q)>strength(sub))sub=q;
    }
    if(!sub)continue;
    // No added pickup should put eight standard targets in a two-second window.
    let crowded=false;
    for(let k=0;k<=7;k++){
      const a=k?line.at(-k):sub,b=k===7?sub:picked[i+7-k];
      if(a&&b&&b.t-a.t<2.001){crowded=true;break;}
    }
    if(crowded)continue;
    if(sub.t-p.t<space)line[line.length-1]={...p,burst:true};
    line.push({...sub,burst:true,echo:sub.t-p.t<space});
    if(next.t-sub.t<space)picked[i+1]={...next,burst:true,echo:true};
    lastBurst=sub.t;
  }

  // Sharing a pulse across difficulties makes familiar phrases recognizable.
  // Easy is a subset of normal, challenge fills the spaces around its anchors.
  if(easy){
    // A run can have its most audible accent in the middle. Easy keeps the
    // strongest spaced notes, with no inherited instructions to repeat a key.
    const sparse=spaced(line,t=>clamp(period(t)*.95,.48,.58));
    if(sparse.length>=3)line.splice(0,line.length,...sparse);
    for(const p of line){p.echo=false;p.burst=false;}
  }else if(hard){
    const dense=[];
    let cursor=0;
    for(let i=0;i<=line.length;i++){
      const left=line[i-1],right=line[i];
      const inside=[],step=clamp(period(right?.t??left?.t??0)*.30,.161,.17);
      while(cursor<candidates.length&&(!right||candidates[cursor].t<right.t)){
        const p=candidates[cursor++];
        if(left&&p.t-left.t<(left.reserved?space:step)||right&&right.t-p.t<(right.reserved?space:step))continue;
        inside.push(p);
      }
      dense.push(...spaced(inside,step));
      if(right)dense.push(right);
    }
    // Keep all standard anchors. A dense source must still have a hand
    // reset between groups; remove only extra attacks between those anchors.
    const fixed=new Set(line),bounded=[];
    let chain=0;
    for(let i=0;i<dense.length;i++){
      const p=dense[i];
      const last=bounded.at(-1);
      if(!last||p.t-last.t>=space)chain=0;
      if(!fixed.has(p)){
        // An extra attack can join two short runs. Reserve room for the
        // whole following group before accepting it, never remove its head.
        let j=i+1;
        while(j<dense.length&&fixed.has(dense[j])&&dense[j].t-dense[j-1].t<space)j++;
        if(chain+j-i>5)continue;
      }
      bounded.push(p);chain++;
    }
    line.splice(0,line.length,...bounded);
  }
  // Never split an uninterrupted run between hands, gestures or screen rows.
  // The faster chart can contain additional subdivisions between base notes.
  if(!easy){
    for(let i=0;i<line.length;){
      let j=i+1;
      while(j<line.length&&line[j].t-line[j-1].t<space)j++;
      if(j-i>=2){
        for(let k=i;k<j;k++)line[k]={...line[k],burst:true,echo:k>i,
          roll:j-i>=3?j-i:0,step:k-i};
      }
      i=j;
    }
  }
  const pitches=line.filter(p=>p.pitch>0).map(p=>p.pitch).sort((a,b)=>a-b);
  const low=pitches[Math.floor(pitches.length*.08)]||53,high=Math.max(low+5,pitches[Math.floor(pitches.length*.92)]||74);
  const levels=[2,3,1,0];
  const height=p=>p.pitch?clamp((p.pitch-low)/(high-low),0,1):.5;
  const result=[];let prevPair=-10,prevHold=-10,prevEnd=-3;
  for(let i=0;i<line.length;i++){
    const p=line[i],next=line[i+1],t=+p.t.toFixed(4);
    const dt=period(t),reliable=clock(t).lock>.29;
    const gap=(next?next.t:dur+.4)-t,before=t-prevEnd;
    const releaseSpace=next?.roll?space:Math.max(.235,dt*(hard?.36:.46));
    const span=Math.min(p.end-t,gap-releaseSpace,dur-t-.025);
    const nearRoll=next?.roll||line[i-1]?.roll;
    const relaxed=!hard&&!nearRoll&&t-prevPair>dt*11;
    const pairSpace=hard?.32:relaxed?.365:.395;
    const onBeat=reliable&&Math.abs(t-grid(t,1))<.064;
    let type='tap',end=t;
    // A short pair can end on a held syllable. Longer alternating runs stay intact.
    const pickup=hard&&p.echo&&!p.roll&&p.step===1&&before>=.188;
    if(!easy&&((!p.burst&&!p.echo)||pickup)){
      const long=p.stable>.89&&p.end-t>=.6&&p.score>=.58;
      const limit=long?Math.min(.19,(p.end-t)*.25):.124;
      const rested=t-prevHold>dt*(long?1.1:hard?1.85:2.9);
      if(span>=Math.max(.315,dt*.65)&&p.end-t-span<=limit&&
          (long||p.stable>.68&&p.score>.64)&&(pickup||before>.30)&&rested){
        type='hold';end=+(t+span).toFixed(4);prevHold=end;
      }else if(!pickup&&(!nearRoll||Math.min(before,gap)>=.48)&&p.end-t-span<=.112&&i>=2&&next&&before>=pairSpace&&gap>=pairSpace&&t-prevPair>=dt*(hard?5:7.6)&&t-prevHold>.64
          &&((onBeat&&p.force>.49)||p.force>1.24||(before>dt*1.35&&p.score>.86))){
        type='pair';prevPair=t;
      }
    }
    result.push({t,type,end,pitch:p.pitch?+p.pitch.toFixed(2):null,source:p.source});
    if(tempoMap?.length)result[i].period=dt;
    if(pickup&&type==='hold')result[i].pickup=true;
    if(p.roll)Object.assign(result[i],{roll:p.roll,step:p.step});
    prevEnd=end;
  }

  // Phrase breaks follow rests and four-beat boundaries. Each row has a
  // single reading direction. Pitch chooses a motif rather than every key.
  let start=0,phrase=0,prevKey=-1,run=0;
  while(start<result.length){
    let stop=start+1;
    while(stop<result.length){
      const prev=result[stop-1],cur=result[stop],dt=period(cur.t);
      if(!line[stop].echo&&(cur.roll||prev.roll||stop-start>=5||cur.t-prev.end>dt*1.68||
           (stop-start>=3&&cur.t-result[start].t>=dt*3.65)))break;
      stop++;
    }
    const count=stop-start,dir=phrase%2?-1:1;
    const stride=Math.min(.225,.72/Math.max(1,count-1));
    const melodyHeight=result[start].roll?line.slice(start,stop).map(height).sort((a,b)=>a-b)[Math.floor(count/2)]:null;
    let anchor=-1;
    for(let i=start;i<stop;i++){
      const n=result[i],p=line[i],slot=i-start,dt=period(n.t);
      const u=count===1?.5:slot/(count-1);
      const v=melodyHeight??height(p),dist=i?n.t-result[i-1].t:10;
      let k=p.pitch?levels[Math.round(v*3)]:levels[phrase%4];
      const newMotif=!slot||(hard&&Math.abs(anchor-v)>.22)||n.type==='pair'||dist>dt*1.46||run>=3||
          (run>=2&&Math.abs(anchor-v)>.31);
      if(i&&(p.echo||dist<(hard?.245:.315)||(easy&&(run<2||slot&&dist<1.1)&&run<4)||(!newMotif&&run<4)))k=prevKey;
      if(!p.echo&&dist>=(hard?.245:.315)&&k===prevKey&&(run>=(easy?4:5)||(!slot&&run>=3))){
        const z=levels.indexOf(k);
        k=levels[z===3?2:z===0?1:z+(phrase%2?1:-1)];
      }
      if(k!==prevKey||!slot)anchor=v;
      run=k===prevKey?run+1:1;prevKey=k;
      const x=.5+dir*(slot-(count-1)*.5)*stride;
      const curve=Math.sin(Math.PI*u);
      const y=(dir===1?.285:.715)+dir*((n.roll?.022:.054)*curve-.028)+.046*(.5-v);
      Object.assign(n,{k,x,y,phrase,slot,dir,arc:Math.floor(phrase/2)%3});
    }
    start=stop;phrase++;
  }
  return result;
}
// The usual way in: the whole 44.1 kHz mix.
export function fromWave(pcm,level='normal'){
  return fromMono(quarterRate(pcm),11025,level,hearAttacks(pcm));
}
export function fromMono(samples,sr=11025,level='normal',attacks=null){
  const data=extractMix(samples,sr,attacks);
  const charts={};
  for(const mode of ['easy','normal','hard'])charts[mode]=arrange(data,mode);
  return {bpm:data.beat.bpm,notes:charts[level],charts,...(data.beat.tempoMap?{tempoMap:data.beat.tempoMap}:{})};
}
