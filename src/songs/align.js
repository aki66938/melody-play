// Match a chart made elsewhere to the audio file on this device. Two files of
// one recording differ by a constant offset. Another cut or tempo does not.
export const PRINT_RATE=100; // loudness steps per second
const WINDOW=20,REACH=6;     // seconds compared, seconds searched each way

// Rising loudness in 10 ms steps, scaled to one byte.
export function createPrint(sampleRate){
  const size=sampleRate/PRINT_RATE,energy=[];
  let sum=0,at=0,edge=size;
  return {
    add(data,from,to){
      for(let i=from;i<to;i++){
        sum+=data[i]*data[i];at++;
        if(at>=edge){energy.push(sum/size);sum=0;edge+=size;}
      }
    },
    finish(){
      const log=energy.map(v=>Math.log10(v+1e-7)),out=new Uint8Array(log.length);
      for(let i=1;i<log.length;i++)out[i]=Math.min(255,Math.max(0,Math.round((log[i]-log[i-1])*120)));
      return out;
    }
  };
}
// Three short pieces are enough to carry inside a chart file.
export function samplePrint(print){
  const size=Math.min(WINDOW*PRINT_RATE,Math.floor(print.length/3));
  return [.12,.5,.88].map(where=>{
    const at=Math.max(0,Math.min(print.length-size,Math.round(where*print.length-size/2)));
    return {at,data:print.slice(at,at+size)};
  });
}
// Files can differ by a fraction of a step, so compare slightly blurred curves.
const soften=v=>Float32Array.from(v,(x,i)=>((v[i-1]??x)+2*x+(v[i+1]??x))/4);
function bestShift(piece,print){
  const reach=REACH*PRINT_RATE,n=piece.data.length,scores=[];
  let mean=0;for(const v of piece.data)mean+=v/n;
  let own=0;for(const v of piece.data)own+=(v-mean)**2;
  let best=-1,shift=0;
  for(let d=-reach;d<=reach;d++){
    let sx=0,sxx=0,sxy=0,count=0;
    for(let i=0;i<n;i++){
      const j=piece.at+d+i;if(j<0||j>=print.length)continue;
      const v=print[j];sx+=v;sxx+=v*v;sxy+=v*(piece.data[i]-mean);count++;
    }
    const score=count<n*.7?-1:sxy/Math.sqrt(own*(sxx-sx*sx/count)||1);
    scores.push(score);
    if(score>best){best=score;shift=d;}
  }
  const i=shift+reach,a=scores[i-1]??best,c=scores[i+1]??best,bend=a-2*best+c;
  return {score:best,shift:(shift+(bend<0?Math.max(-.5,Math.min(.5,.5*(a-c)/bend)):0))/PRINT_RATE};
}
// Seconds to add to every note, or null when the recordings do not match.
export function matchPrint(pieces,print){
  if(!pieces?.length||!print?.length)return null;
  const curve=soften(print);
  const found=pieces.map(p=>bestShift({at:p.at,data:soften(p.data)},curve)).sort((a,b)=>a.shift-b.shift),middle=found[found.length>>1].shift;
  if(found.some(f=>f.score<.45||Math.abs(f.shift-middle)>.02))return null;
  return Math.abs(middle)<.004?0:middle;
}
