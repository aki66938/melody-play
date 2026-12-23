/* Keep the offline benchmark and the browser on the same 44.1 -> 11.025 kHz path. */
export function quarterRate(input) {
  const half=40, weights=[], out=new Float32Array(Math.ceil(input.length/4));
  let total=0;
  for(let j=-half;j<=half;j++){
    const x=j*Math.PI/4;
    const a=(j?Math.sin(x)/x:1)*(.42+.5*Math.cos(j*Math.PI/half)+.08*Math.cos(2*j*Math.PI/half));
    if(Math.abs(a)>1e-9)weights.push([j,a]);
    total+=a;
  }
  for(let i=0;i<out.length;i++){
    let n=0;
    for(let j=0;j<weights.length;j++){
      const pair=weights[j];n+=pair[1]*(input[i*4+pair[0]]||0);
    }
    out[i]=n/total;
  }
  return out;
}
/* Original analysis experiment. Mono PCM, seconds, zero-based keys. */
export function analyze(samples,sr=11025,resolveMeter=null,tempoReader=null) {
  const N=1024,H=Math.round(sr/100), dt=H/sr, dur=samples.length/sr;
  const frames=Math.max(1,Math.ceil(samples.length/H)),bins=N/2;
  const vec=n=>new Float32Array(n), tau=Math.PI*2;
  const re=vec(N),im=vec(N),win=vec(N),cos=vec(N),sin=vec(N),rev=new Uint16Array(N);
  for(let i=0;i<N;i++){
    cos[i]=Math.cos(tau*i/N); sin[i]=-Math.sin(tau*i/N);
    win[i]=.5-.5*cos[i]; rev[i]=(rev[i>>1]>>1)|((i&1)<<9);
  }
  const spectra=[vec(bins),vec(bins),vec(bins)], mag=vec(bins);
  const bass=vec(frames), edge=vec(frames),tone=vec(frames), pitch=vec(frames), clarity=vec(frames);
  for(let f=0;f<frames;f++){
    const off=f*H-N/2;
    for(let i=0;i<N;i++) re[rev[i]]=(samples[off+i]||0)*win[i];
    im.fill(0);
    for(let h=1;h<N;h*=2){
      for(let a=0;a<N;a+=2*h){
        for(let j=a,c=0;j<a+h;j++,c+=N/(2*h)){
          const k=j+h,x=re[k]*cos[c]-im[k]*sin[c],y=re[k]*sin[c]+im[k]*cos[c];
          re[k]=re[j]-x; im[k]=im[j]-y; re[j]+=x; im[j]+=y;
        }
      }
    }
    const now=spectra[f%3],old=spectra[(f+1)%3];
    let energy=0;
    for(let b=3;b<bins;b++){
      const v=mag[b]=Math.sqrt(re[b]*re[b]+im[b]*im[b]);
      now[b]=Math.log1p(2*v);
      const diff=Math.max(0,now[b]-old[b]);
      if(b*sr/N<163) bass[f]+=diff;
      else if(b*sr/N<4200){edge[f]+=diff; energy+=v;}
    }
    // Peaks with persistent harmonics favor tonal entries over broad transients.
    let best=0,pk=0;
    for(let b=Math.ceil(155*N/sr);b<=Math.floor(1100*N/sr);b++){
      if(mag[b]<=mag[b-1]||mag[b]<mag[b+1]||mag[b]<.02) continue;
      const partial=k=>Math.max(mag[k-1],mag[k],mag[k+1]);
      const core=mag[b],h2=partial(b*2),h3=partial(b*3);
      const focus=core/(.1+energy);
      const score=(core+.52*Math.min(core,h2)+.34*Math.min(core,h3))*(1+Math.min(1,focus*10));
      if(score>best){best=score;pk=b;}
      const d=now[b]-Math.max(old[b-1],old[b],old[b+1]);
      tone[f]+=Math.max(0,d)*Math.min(1,focus*21)*Math.sqrt(core);
    }
    if(pk){
      const shift=.5*(mag[pk-1]-mag[pk+1])/(mag[pk-1]-2*mag[pk]+mag[pk+1]);
      pitch[f]=69+12*Math.log2((pk+shift)*sr/N/440);clarity[f]=Math.min(1,best/(energy+.1)*6);
    }
  }
  function norm(v){
    const sorted=v.slice().sort(),ref=sorted[Math.floor(frames*.96)]||sorted[frames-1]||1;
    for(let i=0;i<frames;i++)v[i]=Math.min(2.4,v[i]/ref);
  }
  norm(bass);norm(tone);norm(edge);
  const flux=vec(frames),env=vec(frames);
  for(let i=0;i<frames;i++)flux[i]=.55*edge[i]+.45*bass[i]+.6*tone[i];
  let power=0;
  for(let i=0;i<frames;i++){
    let mean=0;
    for(let k=-16;k<=16;k++)mean+=flux[i+k]||0;
    env[i]=Math.max(0,flux[i]-mean/33);power+=env[i]**2;
  }
  const ac=vec(430);
  for(let lag=10;lag<ac.length;lag++){
    let s=0;
    for(let i=lag;i<frames;i++)s+=env[i]*env[i-lag];
    ac[lag]=s/(power||1);
  }
  const corr=z=>{let a=Math.floor(z),p=z-a;return (ac[a]||0)*(1-p)+(ac[a+1]||0)*p;};
  let top=0,bpm=0;
  for(let i=680;i<=1999;i++){
    const v=i/10,d=60/v/dt;
    const strength=(corr(d)+.73*corr(2*d)+.34*corr(3*d)+.41*corr(4*d)+.12*corr(d/2))
      * Math.exp(-.26*Math.log(v/123)**2);
    if(strength>top){bpm=v;top=strength;}
  }
  const peaks=[];
  for(let i=1;i<frames-2;i++){
    if(env[i]<.086||env[i]<=env[i-1]||env[i]<env[i+1])continue;
    // The rising edge of the centered Hann window sees an attack before its
    // actual onset. Move the flux peak forward by a fraction of the window.
    const t=i*dt+N/(8*sr);
    let vowel=0,conf=0,weight=0;
    const tones=[];
    for(let j=i+2;j<=Math.min(frames-1,i+8);j++){
      if(!pitch[j])continue;
      tones.push(pitch[j]);conf+=clarity[j];weight++;
    }
    tones.sort((a,b)=>a-b);
    vowel=tones[Math.floor(tones.length/2)]||0;
    const stable=weight?tones.filter(n=>Math.abs(n-vowel)<.85).length/weight:0;
    const tonal=stable*conf/7;
    const score=.27*edge[i]+.13*bass[i]+.72*tone[i]+.33*tonal+.18*env[i];
    peaks.push({t,pitch:vowel,score,tonal,accent:env[i]});
  }
  // Refine the autocorrelation peak with coherent phase across the entire track.
  let maximum=0,phase=0,lock=0;
  if(bpm&&peaks.length>3){
    const base=bpm,step=dur>60?.01:.05;
    for(let test=base-2;test<=base+2;test+=step){
      let x=0,y=0,total=0,xx=0,yy=0;
      for(const p of peaks){
        const theta=tau*p.t*test/60,w=p.accent*p.accent;
        x+=w*Math.cos(theta);y+=w*Math.sin(theta);total+=w;
        xx+=w*Math.cos(2*theta);yy+=w*Math.sin(2*theta);
      }
      const a=Math.hypot(x,y)/total,b=Math.hypot(xx,yy)/total;
      if(a+.68*b>maximum){
        maximum=a+.68*b;bpm=Math.round(test*100)/100;lock=Math.max(a,b);
        const period=60/bpm;
        phase=Math.atan2(y,x)/tau*period;
        if(b>a){
          let v=Math.atan2(yy,xx)/tau*period*.5;
          phase=v+Math.round((phase-v)/(period*.5))*period*.5;
        }
        phase=(phase+period)%period;
      }
    }
  }
  // Alternating accents can make autocorrelation prefer pairs of beats.
  // Promote the subdivision only if low-frequency attacks agree on it and
  // contain little energy at the original tempo (offbeat hats stay weak).
  if(bpm>0 && bpm*2<=200 && peaks.length>3){
    let x=0,y=0,u=0,v=0,sum=0;
    for(let i=0;i<frames;i++){
      const w=bass[i]**2,theta=tau*(i*dt+N/(8*sr))*bpm/60;
      sum+=w;
      x+=w*Math.cos(theta);y+=w*Math.sin(theta);
      u+=w*Math.cos(2*theta);v+=w*Math.sin(2*theta);
    }
    const first=Math.hypot(x,y),second=Math.hypot(u,v);
    if(second>.6*sum && second>1.8*first){
      bpm*=2;
      const period=60/bpm;
      phase=(Math.atan2(v,u)/tau+1)%1*period;
      lock=second/sum;
    }
  }
  if(resolveMeter&&peaks.length>3){
    ({bpm,phase,lock}=resolveMeter(bpm,phase,lock,env,bass,dt,N/(8*sr),tone,edge));
  }
  const tempoMap=tempoReader&&bpm&&peaks.length>3
    ?tempoReader(env,bass,dt,N/(8*sr),bpm,phase,lock):[];
  if(tempoMap.length){
    // The displayed main tempo is the time-weighted median of local clocks.
    const weighted=tempoMap.map((p,i)=>({...p,span:(tempoMap[i+1]?.t??dur)-p.t})).sort((a,b)=>a.bpm-b.bpm);
    let remain=dur/2;
    for(const part of weighted){
      remain-=part.span;
      if(remain<=0){bpm=part.bpm;break;}
    }
  }
  const events=[];
  for(const p of peaks){
    if(p.t>dur-.05) continue;
    const prev=events[events.length-1];
    if(prev&&p.t-prev.t<.078){if(prev.score<p.score)events[events.length-1]=p;}
    else events.push(p);
  }
  return {bpm:events.length>3?bpm:0,phase,events,dur,lock,...(tempoMap.length?{tempoMap}:{})};
}
