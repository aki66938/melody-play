// 保守拦截整段无变化的直流和稳定宽带噪声。返回 false 表示交给原分析器。
// 所有依赖都在函数内，可直接用 isStationaryNoise.toString() 嵌入 Worker。
export function isStationaryNoise(pcm,sr=11025){
  const n=pcm.length;
  if(!n)return true;
  if(!Number.isFinite(pcm[0]))return false;
  let first=1;
  while(first<n&&pcm[first]===pcm[0])first++;
  if(first===n)return true;
  if(!Number.isFinite(sr)||sr<8000||n<sr*2)return false;

  // 约 32 ms 一帧。每 8 个采样分解出低频平均项和最高频差分项。
  // 白噪声两者的期望能量占比分别为 1/8、1/2。所有门限均与音量无关。
  const width=32*Math.round(.032*sr/32), count=Math.ceil(n/width);
  const total=new Float64Array(count),low=new Float64Array(count),sub=new Float64Array(count);
  let sum=0,bass=0,treble=0,subBass=0;
  let prev=0,prev2=0,prev3=0,lag2=0,lag3=0;
  for(let f=0;f<count;f++){
    // 末帧对齐结尾，避免漏掉最后的瞬态。
    const start=f===count-1?n-width:f*width;
    let power=0,lo=0,hi=0,deep=0;
    for(let i=start;i<start+width;i+=8){
      let block=0;
      for(let j=i;j<i+8;j+=2){
        const x=pcm[j],y=pcm[j+1];
        block+=x+y;
        power+=x*x+y*y;
        hi+=(x-y)*(x-y);
      }
      lo+=block*block;
      // 32 点平均专门检查底鼓，减少高频噪声的遮盖。
      deep+=block;
      if((i-start)%32===24){sub[f]+=deep*deep/32;deep=0;}
      lag2+=block*prev2;lag3+=block*prev3;
      prev3=prev2;prev2=prev;prev=block;
    }
    if(!(power>0)||!Number.isFinite(power))return false;
    total[f]=power;low[f]=lo/8;
    sum+=power;bass+=lo/8;treble+=hi/2;subBass+=sub[f];
  }
  if(bass<sum*.055||bass>sum*.31||treble<sum*.26||treble>sum*.72)return false;
  // 检查低频波形的归一化自相关，保护白噪声中仍可辨别的持续音和旋律。
  const corr=Math.max(Math.abs(lag2),Math.abs(lag3))/(8*bass);
  if(corr>4.8/Math.sqrt(count*width/8))return false;

  function stable(envelope,mean,dof){
    let variance=0;
    const limit=7/Math.sqrt(dof)+24.5/dof;
    for(let i=0;i<count;i++){
      let d=envelope[i]/mean-1;
      // 容许音频边沿的短淡入淡出，但仍保留边沿重击。
      if(i===0||i===count-1)d=Math.max(0,d);
      if(Math.abs(d)>limit)return false;
      envelope[i]=d;
      variance+=d*d;
    }
    // 高斯噪声的相对能量标准差约为 sqrt(2 / dof)。
    if(variance>count*4.84/dof)return false;
    // 保留噪声背景下的弱鼓点，检查相邻帧及最长 1.5 秒的周期性起伏。
    const maxLag=Math.min(Math.round(1.5*sr/width),Math.floor(count/3));
    for(let lag=1;lag<=maxLag;lag++){
      let dot=0;
      for(let i=lag;i<count;i++)dot+=envelope[i]*envelope[i-lag];
      if(dot>4.4*variance/Math.sqrt(count))return false;
    }
    return true;
  }
  return subBass>0&&stable(total,sum/count,width)&&stable(low,bass/count,width/8)
    &&stable(sub,subBass/count,width/32);
}

// Work on the analysis copy only. Playback and chart time retain the original clock.
// Worker order: isStationaryNoise, normalizeMix. Offset is always in seconds.
export function normalizeMix(pcm,sr=11025){
  const rejected=()=>({samples:new Float32Array(0),offset:0,rejected:true});
  if(!ArrayBuffer.isView(pcm)||Object.prototype.toString.call(pcm)!=='[object Float32Array]'||
    !pcm.length||!Number.isFinite(sr)||sr<8000)return rejected();
  let peak=0;
  for(let i=0;i<pcm.length;i++){
    const a=Math.abs(pcm[i]);
    if(!Number.isFinite(a))return rejected();
    if(a>peak)peak=a;
  }
  // Avoid raising numerical residue. A quiet recording may still be musical.
  if(peak<1e-9)return rejected();
  const floor=peak*1e-7;
  let start=0,end=pcm.length;
  while(Math.abs(pcm[start])<=floor)start++;
  while(Math.abs(pcm[end-1])<=floor)end--;

  // A centered resampler spreads ~1 ms of the first attack into digital padding.
  // Snap only across a very short filter tail near a round time. Elsewhere keep
  // the sample-accurate position, including any soft pickup before the main beat.
  const nearest=Math.round(Math.round(start*100/sr)*sr/100);
  if(Math.abs(nearest-start)<=sr*.0014 && nearest<end){
    let fringe=0,attack=0;
    for(let i=start;i<nearest;i++)fringe=Math.max(fringe,Math.abs(pcm[i]));
    for(let i=nearest;i<Math.min(end,nearest+Math.ceil(sr*.003));i++)attack=Math.max(attack,Math.abs(pcm[i]));
    if(fringe<=.18*attack)start=nearest;
  }
  if(end-start<sr*.05)return rejected();
  const input=start===0&&end===pcm.length?pcm:pcm.subarray(start,end);

  // A fixed sine satisfies x[i+1]+x[i-1] = 2*cos(w)*x[i]. Also require
  // nearly constant amplitude, so a pulsing sine and a solo are both retained.
  function fixedTone(x){
    const n=x.length,guard=Math.min(Math.floor(n*.1),Math.ceil(sr*.04));
    const size=Math.min(Math.ceil(sr*.055),Math.floor((n-2*guard)/3));
    let power=0,cross=0;
    for(let i=guard;i<guard+size;i++){
      power+=x[i]*x[i];cross+=x[i]*(x[i-1]+x[i+1]);
    }
    if(!(power>0))return false;
    const a=cross/power,level=power/size;
    if(Math.abs(a)>=2||level<.27*peak*peak)return false;
    for(let s=guard;s<n-guard;s+=size){
      let err=0,p=0,slope=0;
      const stop=Math.min(s+size,n-guard);
      for(let i=s;i<stop;i++){
        const d=x[i-1]+x[i+1]-a*x[i];
        err+=d*d;p+=x[i]*x[i];slope+=(x[i]-x[i-1])**2;
      }
      if(err>p*1e-6||err>slope*1e-4)return false;
      if(stop-s>=size*.8&&Math.abs(p/(stop-s)-level)>level*.14)return false;
    }
    return true;
  }
  if(fixedTone(input)||isStationaryNoise(input,sr))return rejected();

  const gain=Math.min(4096,1/peak);
  let samples=input;
  if(Math.abs(gain-1)>1e-5){
    samples=new Float32Array(input.length);
    for(let i=0;i<input.length;i++)samples[i]=input[i]*gain;
  }
  return {samples,offset:start/sr,rejected:false};
}
