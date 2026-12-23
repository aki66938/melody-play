// Local beat clocks, in seconds relative to the input waveform. A single
// global clock remains authoritative unless two sustained local rates agree
// with the attacks and a single rate cannot explain both sections.
export function detectTempoMap(env,bass,dt,bias,bpm,phase,lock){
  const dur=env.length*dt;
  if(!bpm||dur<11)return [];
  const {abs,cos,sin,round,max,min,sqrt,log}=Math,tau=2*Math.PI;
  const peaks=[];
  for(let i=1;i<env.length-1;i++){
    const amp=env[i];
    if(amp<.08||amp<=env[i-1]||amp<env[i+1])continue;
    const delta=.5*(env[i-1]-env[i+1])/(env[i-1]+env[i+1]-2*amp);
    peaks.push({t:(i+delta)*dt+bias,w:amp**1.4*(.8+.2*bass[i]),bass:bass[i]**1.5});
  }
  if(peaks.length<16)return [];
  // A compact taper keeps a sudden tempo jump from dominating both sides
  // of a window. Evaluate harmonics by repeated complex squaring.
  const radius=2.8;
  function slice(center,a,b,taper=false){
    const pts=[];
    let lo=0,hi=peaks.length;
    while(lo<hi){
      const m=(lo+hi)>>1;
      if(peaks[m].t<a)lo=m+1;else hi=m;
    }
    let sw=0,sb=0,ww=0;
    for(let j=lo;j<peaks.length&&peaks[j].t<b;j++){
      const p=peaks[j],t=p.t-center;
      const f=taper?max(0,1-(t/radius)**2):1;
      const w=p.w*f,r=p.bass*f;
      pts.push({t,w,r});sw+=w;sb+=r;ww+=w*w;
    }
    const scale=1/(sw||1),bs=1/(sb||1);
    for(const p of pts){p.w*=scale;p.r*=bs;}
    return {pts,center,effective:sw*sw/(ww||1)};
  }
  function spectral(s,v){
    let ax=0,ay=0,bx=0,by=0,cx=0,cy=0,hx=0,hy=0,lx=0,ly=0;
    const d=tau*v/240;
    for(const p of s.pts){
      let x=cos(d*p.t),y=sin(d*p.t);
      lx+=x*p.r;ly+=y*p.r;
      y=2*x*y;x=2*x*x-1;
      hx+=x*p.r;hy+=y*p.r;
      y=2*x*y;x=2*x*x-1;
      ax+=x*p.w;ay+=y*p.w;
      y=2*x*y;x=2*x*x-1;
      bx+=x*p.w;by+=y*p.w;
      y=2*x*y;x=2*x*x-1;
      cx+=x*p.w;cy+=y*p.w;
    }
    const a=sqrt(ax*ax+ay*ay),b=sqrt(bx*bx+by*by),c=sqrt(cx*cx+cy*cy);
    const half=sqrt(hx*hx+hy*hy),bar=sqrt(lx*lx+ly*ly);
    const score=.82*a+b+.84*c+.18*min(half,.28)-1.5*max(0,half-.28)-.72*max(0,bar-.23)-2.6*max(0,bar-max(.15,half*1.2));
    return {v,score,a,b,c,ax,ay,bx,by,cx,cy};
  }
  function refine(s,p,width){
    const step=width/8,center=p.v;
    for(let k=-8;k<=8;k++){
      const r=spectral(s,center+k*step);
      if(r.score>p.score)p=r;
    }
    return p;
  }
  // Compare adjacent windows together. A tempo jump costs more than a
  // smooth drift. Only a persistent pulse can justify an abrupt change.
  const rows=[];
  const stride=.8,first=2.0,n=round((dur-2*first)/stride)+1;
  for(let k=0;k<n;k++){
    const t=first+k*(dur-2*first)/(n-1);
    const s=slice(t,t-radius,t+radius,true),list=[];
    if(s.effective>4){
      let prior=null,best=null;
      for(let v=44;v<=252;v+=2){
        const m=spectral(s,v);
        if(best&&(!prior||best.score>=prior.score)&&best.score>m.score)list.push(best);
        prior=best;best=m;
      }
      list.sort((a,b)=>b.score-a.score);
      list.length=min(list.length,5);
    }
    const global=spectral(s,bpm);
    list.push(global);
    const reliable=s.effective>4;
    for(let j=0;j<list.length;j++){
      const m=list[j]=refine(s,list[j],1.25);
      m.t=t;
      m.quality=reliable ? .82*m.a+m.b+.84*m.c : 0;
      // A stationary recording can also show strong triplet or octave peaks.
      // Demand independent evidence that the global pulse has weakened.
      m.independent=m.a+m.b+m.c>global.a+global.b+global.c+.36&&
        max(global.a,global.b,global.c)<max(.82,max(m.a,m.b,m.c)+.035);
      let value=0,from=null;
      if(k){
        value=-Infinity;
        for(const x of rows[k-1]){
          const diff=abs(log(x.v/m.v));
          const cost=min(1.4,5.6*diff+max(0,diff-.035)*10);
          if(x.value-cost>value){value=x.value-cost;from=x;}
        }
      }
      m.value=value+(reliable?m.score:0)+(abs(m.v/bpm-1)<.025 ? .14 : 0);
      m.from=from;
    }
    rows.push(list);
  }
  const path=[];
  let x=rows.at(-1).reduce((a,b)=>a.value>b.value?a:b);
  while(x){path.push(x);x=x.from;}
  path.reverse();
  const strong=p=>p.quality>=1.10&&max(p.a,p.b,p.c)>.60;
  const active=path.filter((p,i)=>strong(p)&&path.slice(max(0,i-3),i+4).filter(q=>abs(q.v/p.v-1)<.045).length>=3);
  if(active.length<8)return [];
  const ordered=active.map(p=>p.v).sort((a,b)=>a-b);
  // A song may keep the same underlying rate on either side of a brief
  // pause. In this case use the measured phase on each side, with a weak
  // clock in the gap. Do not infer a new tempo from triplets alone.
  function restarts(){
    const centre=ordered[ordered.length>>1];
    const good=active.filter(p=>abs(p.v/centre-1)<.018);
    if(good.length<.68*path.length||dur<22)return null;
    const rate=round(centre*2)/2,period=60/rate;
    const spans=[],breaks=[];
    const err=(t,u,d)=>abs((t-u)-round((t-u)/d)*d);
    const measured=(a,b)=>{
      const s=slice(0,a,b),m=spectral(s,rate);
      const q=Math.atan2(m.cy,m.cx)/tau*period/4;
      return {...m,q};
    };
    const beginning=peaks.filter(p=>p.t<7&&p.w>.22);
    let lead=null;
    if(beginning.length>=6&&beginning[0].t<.15){
      // A metronome count-in has a repeated transient shape with no
      // competing subdivisions. Estimate it without assuming a beat count.
      let k=2;
      const step=beginning[2].t-beginning[1].t;
      while(k+1<beginning.length&&abs(beginning[k+1].t-beginning[k].t-step)<.018)k++;
      if(k>=5&&step>.24&&step<.8&&abs(step/period-1)>.07&&
         abs(beginning[0].t+step-beginning[1].t)<.024&&
         (!beginning[k+1]||beginning[k+1].t-beginning[k].t>step*1.45)){
        const d=(beginning[k].t-beginning[1].t)/(k-1);
        const phase=beginning[1].t-d;
        lead={t:0,bpm:60/d,phase,lock:.85,end:beginning[k].t+d};
      }
    }
    if(!lead&&good[0].t>14&&good[0].t<dur*.4){
      // A quiet intro can have a fine repeating pulse buried under speech.
      // Only promote a subdivision if it remains coherent over many bars
      // and is followed by a pronounced increase in attack strength.
      const t=good[0].t,s=slice(0,0,t-1);
      let best=0,sub=null;
      for(let v=65;v<=140;v+=.1){
        const m=spectral(s,v*2);
        if(m.b+m.c>best){sub=m;best=m.b+m.c;}
      }
      if(best>.60&&sub.b>.24&&sub.c>.30&&sub.a<.20&&abs(sub.v/rate-1)>.08){
        const d=120/sub.v;
        const phase=Math.atan2(sub.by,sub.bx)/tau*d/4;
        const soft=peaks.filter(p=>p.t<t-2).map(p=>p.w).sort((a,b)=>a-b);
        const trend=soft[Math.floor(soft.length*.95)]||1;
        const louder=peaks.find(p=>p.t>t-2&&p.t<t+4&&p.w>trend*5);
        if(louder&&abs(phase)<.032){
          const end=phase+round((louder.t-phase)/(4*d))*4*d;
          if(abs(louder.t-end)<d)lead={t:0,bpm:60/d,phase,lock:min(.54,best*.6),end};
        }
      }
    }
    for(const p of path){
      const t=p.t;
      if(t<11||t>dur-11||p.c>.76&&abs(p.v/rate-1)<.02)continue;
      const mid=measured(t-2.2,t+2.2);
      if(mid.c>.46)continue;
      const a=measured(t-11,t-3),b=measured(t+3,t+11);
      if(min(a.c,b.c)<.72||err(a.q,b.q,period/4)<max(.016,.052*period))continue;
      const prev=breaks.at(-1);
      if(prev&&t-prev.t<9){
        if(prev.cost<mid.c)continue;
        breaks.pop();
      }
      breaks.push({t,cost:mid.c});
    }
    if(!lead&&!breaks.length)return null;
    const edges=[lead?.end||0,...breaks.map(p=>p.t),dur];
    for(let i=1;i<edges.length;i++){
      const a=edges[i-1],b=edges[i];
      const s=slice(0,a+(i===1?0:3.1),b-(i===edges.length-1?0:3.1));
      let p=spectral(s,rate);
      p=refine(s,p,.4);
      p=refine(s,p,.055);
      if(p.c<.65)return null;
      const m=clock(p,0,i===1&&lead?lead.end:null);
      const per=60/m.bpm;
      spans.push({...m,t:a,phase:m.phase+round((a-m.phase)/per)*per});
    }
    // Search for a short ritardando only at an independently established
    // phase break. Candidate beats are actual attacks, not interpolations.
    // A half-beat inside a long interval confirms the local subdivision.
    function bridge(prev,next){
      const zone=next.t;
      const events=peaks.filter(p=>abs(p.t-zone)<4.9&&p.w>.18);
      if(events.length>68)return null;
      let best=null;
      function walk(i,d,parts,gain){
        if(parts.length>=5)return;
        const u=events[i].t;
        // A path must stay on an increasingly slow pulse. Longer intervals
        // permit a missing subdivision but never several invented beats.
        for(let j=i+1;j<min(i+11,events.length);j++){
          const v=events[j].t,len=v-u;
          if(len>2.6)break;
          for(let count=1;count<=5;count++){
            const step=len/count;
            if(step<d*1.075||step>d*2.16||step>1.9||j-i>2*count)continue;
            const final=count===1&&step>period*2.3&&parts.length>=2&&
              v>zone&&err(v,next.phase,60/next.bpm)<.026;
            if(!final&&(j-i<2||j-i<count||v>zone+2.4))continue;
            let loss=0,last=0;
            for(let k=i+1;k<=j;k++){
              const r=(events[k].t-u)*2/step,q=round(r);
              if(q<=last||q-last>3){loss=Infinity;break;}
              loss+=((r-q)*step/.052)**2;last=q;
            }
            if(loss>1.25*(j-i-1))continue;
            const weight=gain+(j-i)-.92-loss;
            const part={t:u,phase:u,bpm:60/step,lock:final?.31:.55};
            if(final){
              const score=weight+.25*min(2,events[j].w)-.12*abs(v-zone);
              if(score>1.5&&(!best||score>best.score))best={score,parts:[...parts,part],end:v};
            }else walk(j,step,[...parts,part],weight);
          }
        }
      }
      for(let i=0;i<events.length&&events[i].t<zone;i++){
        const p=events[i],offset=err(p.t,prev.phase,60/prev.bpm);
        if(offset<.025)walk(i,period,[],-offset*35);
      }
      return best;
    }
    const out=lead?[{t:0,bpm:lead.bpm,phase:lead.phase,lock:lead.lock}]:[];
    for(const [i,m] of spans.entries()){
      if(i>0){
        const fill=bridge(spans[i-1],m);
        if(fill){
          out.push(...fill.parts);
          m.phase+=round((fill.end-m.phase)*m.bpm/60)*60/m.bpm;
          m.t=fill.end;
        }
      }
      out.push(m);
    }
    return out.map(({t,bpm,phase,lock})=>({t:+t.toFixed(5),bpm:+bpm.toFixed(4),phase:+phase.toFixed(5),lock:+lock.toFixed(4)}));
  }
  const resets=restarts();
  if(resets)return resets;
  if(ordered.at(-4)/ordered[3]<1.064)return [];
  // Guard against octave switches caused by the start of a hi-hat pattern.
  const incompatible=(v,b)=>{
    let r=max(v/b,b/v);
    return r>1.055&&abs(r/2-1)>.05&&abs(r/3-1)>.05&&abs(r/4-1)>.05;
  };
  let stretch=0,longest=0;
  for(const p of path){
    stretch=strong(p)&&p.independent&&incompatible(p.v,bpm)?stretch+1:0;
    longest=max(stretch,longest);
  }
  // A few syncopated bars near an outro are weak evidence in a long track.
  if(longest<min(9,max(4,Math.ceil(active.length*.06))))return [];
  const mode=ordered[Math.floor(ordered.length/2)];
  if(active.filter(p=>incompatible(p.v,mode)).length<4)return [];
  // Recover a beat phase near the window centre. Subdivision phases can
  // sharpen the attack without moving the pulse by an entire subdivision.
  function clock(p,center,reference=null){
    const period=60/p.v;
    const snap=(u,v,d)=>v+round((u-v)/d)*d;
    let anchor=center+Math.atan2(p.ay,p.ax)/tau*period;
    if(reference!=null&&p.a<.46)anchor=snap(reference,anchor,period/2);
    if(p.b>p.a*.91){
      const h=center+Math.atan2(p.by,p.bx)/tau*period/2;
      anchor=snap(anchor,h,period/2);
    }
    if(p.c>max(p.a,p.b)*.9){
      const q=center+Math.atan2(p.cy,p.cx)/tau*period/4;
      anchor=snap(anchor,q,period/4);
    }
    return {bpm:p.v,phase:snap(center,anchor,period),lock:max(p.a,p.b,p.c)};
  }
  // Collapse plateaux, retaining a chain of short tangents on a ramp.
  const groups=[];
  for(let i=0;i<active.length;){
    let j=i+1,lo=active[i].v,hi=lo;
    while(j<active.length){
      const v=active[j].v;
      if(max(hi,v)/min(lo,v)>1.012)break;
      lo=min(lo,v);hi=max(hi,v);j++;
    }
    if(j-i<4)j=i+1;
    const a=active[i],b=active[j-1],t=(a.t+b.t)/2;
    const from=max(0,a.t-1.45),to=min(dur,b.t+1.45);
    const s=slice(t,from,to);
    let p=a;
    if(i+1<j){
      const middle=active.slice(i,j).map(p=>p.v).sort((x,y)=>x-y);
      p=spectral(s,middle[middle.length>>1]);
      p=refine(s,p,min(1.8,25/(to-from)));
      p=refine(s,p,min(.25,4/(to-from)));
    }
    const prev=groups.at(-1);
    let reference=null;
    if(prev&&abs(prev.bpm/p.v-1)<.1){
      const step=120/(prev.bpm+p.v);
      reference=prev.phase+round((t-prev.phase)/step)*step;
    }
    groups.push({lo:a.t,hi:b.t,...clock(p,t,reference)});
    i=j;
  }
  // Locate a step at the shared attack of two clocks, rather than at an
  // arbitrary hop boundary. Gradual changes use the midpoint of tangents.
  // A single window averaged across a step can sit between two long
  // plateaux. It has no independent support for a third change of tempo.
  for(let i=groups.length-2;i>0;i--){
    const a=groups[i-1],p=groups[i],b=groups[i+1];
    if(p.hi===p.lo&&a.hi>a.lo&&b.hi>b.lo&&abs(a.bpm/b.bpm-1)>.04)groups.splice(i,1);
  }
  const map=[];
  for(let i=0;i<groups.length;i++){
    const m=groups[i],prev=groups[i-1];
    let t=prev?(prev.hi+m.lo)/2:0;
    if(prev&&abs(prev.bpm/m.bpm-1)>.048){
      let best=-Infinity,at=t;
      const s=slice(t,t-1.9,t+1.9);
      for(const p of s.pts){
        const point=t+p.t;
        const error=g=>{
          const n=(point-g.phase)*g.bpm/60;
          return abs(round(n)-n);
        };
        // Several nearby attacks may be shared by clocks in a 3:2 ratio.
        // Prefer the split for which preceding and following attacks
        // agree with their respective clocks.
        let agreement=0;
        for(const q of s.pts){
          const g=q.t<p.t?prev:m;
          const beats=(t+q.t-g.phase)*g.bpm/60;
          agreement+=q.w*(cos(tau*beats)+cos(2*tau*beats)+.5*cos(4*tau*beats));
        }
        const v=agreement-.85*(error(m)+error(prev))-.07*abs(p.t)+.14*p.w;
        if(v>best){best=v;at=point;}
      }
      t=at;
    }
    // An apparent jump to a faster clock can be a slowing eighth-note
    // figure. Resolve the octave from the continuous run of attacks:
    // require a gradual lengthening and a stable tail, not just a ratio.
    if(prev&&m.bpm>prev.bpm*1.12&&m.bpm<prev.bpm*1.7&&m.hi-m.lo>3){
      const target=60/m.bpm,origin=30/prev.bpm;
      const times=peaks.filter(p=>p.w>.11&&p.t>t-2.3&&p.t<t+4).map(p=>p.t);
      let ramp=null;
      for(let j=0;j+7<times.length&&!ramp;j++){
        const start=times[j],step=times[j+1]-start;
        if(abs(step/origin-1)>.07||abs(start-t)>1.5)continue;
        let last=step,rises=0,steady=0;
        for(let k=j+2;k<min(times.length,j+17);k++){
          const span=times[k]-times[k-1];
          if(span<last*.94||span>last*1.25||span>target*1.07)break;
          if(span>last*1.035)rises++;
          steady=abs(span/target-1)<.04?steady+1:0;
          if(steady>=3&&rises>=3&&k-j>=7){
            ramp=times.slice(j,k-2);
            if(ramp.length%2===0)ramp.push(times[k-2]);
            break;
          }
          last=span;
        }
      }
      if(ramp&&ramp[0]>(map.at(-1)?.t||0)+.15){
        for(let j=0;j+2<ramp.length;j+=2){
          const point=+ramp[j].toFixed(5);
          map.push({t:point,phase:point,bpm:+(60/(ramp[j+2]-ramp[j])).toFixed(4),lock:.52});
        }
        t=ramp.at(-1);
        m.bpm/=2;
        // Re-anchor parity to the previous eighth-note pair.
        m.phase+=round((t-m.phase)/target)*target;
      }
    }
    if(map.length&&t<=map.at(-1).t+.1)continue;
    const per=60/m.bpm;
    const phase=m.phase+round((t-m.phase)/per)*per;
    map.push({t:+t.toFixed(5),bpm:+m.bpm.toFixed(4),phase:+phase.toFixed(5),lock:+m.lock.toFixed(4)});
  }
  return map.length>=2?map:[];
}
