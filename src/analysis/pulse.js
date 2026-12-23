// Resolve the metric level of a periodic signal after the coarse tempo search.
// Inputs are measured per-frame onset strengths, never filenames or chart data.
export function resolvePulse(bpm,phase,lock,env,bass,dt,bias){
  if(!bpm||env.length*dt<6)return {bpm,phase,lock};
  const tau=2*Math.PI,step=60/bpm/dt;
  // Circular concentration is independent of the first beat's position.
  const memo=new Map();
  function pulse(k,source=env){
    const key=source===env?k:-k;
    if(memo.has(key))return memo.get(key);
    const angle=tau*k/step,cs=Math.cos(angle),sn=Math.sin(angle);
    let a=1,b=0,x=0,y=0,w=0;
    for(let i=0;i<source.length;i++){
      const z=source[i];
      x+=a*z;y+=b*z;w+=z;
      const c=a*cs-b*sn;b=a*sn+b*cs;a=c;
    }
    const p={strength:Math.hypot(x,y)/(w||1),cycle:Math.atan2(y,x)/tau};
    memo.set(key,p);return p;
  }
  // Is there actually a recurring attack at the proposed interval?
  // Checking both neighbours of a lag avoids a bias to tempos with integer frame periods.
  function recurrence(k){
    let best=0;
    for(let lag=Math.floor(step*k);lag<=Math.ceil(step*k);lag++){
      let x=0,u=0,v=0;
      for(let i=lag;i<env.length;i++){
        const a=env[i],b=env[i-lag];
        x+=a*b;u+=a*a;v+=b*b;
      }
      best=Math.max(best,x/(Math.sqrt(u*v)||1));
    }
    return best;
  }
  const a=recurrence(1),sub=recurrence(.5),pair=recurrence(2);
  const bar=pulse(.25).strength,slow=pulse(.5).strength,on=pulse(1).strength;
  const two=pulse(2).strength,four=pulse(4).strength;
  let ratio=1;
  // Check compound metre before treating every subdivision as binary.
  if(bpm*1.5<=250 && (pulse(1.5).strength>Math.max(.45,on*1.3)&&recurrence(2/3)>a ||
       pulse(3).strength>Math.max(.72,two*1.2,on)&&recurrence(1/3)>.12)){
    ratio=1.5;
  }else if(bpm>=80){
    // A genuine slow downbeat has an independent accent on alternate beats.
    const spaced=pair>1.14*a&&slow>.11&&slow>on*.4&&four<two*.85;
    const accents=slow>.16&&on>.37&&two>four*1.4&&sub<.5*a;
    const backbeat=pulse(.25,bass).strength>.22&&pulse(.5,bass).strength>.23&&two>.75&&slow>.10;
    if(spaced||accents||backbeat||slow>.76&&pair>1.8*a){
      ratio=bpm>=160&&bar>.13&&pulse(.25,bass).strength>.22&&slow>.4&&pair>1.6*a ? .25 : .5;
    }
  }
  if(ratio===1&&bpm*2<=250){
    // In fast passages the even and odd subdivisions both carry attacks.
    // Look for a spectral pulse at twice the rate, not just a louder hi-hat.
    const overlap=sub/Math.max(.01,a);
    const weakBeat=on<.2 && on<.49*two;
    const quarter=recurrence(.25);
    // For short clips a small tempo error can cancel the global phase.
    // A strong local pulse on both subdivisions is independent evidence.
    const regular=quarter>.33 && quarter>.82*a && sub>.33;
    const dense=regular || quarter>.30&&four>Math.max(.40,1.45*on);
    const fast=sub>.29&&overlap>.72&&(weakBeat||dense);
    const accent=pulse(.5,bass).strength;
    const supported=two>.23||four>.4||regular;
    // Preserve a downbeat reinforced in the bass, even with loud 16th notes.
    const marked=on>.16 && pulse(1,bass).strength>.18 && four>two*1.5 && !regular;
    // When both rates are plausible, a strong repeat at 16 bars that is
    // absent at 8 bars supports the slower phrasing. Require two full cycles.
    const longPhrase=env.length>128*step && recurrence(64)>Math.max(.82,recurrence(32)+.10);
    // Rapidly articulated vocals can dominate the fourth harmonic. A small
    // coarse-tempo error smears this line on a long recording. Confirm both
    // local repetition and a coherent full-track subdivision before promotion.
    if(env.length*dt>45 && sub>.36 && overlap>.72 && on<.17 &&
       two<.35 && four<.4 && !longPhrase && accent<.15){
      let peak=.42;
      for(let i=-55;i<=55;i++){
        const k=2*(bpm+i/100)/bpm;
        const value=pulse(2*k).strength;
        if(value>peak&&bpm*k<=250){peak=value;ratio=k;}
      }
    }
    if(ratio===1 && supported && !marked && !longPhrase && (fast || two>.84&&on<.16&&sub>.6) &&
       !(accent>.22 && accent>pulse(1,bass).strength*.75) &&
       !(slow>.11 && slow>on && two>.50)){
      ratio=2;
      if(regular && four<.48){
        // Refine only the narrow neighbourhood of the autocorrelation peak.
        let peak=two+four;
        for(let n=-10;n<=10;n++){
          const k=2*(1+.0005*n),score=pulse(k).strength+pulse(2*k).strength;
          if(score>peak && bpm*k<=250){peak=score;ratio=k;}
        }
      }
    }
  }
  // A triplet pulse can win autocorrelation at 4:3 even though its phase
  // vanishes over a full song. Require an independent lower-frequency peak.
  if(ratio===1&&bpm>=125&&lock<.12&&Math.max(on,two,four)<.10&&env.length*dt>35){
    let best=.45;
    for(let i=-70;i<=70;i++){
      const k=.75+i*.015/bpm;
      const strength=pulse(k*4).strength;
      if(strength>best&&pulse(k).strength>Math.max(.06,on*2)){
        best=strength;ratio=k;
      }
    }
  }
  if(ratio===1)return {bpm,phase,lock};
  const next=+(bpm*ratio).toFixed(2),period=60/next;
  // Doubling leaves the old downbeat on the new grid. Halving needs to
  // choose the more strongly accented parity while preserving local phase.
  let origin=phase;
  if(ratio<=.5){
    const measured=pulse(ratio).cycle*period+bias;
    origin+=Math.round((measured-phase)*bpm/60)*60/bpm;
  }else if(ratio!==2){
    const first=pulse(ratio),subdiv=pulse(2*ratio);
    origin=first.cycle*period+bias;
    if(subdiv.strength>first.strength){
      const u=subdiv.cycle*period/2+bias;
      origin=u+Math.round((origin-u)*2/period)*period/2;
    }
  }
  return {bpm:next,phase:(origin%period+period)%period,lock:Math.max(pulse(ratio).strength,pulse(ratio*2).strength)};
}
