// Positions in clockwise order. Only the abstract inputs are paired.
export const LEFT='WDSA';
export const RIGHT='↑→↓←'; // Arrow keys. Each arrow names its own key.
export function keysFor(n){
  if(n.star)return ['D','←']; // Suggested buttons for the demo.
  return [LEFT[n.k],RIGHT[n.type==='pair'?(n.other??n.k):n.k]];
}
export function createJudge(notes,notify=()=>{},onHead=()=>{},notifyCarry=()=>{}){
  let at=0,part=null,held=null,carry=null,clock=0,hit=0,combo=0,best=0,miss=0;
  const keys=new Set(), epsilon=.000001, starEpsilon=1e-9, windowSec=.116, chordSec=.076;
  // A carry's tap is already judged. The optional extension never owns the input cursor.
  function settleCarry(time){
    const {index,n,t:pressed}=carry;
    carry=null;
    const full=time>=n.carryUntil-1e-9,t=full?n.carryUntil:time;
    const seconds=Math.max(0,t-Math.max(pressed,n.t));
    notifyCarry({index,n,t,full,seconds});
  }
  function finish(ok,err,why,t){
    const n=notes[at];if(!n)return;
    if(ok){hit++;best=Math.max(best,++combo);}else{miss++;combo=0;}
    at++;held=null;part=null;
    notify({n,ok,t,why,err,combo});
  }
  function advance(t){
    clock=t;
    if(carry&&t>=carry.n.carryUntil-1e-9)settleCarry(t);
    while(at<notes.length){
      const n=notes[at],eps=n.star?starEpsilon:epsilon;
      if(held){
        if(t>n.end+windowSec+epsilon)finish(false,t-n.end,'未松开',t);else break;
      }else if(part&&t>part.t+chordSec+eps)finish(false,t-part.t,'双按缺一键',t);
      else if(t>n.t+windowSec+eps)finish(false,t-n.t,part?'双按缺一键':'漏按',t);
      else break;
    }
  }
  function down(key,t){
    if(typeof key!=='string'||key.length!==1||(!LEFT.includes(key)&&!RIGHT.includes(key)))return;
    advance(t);
    if(keys.has(key))return;
    keys.add(key);
    const n=notes[at];if(!n||held||t<n.t-windowSec-(n.star?starEpsilon:epsilon))return;
    // Stars consume fresh presses. A double remembers the first side, even after release.
    if(n.star){
      if(n.star!=='double')return finish(true,t-n.t,n.star==='link'?'连星':'单星',t);
      if(!part){part={key,t};return;}
      if(LEFT.includes(part.key)===LEFT.includes(key)||Math.abs(t-part.t)>chordSec+starEpsilon)return;
      const err=Math.abs(part.t-n.t)>Math.abs(t-n.t)?part.t-n.t:t-n.t;
      return finish(true,err,'双星',t);
    }
    if(!keysFor(n).includes(key))return finish(false,t-n.t,'错键',t);
    if(n.type==='pair'){
      if(!part){part={key,t};return;}
      if(part.key!==key&&keys.has(part.key)&&t-part.t<=chordSec+epsilon){
        finish(true,Math.abs(part.t-n.t)>Math.abs(t-n.t)?part.t-n.t:t-n.t,'双按',t);
      }
    }else if(n.type==='hold'){
      held={key,t};onHead({n,ok:true,t,why:'按住',err:t-n.t});
    }else{
      if(n.type==='tap'&&n.carryUntil>Math.max(n.t,t)&&Math.abs(t-n.t)*1000<=78.000001){
        if(carry)settleCarry(t);
        carry={key,index:at,n,t};
      }
      finish(true,t-n.t,'单按',t);
    }
  }
  function up(key,t){
    advance(t);if(!keys.delete(key))return;
    if(carry&&key===carry.key){settleCarry(t);return;}
    const n=notes[at];if(!n)return;
    if(held&&key===held.key){
      const error=t-n.end,ok=Math.abs(error)<=windowSec+epsilon;
      finish(ok,error,ok?'松手':error<0?'松早了':'松晚了',t);
    }else if(part&&n.star!=='double'&&key===part.key)finish(false,t-part.t,'双按缺一键',t);
  }
  function rewindHeld(time=clock){
    if(carry)settleCarry(time);
    if(held||part){const t=notes[at].t;held=part=null;keys.clear();return t;}
    keys.clear();return null;
  }
  return {advance,down,up,rewindHeld,keys,get at(){return at;},get n(){return notes[at];},
    get held(){return held;},get part(){return part;},get carry(){return carry;},get hit(){return hit;},get combo(){return combo;},
    get best(){return best;},get miss(){return miss;}};
}
