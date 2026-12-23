// Where the ear hears something begin: moments when many bands of the full-range
// mix brighten at once. A consonant or a plucked string does that; a held note,
// a glide or a swell does not. Works on 44.1 kHz mono, one value per 10 ms.
const N=2048,HOP=441,BANDS=36;

export function hearAttacks(pcm,rate=44100){
  const T=Math.ceil(pcm.length/HOP),B=N/2,dt=HOP/rate;
  if(T<20)return [];
  let power=0;for(let i=0;i<pcm.length;i++)power+=pcm[i]*pcm[i];
  const gain=.1/Math.max(1e-5,Math.sqrt(power/pcm.length));
  const re=new Float64Array(N),im=new Float64Array(N),win=new Float64Array(N),cs=new Float64Array(B),sn=new Float64Array(B),rev=new Uint32Array(N);
  for(let i=0;i<N;i++){win[i]=.5-.5*Math.cos(2*Math.PI*i/N);rev[i]=(rev[i>>1]>>>1)|((i&1)?B:0);}
  for(let i=0;i<B;i++){cs[i]=Math.cos(2*Math.PI*i/N);sn[i]=-Math.sin(2*Math.PI*i/N);}
  // Triangular bands, evenly spaced on the mel scale from 120 Hz to 11 kHz.
  const mel=f=>2595*Math.log10(1+f/700),edge=Array.from({length:BANDS+2},(_,i)=>
    700*(10**((mel(120)+(mel(11000)-mel(120))*i/(BANDS+1))/2595)-1)*N/rate);
  const bands=[];
  for(let b=0;b<BANDS;b++){
    const [l,c,r]=edge.slice(b,b+3),from=Math.ceil(l),w=[];
    for(let k=from;k<r&&k<B;k++)w.push(Math.max(0,Math.min((k-l)/(c-l),(r-k)/(r-c))));
    const sum=w.reduce((a,v)=>a+v,0)||1;
    bands.push({from,w:w.map(v=>v/sum)});
  }
  const level=new Float32Array(T*BANDS);
  // Two real frames share one complex transform.
  for(let f=0;f<T;f+=2){
    const a=f*HOP-B,b=a+HOP;
    for(let i=0;i<N;i++){const j=rev[i];re[j]=win[i]*gain*(pcm[a+i]||0);im[j]=win[i]*gain*(pcm[b+i]||0);}
    for(let h=1;h<N;h*=2)for(let s=0,q=B/h;s<N;s+=h*2)for(let j=s,c=0;j<s+h;j++,c+=q){
      const k=j+h,u=re[k]*cs[c]-im[k]*sn[c],v=im[k]*cs[c]+re[k]*sn[c];
      re[k]=re[j]-u;im[k]=im[j]-v;re[j]+=u;im[j]+=v;
    }
    for(let n=0;n<BANDS;n++){
      const {from,w}=bands[n];let x=0,y=0;
      for(let i=0;i<w.length;i++){
        const k=from+i,z=N-k,ar=re[k]+re[z],ai=im[k]-im[z],br=im[k]+im[z],bi=re[z]-re[k];
        x+=w[i]*Math.sqrt(ar*ar+ai*ai);y+=w[i]*Math.sqrt(br*br+bi*bi);
      }
      level[f*BANDS+n]=Math.log(1+30*x);
      if(f+1<T)level[(f+1)*BANDS+n]=Math.log(1+30*y);
    }
  }
  const rise=new Float32Array(T);
  for(let f=2;f<T-1;f++){
    let sum=0;
    for(let n=0;n<BANDS;n++){
      const p=(f-1)*BANDS+n,old=Math.max(level[p],n?level[p-1]:0,n<BANDS-1?level[p+1]:0);
      sum+=Math.max(0,level[(f+1)*BANDS+n]-old);
    }
    rise[f]=sum/BANDS;
  }
  // Judge each moment against its own surroundings, so a quiet verse counts too.
  const total=new Float64Array(T+1);for(let f=0;f<T;f++)total[f+1]=total[f]+rise[f];
  const mean=(f,r)=>{const a=Math.max(0,f-r),b=Math.min(T,f+r);return (total[b]-total[a])/(b-a);};
  const clear=new Float32Array(T);for(let f=0;f<T;f++)clear[f]=rise[f]-mean(f,50);
  const found=[];
  for(let f=2;f<T-2;f++){
    const v=clear[f];
    if(v<=.004||v<=clear[f-1]||v<clear[f+1])continue;
    let top=true;for(let k=Math.max(0,f-5);k<=f+5&&k<T;k++)if(clear[k]>v){top=false;break;}
    if(!top)continue;
    const l=clear[f-1],r=clear[f+1],d=.5*(l-r)/(l-2*v+r||1);
    found.push({t:Math.max(0,(f+d)*dt),v});
  }
  // Force is relative to the strong attacks within a few seconds.
  const all=found.map(a=>a.v).sort((a,b)=>a-b),usual=all[Math.floor(all.length*.8)]||1;
  let lo=0,hi=0;
  return found.map(a=>{
    while(found[lo].t<a.t-4)lo++;
    while(hi<found.length&&found[hi].t<=a.t+4)hi++;
    const near=found.slice(lo,hi).map(x=>x.v).sort((x,y)=>x-y);
    return {t:a.t,force:Math.min(1.5,a.v/Math.max(near[Math.floor(near.length*.8)],usual*.35))};
  });
}
