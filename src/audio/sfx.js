// All sounds are synthesized once, including the short result phrases.
export function feedbackBank(ac){
  const sr=ac.sampleRate, tau=2*Math.PI, ms=v=>Math.round(v*sr/1000);
  // Duration in milliseconds, peak at the output, soft saturation drive.
  const sounds={
    tap:[72,.294,2.15],double:[101,.329,1.66],start:[113,.272,1.88],finish:[138,.288,1.84],
    star:[89,.176,1.12],link:[64,.145,1.08],twinStar:[108,.213,1.13],linkEnd:[125,.189,1.1],
    wrong:[84,.137,1.3],key:[34,.066,1.3],select:[96,.148,1.6],
    clear:[708,.235,1.22],perfect:[980,.255,1.21],fail:[645,.18,1.13]
  };
  const results={
    // Onset in ms, MIDI note, emphasis, decay in ms.
    clear:[[0,62,.38,115],[0,78,.57,68],[81,81,.46,56],[136,76,.48,50],
      [230,69,.26,100],[230,78,.29,110],[230,86,.65,102],[338,93,.16,65]],
    perfect:[[0,62,.39,125],[0,78,.54,60],[63,81,.51,58],[126,88,.57,65],
      [221,83,.5,74],[283,90,.49,58],[392,69,.34,148],[392,78,.36,130],
      [392,86,.66,125],[453,88,.18,72],[505,93,.24,83],[582,98,.135,74]],
    fail:[[0,72,.43,85],[0,63,.17,100],[116,70,.43,84],[268,55,.21,105],[268,65,.5,86]]
  };
  function render(kind,k){
    const [length,peak,drive]=sounds[kind];
    const b=ac.createBuffer(1,ms(length),sr), a=b.getChannelData(0);
    const hue=[1.033,1.01,.962,.986][k];
    let seed=28431+7919*k;
    // Second-order damped resonator. No oscillator or filter graph is built on keydown.
    function ring(at,hz,decay,level,rise=.5){
      if(hz>=sr*.46)return;
      const w=tau*hz/sr, r=Math.exp(-1000/(decay*sr)), c=2*r*Math.cos(w), d=r*r;
      const first=ms(at), end=Math.min(a.length,first+ms(decay*7)), fade=1/Math.max(1,ms(rise));
      let y=0,z=-level*Math.sin(w)/r;
      for(let i=first;i<end;i++){
        a[i]+=y*Math.min(1,(i-first)*fade);
        const v=c*y-d*z;z=y;y=v;
      }
    }
    // Three closely spaced palm contacts. The lowest band is deliberately short.
    function air(at,amp,decay,low,high){
      const lo=1-Math.exp(-tau*low/sr),hi=1-Math.exp(-tau*high/sr),r=Math.exp(-1000/(sr*decay));
      const first=ms(at), end=Math.min(a.length,first+ms(6*decay)), fade=1/Math.max(1,ms(.34));
      let x=0,y=0;
      for(let i=first;i<end;i++){
        seed=(Math.imul(seed,1664525)+1013904223)>>>0;
        const noise=seed/2147483648-1;
        x+=hi*(noise-x);y+=lo*(x-y);
        a[i]+=amp*(x-y)*Math.min(1,(i-first)*fade);amp*=r;
      }
    }
    function clap(at,g){
      air(at,1.36*g,5.3,970,6480);air(at+3.6,.86*g,6,1340,8830);
      air(at+8.4,.62*g,8.6,1580,7060);
      air(at+10,.18*g,14,2200,9300);
      ring(at,465*hue,5.2,.38*g);ring(at,812*hue,4.2,.31*g);
      ring(at,1568*hue,9.4,.33*g);ring(at,2510*hue,7,.245*g);
      ring(at,3870*hue,5.6,.15*g);
    }
    function chime(at,hz,g,d,rise=.62){
      ring(at,hz,d,g,rise);ring(at,hz*2.008,d*.47,g*.33,rise);
      ring(at,hz*3.12,d*.24,g*.17,rise);ring(at,hz*4.23,d*.16,g*.077,rise);
    }
    if(results[kind]){
      for(const [at,p,amp,d] of results[kind]){
        const f=440*2**((p-69)/12);
        chime(at,f,amp,d,3.2);
        ring(at+47,f*1.003,d*.86,amp*.126,5);
      }
      if(kind!=='fail')clap(0,.28);
    }else if(kind==='key'){
      air(0,.85,3.5,960,5340);ring(0,1132,5,.29);
    }else if(kind==='wrong'){
      air(0,.61,9,510,2670);ring(0,316,10,.53,1.4);ring(17,215,15,.37,2);
    }else if(kind==='select'){
      chime(0,987,.48,10);chime(23,1481,.42,13);air(0,.43,3.2,2100,7150);
    }else if(kind==='star'){
      chime(0,1976,.63,16);ring(5,2960,10,.2);air(0,.29,2,2400,8600);
    }else if(kind==='link'){
      // D6, E6, F#6, A6. Shorter tails keep successive hits distinct.
      chime(0,[1175,1319,1480,1760][k],.59,11);air(0,.23,1.8,2400,8600);
    }else if(kind==='twinStar'){
      chime(0,1175,.51,20);chime(0,1760,.46,17);ring(4,3520,9,.14);
      air(0,.37,2.6,1900,8200);
    }else if(kind==='linkEnd'){
      // The final hit replaces the link tone and resolves to D7 in one voice.
      chime(0,2349,.56,21);chime(9,1175,.32,19);ring(14,3520,13,.17);
      air(0,.24,2,2400,8600);
    }else if(kind==='tap'){
      clap(0,1);ring(2,1975*hue,13,.22);ring(6,3027*hue,11,.1);
    }else if(kind==='double'){
      clap(0,.95);clap(11,.74);ring(0,262*hue,16,.5);
      chime(1,1175*hue,.365,17);chime(10,1760*hue,.285,19);
    }else if(kind==='start'){
      clap(0,.72);chime(0,1175*hue,.49,18);chime(26,1568*hue,.36,17);
    }else if(kind==='finish'){
      clap(0,.7);chime(0,1568*hue,.44,16);chime(29,2349*hue,.37,22);
      ring(32,1175*hue,18,.21);
    }
    let max=1e-6;
    for(let i=0;i<a.length;i++){
      a[i]=Math.tanh(a[i]*drive)*Math.min(1,(a.length-1-i)/ms(7));
      max=Math.max(max,Math.abs(a[i]));
    }
    for(let i=0;i<a.length;i++)a[i]*=peak/max;
    return b;
  }
  const samples=new Map(), active=new Set();
  for(const kind of Object.keys(sounds)){
    const variations=['tap','double','start','finish','link'].includes(kind)?4:1;
    samples.set(kind,Array.from({length:variations},(_,k)=>render(kind,k)));
  }
  let enabled=true,last=-1,lastKind='';
  function silence(voice){
    const now=ac.currentTime;
    active.delete(voice);
    const g=voice.volume.gain;
    g.setValueAtTime(g.value,now);
    g.linearRampToValueAtTime(0,now+.004);
    voice.src.stop(now+.004);
  }
  function stop(){
    for(const v of active)silence(v);
    last=-1;lastKind='';
  }
  function play(kind,k=0,quality=0,rate=1){
    const bank=samples.get(kind);
    if(!enabled||!bank)return;
    const now=ac.currentTime, result=!!results[kind];
    if(result)stop();
    // Rapid auditions replace an unfinished jingle. Repeated empty keys stay quiet.
    else for(const v of active)if(v.result)silence(v);
    if(!result && now-last<.013 && (kind===lastKind||kind==='key'||kind==='wrong'))return;
    while(active.size>=5)silence(active.values().next().value);
    const src=ac.createBufferSource(),volume=ac.createGain(),v={src,volume,result};
    src.buffer=bank[Number.isInteger(k)&&k>=0&&k<bank.length?k:0];
    volume.gain.value=result?1:Math.min(1,(lastKind==='key'?.81:.48)+Math.max(0,now-last)*22);
    // A hit outside the combo window keeps its attack but sounds lower and softer.
    if(quality===2||quality===3){
      src.playbackRate.value=quality===2?.86:.73;
      volume.gain.value*=quality===2?.78:.61;
    }
    if(rate!==1)src.playbackRate.value*=rate;
    src.connect(volume);volume.connect(ac.destination);
    src.onended=()=>{active.delete(v);src.disconnect();volume.disconnect();};
    active.add(v);src.start(now);
    last=result?-1:now;lastKind=kind;
  }
  return {play,stop,enable(on){enabled=!!on;if(!enabled)stop();}};
}
