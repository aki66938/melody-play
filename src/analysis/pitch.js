// Foreground pitch contour and note boundaries. All state is local for worker use.
import {voiceDetail} from './voice-detail.js';

export function traceMelody(samples, sr = 11025, beat = null) {
  const {min,max,round,floor,abs,exp,sqrt,log2,PI} = Math;
  const H=max(1,round(sr*.01)),dt=H/sr,T=Math.ceil(samples.length/H);
  const N=2**max(7,round(log2(.09*sr))), B=N/2, hz=sr/N, tau=2*PI;
  const vec=n=>new Float32Array(n),clip=x=>max(0,min(1,x));
  if(!T)return {frames:[],dt,events:[]};
  const detail=beat?.bpm ? voiceDetail(sr,N,dt,T) : null;
  const re=vec(N),im=vec(N),win=vec(N),cs=vec(N),sn=vec(N),rev=new Uint32Array(N);
  for(let i=0;i<N;i++){
    cs[i]=Math.cos(tau*i/N);sn[i]=-Math.sin(tau*i/N);
    win[i]=.5-.5*cs[i];rev[i]=(rev[i>>1]>>>1)|((i&1)?B:0);
  }
  const mag=vec(B),mean=vec(B),amp=vec(B),freq=vec(B),rise=vec(B);
  const hist=[vec(B),vec(B),vec(B)],forget=1-exp(-dt/.55);
  // The zeroth state is unvoiced. Retain a small set of distinct peaks per hop.
  const K=8,values=vec(T*K),notes=vec(T*K),flux=vec(T*K),peak=vec(T);
  const weights=[0,1,.84,.7,.56,.48,.4,.35,.31];
  const lo=130/hz,hi=min(1175/hz,B-2);
  for(let f=0;f<T;f++){
    const first=f*H-B,base=f*K;
    for(let i=0;i<N;i++)re[rev[i]]=win[i]*(samples[first+i]||0);
    im.fill(0);
    for(let h=1;h<N;h*=2)for(let a=0;a<N;a+=h*2){
      for(let j=a,c=0;j<a+h;j++,c+=N/(2*h)){
        const k=j+h,u=re[k]*cs[c]-im[k]*sn[c],v=im[k]*cs[c]+re[k]*sn[c];
        re[k]=re[j]-u;im[k]=im[j]-v;re[j]+=u;im[j]+=v;
      }
    }
    let maxMag=0;
    for(let j=1;j<B;j++){
      const v=mag[j]=sqrt(re[j]*re[j]+im[j]*im[j])*(4/N);
      if(j>=lo-1)maxMag=max(maxMag,v);
    }
    detail?.add(f,mag);
    const last=hist[f%3],gate=max(.00001,maxMag*.027);
    freq.fill(0);amp.fill(0);
    // Interpolate peaks, downweight stationary bed tones and reject broadband noise.
    for(let j=max(2,floor(lo)-1);j<B-2;j++){
      const v=mag[j],l=mag[j-1],r=mag[j+1];
      if(v<gate||v<=l||v<r)continue;
      const d=.5*(l-r)/(l-2*v+r),p=j+d;
      const sharp=clip(1-.55*(mag[j-2]+mag[j+2])/v);
      const z=(v-.25*d*(l-r))*sharp;
      const old=max(last[j-1],last[j],last[j+1]);
      const bed=max(mean[j-1],mean[j],mean[j+1]);
      const y=z*(.28+.72*z/(z+1.45*bed+1e-8));
      if(y<gate*.4)continue;
      const prominence=Math.pow(y,.8);
      for(let k=j-1;k<=j+1;k++)if(prominence>amp[k]){
        amp[k]=prominence;freq[k]=p;rise[k]=clip(1-old/(v+1e-8));
      }
    }
    for(let j=1;j<B;j++){mean[j]+=forget*(mag[j]-mean[j]);last[j]=mag[j];}
    for(let j=max(2,floor(lo));j<=hi;j++){
      if(!freq[j]||round(freq[j])!==j)continue;
      const p=freq[j];
      let s=amp[j],up=s*rise[j],support=0,centroid=p*s;
      // Reward matching overtones; an isolated loud partial alone is ambiguous.
      for(let h=2;h<weights.length;h++){
        const target=p*h,k=round(target);
        if(k>=B)break;
        if(!amp[k])continue;
        const distance=abs(freq[k]-target)/(.95+.003*target+.12*h);
        if(distance>1)continue;
        const w=weights[h]*amp[k]*(1-distance*distance);
        s+=w;up+=w*rise[k];centroid+=w*freq[k]/h;
        support+=min(1,w/(.23*amp[j]));
      }
      const midi=69+12*log2(hz*centroid/s/440);
      const prior=exp(-.0026*max(0,abs(midi-68)-7)**2);
      const sal=s*prior*(.66+.34*min(1,support/2));
      let k=base+K-1;
      if(sal<=values[k])continue;
      while(k>base+1 && sal>values[k-1]){
        values[k]=values[k-1];notes[k]=notes[k-1];flux[k]=flux[k-1];k--;
      }
      values[k]=sal;notes[k]=midi;flux[k]=up/s;
    }
    peak[f]=values[base+1];
  }

  // Soft register prior inferred from strong notes, without assuming a key.
  const histogram=vec(128);let weight=0;
  for(let i=1;i<T*K;i+=K){
    const w=values[i]**2;
    histogram[round(notes[i])]+=w;weight+=w;
  }
  let median=0,accum=0;
  for(;median<127;median++){accum+=histogram[median];if(accum>=weight*.5)break;}
  for(let i=0;i<T*K;i++){
    if(!notes[i])continue;
    const d=max(0,abs(notes[i]-median)-5);
    values[i]*=.46+.54*exp(-.030*d*d);
  }
  const sorted=peak.slice().sort();
  const scale=max(1e-6,sorted[floor(T*.85)],.18*sorted[T-1]);
  // Viterbi path over local hypotheses. A gap costs less than locking onto
  // weak accompaniment, and strong attacks make large melodic leaps easier.
  let prev=vec(K),cur=vec(K);
  const back=new Uint8Array(T*K);
  for(let i=0;i<T;i++){
    const offset=i*K;
    for(let k=0;k<K;k++){
      const idx=offset+k,p=notes[idx],ratio=values[idx]/scale;
      if(k&&!p){cur[k]=-1e8;continue;}
      let best=-Infinity,from=0;
      for(let j=0;j<K;j++){
        const d=abs(p-(notes[offset-K+j]||0));
        const cost=!k&&!j?0:!k||!j?.58:
          min(2.3,.32*max(0,d-.27)+.48*(d>.9))*(1-.45*flux[idx]);
        if(prev[j]-cost>best){best=prev[j]-cost;from=j;}
      }
      back[idx]=from;
      cur[k]=best+(k?min(2,ratio)-.25:0);
    }
    const tmp=prev;prev=cur;cur=tmp;
  }
  let state=prev.indexOf(Math.max(...prev));
  const frames=new Array(T);
  for(let i=T-1;i>=0;i--){
    const idx=i*K+state,v=values[idx],p=notes[idx];
    const energy=clip(v/(scale*1.2));
    const conf=p?clip(sqrt(energy)*v/(.3*peak[i]+.7*v+1e-8)):0;
    frames[i]={pitch:p,conf,energy,attack:flux[idx]};
    state=back[idx];
  }

  // Compare the stable portions on either side. Brief vibrato or dropouts
  // should not split a note, but a fresh attack can repeat the same pitch.
  function region(start,end){
    let n=0,e=0,p=0,q=0;
    for(let j=max(0,start);j<min(T,end);j++){
      const x=frames[j],w=x.conf;
      n+=w;e+=x.energy;p+=x.pitch*w;q+=w*x.pitch*x.pitch;
    }
    const mean=n?p/n:0;
    return {p:mean,c:n/(end-start),e:e/(end-start),sd:sqrt(max(0,n?q/n-mean*mean:0))};
  }
  const strength=vec(T);
  for(let i=0;i<T;i++){
    const post=region(i+1,i+8);
    if(post.c<.27)continue;
    const pre=region(i-7,i),d=abs(post.p-pre.p);
    const shift=clip((d-.43)/.85)/(1+.55*(pre.sd+post.sd));
    const silence=clip(1-pre.c/.38);
    const change=pre.p?max(shift,silence):1;
    const gain=clip((post.e-pre.e)/(.09+post.e));
    const hit=frames[i].attack;
    const consistency=1/(1+.36*post.sd);
    strength[i]=(.72*change+.48*hit+.38*gain)*sqrt(post.c)*consistency;
  }
  const selected=[];
  for(let i=0;i<T;i++){
    const s=strength[i];
    if(s<.355||s<(strength[i-1]||0)||s<=(strength[i+1]||0))continue;
    const prev=selected[selected.length-1];
    if(prev!==undefined&&(i-prev)*dt<.088){
      if(s>strength[prev])selected[selected.length-1]=i;
    }else selected.push(i);
  }
  const events=[];
  for(let j=0;j<selected.length;j++){
    const i=selected[j],stop=selected[j+1]??T;
    const seg=region(i+1,min(stop,i+10));
    if(!seg.p||seg.c<.3)continue;
    let end=stop,off=0;
    for(let k=i+1;k<stop;k++){
      const p=frames[k].pitch;
      off=!p||abs(p-seg.p)>1.6?off+1:0;
      if(off>=5){end=k+1-off;break;}
    }
    const t=i*dt;
    if(end-i<4||t>=samples.length/sr)continue;
    events.push({t,pitch:seg.p,conf:seg.c,end:min(end*dt,samples.length/sr),
      score:clip(.48*strength[i]+.37*seg.c+.15*seg.e)});
  }
  // A short glide often creates a second peak before it settles. Keep the
  // first attack and the destination, preserving clearly articulated steps.
  const clean=[];
  for(const e of events){
    const last=clean[clean.length-1];
    const i=round(e.t/dt),a=frames[i].attack;
    if(last && e.t-last.t<.18 && last.end+.05>=e.t &&
       abs(e.pitch-last.pitch)<2.6 && a<.58 && e.conf>.76*last.conf &&
       (abs(last.pitch-round(last.pitch))>.10 || abs(e.pitch-last.pitch-round(e.pitch-last.pitch))>.16)){
      last.end=e.end;last.pitch=e.pitch;last.conf=max(last.conf,e.conf);
      last.score=max(last.score,e.score);continue;
    }
    if(a<.19 && e.conf<.7 && e.score<.63)continue;
    e.score=clip(.75*e.score+.25*a);
    clean.push(e);
  }
  return {frames,dt,events:detail ? detail.refine(clean,beat,samples) : clean};
}
