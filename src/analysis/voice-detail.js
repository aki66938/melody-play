// Extra acoustic evidence for rapid syllables. Reuse the pitch FFT, without
// retaining the recording or a full spectrogram. Times are in audio seconds.
export function voiceDetail(sr,N,dt,T){
  const {min,max,round,ceil,floor,abs,pow,log1p,exp}=Math;
  const clip=x=>max(0,min(x,1)),vec=n=>new Float32Array(n);
  const hz=sr/N,B=N>>1,low=51,K=105,step=1/3;
  const bands=[130,255,660,1250,2590,4700].map(x=>min(B,round(x/hz)));
  const weights=[.06,.19,.20,.24,.31],gain=vec(B);
  for(let h=0;h<5;h++)for(let i=bands[h];i<bands[h+1];i++)gain[i]=weights[h]/(bands[h+1]-bands[h]);
  // A 1.28 s ring covers the look-ahead for the local pitch prior and
  // both sides of an onset. Only the peak summaries survive a full song.
  const ring=128,half=48,mag=vec(ring*B),harm=vec(ring*K);
  const attack=vec(T),peaks=new Array(T),prior=new Float64Array(K),cols=vec(K);
  // Fractional-semitone harmonic comb. Summing log amplitudes lets a group
  // of soft harmonics compete with one loud bass or accompaniment peak.
  const bins=[],coeff=[],ptr=[0];
  for(let k=0;k<K;k++){
    const midi=low+k*step,base=440*pow(2,(midi-69)/12)/hz;
    const prior=exp(-.0016*max(0,abs(midi-68)-5)**2);
    for(let h=1;h<=8;h++){
      const f=h*base,w=.9+.004*f,r=1.4*w;
      const q=prior*max(.32,clip((f-8)/18))/pow(w*h,.65);
      for(let j=max(1,ceil(f-r));j<=min(B-1,floor(f+r));j++){
        bins.push(j);coeff.push(q*(1-((j-f)/r)**2));
      }
    }
    ptr.push(bins.length);
  }
  const indices=Uint16Array.from(bins),coef=Float32Array.from(coeff);
  function add(f,spectrum){
    const at=f%ring,prev=(f+ring-1)%ring;
    let a=0;
    for(let j=1;j<B;j++){
      const y=log1p(250*spectrum[j]);
      a+=max(0,y-mag[prev*B+j])*gain[j];
      mag[at*B+j]=y;
    }
    attack[f]=a;
    for(let k=0;k<K;k++){
      let v=0;
      for(let j=ptr[k];j<ptr[k+1];j++)v+=mag[at*B+indices[j]]*coef[j];
      harm[at*K+k]=v;
    }
    advance(f);
  }
  // Each frame enters and leaves the context sum exactly once. Flush the
  // last half-window in refine(), without inventing frames after the song.
  function advance(f){
    const i=f-half+1,prev=f-2*half;
    for(let k=0;k<K;k++){
      if(f<T)prior[k]+=harm[(f%ring)*K+k];
      if(prev>=0)prior[k]-=harm[(prev%ring)*K+k];
    }
    if(i<2||i>=T-2||attack[i]<=attack[i-1]||attack[i]<attack[i+1])return;

    // Consonants can be unvoiced. Use the following 20–90 ms, with
    // harmonic support from the surrounding phrase for repeated vowels.
    const span=min(T,i+half)-max(0,i-half),end=min(T,i+10);
    cols.fill(0);
    for(let f=i+2;f<end;f++)for(let k=0;k<K;k++)cols[k]+=harm[(f%ring)*K+k]/(end-i-2);
    let mx=0,p=0,mean=0,bg=0;
    for(let k=0;k<K;k++){
      const z=cols[k]+.42*prior[k]/span;
      mean+=cols[k];
      if(z>mx){mx=z;p=k;}
    }
    mean/=K;
    const peak=cols[p];
    for(let f=max(0,i-7);f<i-1;f++)bg+=harm[(f%ring)*K+p]/min(6,i-1);
    let pitch=low+p*step;
    if(p>0&&p<K-1){
      const l=cols[p-1],r=cols[p+1],den=l+r-2*peak;
      if(den<0)pitch+=step*max(-.5,min(.5,.5*(l-r)/den));
    }
    const c=peaks[i]={i,pitch,power:peak,delta:(peak-bg)/(peak+.01),
      tone:(peak-mean)/(mean+.25),rise:0,crest:0,react:0,lift:1};
    if(i>=7&&i<T-7)evidence(c,440*pow(2,(pitch-69)/12));
  }
  // Look for renewed energy at the vocal harmonics versus the spectral
  // floor on either side. Pure rhythmic alignment cannot add a new note.
  const strength=vec(15);
  function evidence(c,fund){
    strength.fill(0);
    for(let h=1;h<=9;h++){
      const center=round(fund*h/hz);
      if(center<5||center>=B-6)break;
      let before=0,after=0,x1=0,x2=0,hi=0,lo=100;
      for(let j=-7;j<=7;j++){
        const at=((c.i+j)%ring)*B+center;
        const v=max(mag[at-1],mag[at],mag[at+1]);
        const diff=v-.5*(mag[at-5]+mag[at+5]);
        strength[j+7]+=v;
        if(j>=-6&&j<=1)lo=min(lo,v);
        if(j>0)hi=max(hi,v);
        if(j<=-2){before+=v/6;x1+=diff/6;}
        if(j>=2&&j<=6){after+=v/5;x2+=diff/5;}
      }
      c.react+=max(0,x2-x1);
      c.rise+=max(0,after-before);
      c.crest+=hi-lo;
    }
    let bot=100,head=0;
    for(let j=1;j<15;j++){
      if(j<=8)bot=min(bot,strength[j]);
      if(j>=8)head=max(head,strength[j]);
    }
    c.lift=head/(bot+.1);
  }
  // With clean, repeated vowels the long FFT can smear a short gap, and
  // the pitch contour can show just one held note. Confirm a real drop in
  // the waveform and energy on BOTH sides before splitting that note.
  function gap(t,samples){
    const span=round(.010*sr),hop=round(.003*sr);
    const energy=i=>{
      let sum=0;
      for(let j=i;j<i+span;j++)sum+=samples[j]**2;
      return sum;
    };
    let best=.68,edge;
    for(let i=round((t-.035)*sr);i<(t+.052)*sr;i+=hop){
      if(i<2*span||i+3*span>samples.length)continue;
      const sides=min(energy(i-2*span),energy(i+2*span));
      const drop=1-energy(i)/(sides+1e-10);
      if(sides>1e-6&&drop>best){best=drop;edge=(i+span)/sr;}
    }
    return edge;
  }
  function refine(events,beat,samples){
    const duration=samples.length/sr;
    if(T<30)return events;
    for(let f=T;f<T+half-1;f++)advance(f);
    const ref=attack.slice().sort()[floor(.90*T)];
    if(!ref)return events;
    const candidates=[];
    const moving=vec(T+1);
    for(let i=0;i<T;i++)moving[i+1]=moving[i]+attack[i];
    const minGap=round(.06/dt);
    // Pick local transients and measure their prominence on both flanks.
    for(let i=2;i<T-2;i++){
      const amp=attack[i];
      if(!peaks[i]||amp<.14*ref)continue;
      let l=amp,r=amp;
      for(let j=i-1;j>=max(0,i-10)&&attack[j]<=amp;j--)l=min(l,attack[j]);
      for(let j=i+1;j<min(i+11,T)&&attack[j]<=amp;j++)r=min(r,attack[j]);
      const lo=max(0,i-85),hi=min(T,i+85);
      const norm=ref*.58+.42*2*(moving[hi]-moving[lo])/(hi-lo);
      const pr=(amp-max(l,r))/norm;
      if(pr<.072)continue;
      const d=.5*(attack[i-1]-attack[i+1])/(attack[i-1]+attack[i+1]-2*amp);
      const t=(i+d)*dt;
      const weight=pr*.61+.39*amp/norm;
      const prev=candidates.at(-1);
      if(prev&&i-prev.i<minGap){
        if(prev.w>=weight)continue;
        candidates.pop();
      }
      const c=peaks[i];c.t=t;c.w=weight;
      candidates.push(c);
    }
    for(const c of candidates){
      if(c.tone<=1.35||c.power<=5)continue;
      const edge=gap(c.t,samples);
      if(edge!=null){c.t=edge-.004;c.restart=true;}
    }
    candidates.sort((a,b)=>a.t-b.t);
    // Match the existing pitch-contour attacks before accepting new ones.
    let epos=0;
    for(const c of candidates){
      while(epos<events.length&&events[epos].t<c.t-.038)epos++;
      c.anchor=events.slice(epos,epos+2).filter(e=>e.t<=c.t+.058)
        .sort((x,y)=>abs(x.t-c.t-.01)-abs(y.t-c.t-.01))[0];
      c.q=c.w+.23*max(-.3,c.delta)+(c.anchor ? .18 : 0);
    }
    // Rescore a sequence against nearby attacks on either side. Rhythmic
    // evidence alone never produces a candidate.
    const extra=[];
    for(let j=0;j<candidates.length;j++){
      const c=candidates[j];
      const section=beat.tempoMap?.findLast(v=>v.t<=c.t)||beat;
      const bpm=section.bpm||beat.bpm;
      if(!bpm)continue;
      const period=60/bpm;
      let support=0,near=1,syllables=0,direct=0;
      for(const div of [2,3,4]){
        const h=period/div;
        if(h<.069||h>.194)continue;
        let s=0,n=0,immediate=0;
        for(let u=max(0,j-12);u<min(candidates.length,j+13);u++){
          const a=candidates[u],d=abs(a.t-c.t),hop=round(d/h);
          if(!hop||hop>6)continue;
          const error=abs(d-hop*h);
          if(error>.032)continue;
          const w=clip((a.q-.14)/.55)*clip((.032-error)/.017);
          s+=w*(1-.07*hop);
          if(hop===1)immediate+=w;
          if(hop%2===1)n+=w;
        }
        const score=s*.09+n*.14+immediate*.38;
        if(score>support){support=score;near=h;syllables=n;direct=immediate;}
      }
      if(!(support>.56&&direct>.23&&syllables>.87))continue;
      let similar=0,fast=0,n=0,tone=0,repeat=0,weight=0,rich=0;
      for(let u=max(0,j-10);u<=min(candidates.length-1,j+10);u++){
        const a=candidates[u];
        if(abs(a.t-c.t)>.68||a.w<.18)continue;
        n++;tone+=a.tone;weight+=min(1.75,a.w);
        const sonorant=clip((a.crest-3.9)/3)*clip((a.q-.15)/.33);
        if(abs(a.pitch-c.pitch)<1.65)repeat+=sonorant;
        if(a.tone>.7)rich+=sonorant;
        if(u&&a.t-candidates[u-1].t<.114)fast++;
        if(abs(a.pitch-c.pitch)<1.65)similar++;
      }
      // Repeated vowel, high-energy run or trill. Be stricter between
      // pulses and where the original contour found few reliable anchors.
      const clear=c.restart&&similar>=4;
      if(events.length<3&&!clear)continue;
      // A run of wide-band drum transients can be just as regular.
      // Require a nearby pitched source before adding any extra events.
      if(!c.anchor&&tone/max(1,n)<.47&&rich<1)continue;
      const rapid=clip((similar-4)/6)*clip((fast-3)/6)*clip((tone/max(1,n)-.41)*2.1);
      const active=clip((repeat-2)/3)*clip((rich-1)/3+clip((weight/max(1,n)-.72)*5));

      const articulation=.12*min(8,c.rise)+.088*min(14,c.crest)+.105*min(5,c.react)+.28*min(1,c.lift-1);
      const run=clip((weight/max(n,1)-.83)/.20)*clip((fast-7)/4);
      const trill=clip((repeat-3)/3)*clip((rich-3)/3)*clip((fast-5)/3)*clip((similar-4)/5);
      const score=.30*min(c.q,1.4)+.16*min(support,2.2)+max(rapid*(.1+active*.65),2.20*max(run,trill))+articulation
         +.29*min(.45,c.tone-.6);
      const strong=c.tone>.52||c.react>3||c.lift>1.75&&c.tone>.42;
      const close=candidates.slice(max(0,j-5),j+6).filter(v=>v.anchor).length;
      const solid=max(run,trill);
      const units=(c.t-(section.phase??beat.phase??0))*2/period;
      const onPulse=abs(units-round(units))*period/2;
      const offbeat=clip((onPulse-.026)/.028);
      const cautious=clip(1-solid)*clip((.77-c.tone)*2.7);
      const tax=.56*offbeat*(1-solid)+.22*cautious+.45*clip(1-close/5)*(1-solid);
      if(!clear&&bpm<150&&solid<.80)continue;
      if(!clear&&!c.anchor && c.lift<1.22 && c.react<1.5 && c.crest<6 && c.rise<2.2 && c.q>.52)continue;
      if(!c.anchor && c.tone<.44 && c.react<2.5 && solid<.55)continue;
      if(score<(clear||c.anchor ? .75 : 2.27+(strong?0:.32)+(close<2 ? .32 : 0)+tax)||c.tone<.18||c.power<1.25)continue;
      const conf=clip(.38+.46*c.tone+.12*c.w);
      const t=max(0,c.t+.004);
      if(c.anchor){
        const e=c.anchor;
        if(abs(e.t-t)>.058)continue;
        if(e.matched)continue;
        e.matched=true;
        if(c.w>.33||clear)e.t=t;
        e.end=max(e.t+.042,e.end);
        if(c.tone>.32)e.pitch=c.pitch;
      }else{
        extra.push({t,end:min(duration,t+near*.88),pitch:c.pitch,conf,score:clip(.55+.14*c.tone+.08*c.w)});
      }
    }
    const out=[];
    for(const v of events.concat(extra).sort((a,b)=>a.t-b.t)){
      const prev=out.at(-1);
      if(prev&&v.t-prev.t<.057){
        if(v.score<=prev.score)continue;
        out.pop();
      }
      out.push(v);
    }
    for(let j=0;j<out.length;j++){
      const e=out[j];delete e.matched;
      e.end=min(out[j+1]?.t??duration,e.end);
    }
    return out;
  }
  return {add,refine};
}
