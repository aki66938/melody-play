import {LEFT,RIGHT} from '../play/input.js';
import {HIT_NAMES,HIT_COLORS} from '../play/score.js';
import {INK,setupPoster,sceneList} from './poster.js';

export function setupStage(canvas) {
  const ctx=canvas.getContext('2d'),main=ctx,poster=setupPoster(ctx),pal=['#36e28a','#ff7146','#4ab6ff','#c993ff'],GOLD='#ffd84a';
  const tau=Math.PI*2,clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
  let w,h,r,ratio,top,H,mark=INK;
  function resize(){
    w=canvas.clientWidth;h=canvas.clientHeight;ratio=Math.min(2,devicePixelRatio||1);
    if(!w||!h)return;
    canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
    const compact=matchMedia('(max-height:550px) and (min-width:621px)').matches;
    top=compact?29:clamp(h*.20,59,74);H=h-top-(compact?37:53);
    r=clamp(Math.min(w*.038,H*.113),13,32);
    poster.size(w,h,ratio,[top-6,compact?35:51]);
    ctx.setTransform(ratio,0,0,ratio,0,0);paintGlows();cold=true;
  }
  function center(n){return [r+(w-r*2)*n.x,top+r*.49+(H-r*.98)*n.y];}
  function line(x1,y1,x2,y2,width,col){
    ctx.strokeStyle=col;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();
  }
  function circle(x,y,s,col,thick=0,a=0,b=tau){
    ctx.beginPath();ctx.arc(x,y,s,a,b);
    if(thick){ctx.lineWidth=thick;ctx.strokeStyle=col;ctx.stroke();}else{ctx.fillStyle=col;ctx.fill();}
  }
  function arrow(c){
    c.beginPath();c.moveTo(0,-.94);
    for(const [a,b] of [[.86,-.02],[.38,-.02],[.38,.86],[-.38,.86],[-.38,-.02],[-.86,-.02]])c.lineTo(a,b);
    c.closePath();
  }
  // One block arrow for every input: an outline waits, a solid one arrives.
  function icon(k,x,y,size,color,fill='',ctx=main){
    ctx.save();ctx.translate(x,y);ctx.rotate(k*Math.PI/2);ctx.scale(size,size);
    arrow(ctx);
    if(fill){ctx.fillStyle=fill;ctx.fill();}
    ctx.lineWidth=.17;ctx.strokeStyle=color;ctx.stroke();ctx.restore();
  }
  // Arriving arrows are stickers: white edge, black line, flat colour. Painted once per size.
  const GLOW=1.7;let glows=[];
  function paintGlows(){
    const side=Math.ceil(r*GLOW*2*ratio);
    glows=pal.map((col,k)=>{
      const c=document.createElement('canvas');c.width=c.height=side;
      const g=c.getContext('2d'),m=side/ratio/2;g.scale(ratio,ratio);g.lineJoin='round';
      for(const [grow,color] of [[.52,'#fff'],[.32,INK]]){
        g.save();g.translate(m,m);g.rotate(k*Math.PI/2);g.scale(r*.80,r*.80);arrow(g);
        g.lineWidth=grow*1.35;g.strokeStyle=color;g.stroke();g.restore();
      }
      icon(k,m,m,r*.80,col,col,g);
      return c;
    });
  }
  // size: arrow scale, matching icon().
  function glow(k,x,y,size){
    const d=GLOW*2*r*size/(.80*r);
    ctx.drawImage(glows[k],x-d/2,y-d/2,d,d);
  }
  function word(str,x,y,size,col,weight=620){
    ctx.font=weight+' '+size+'px "Segoe UI","Microsoft YaHei",sans-serif';ctx.fillStyle=col;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(str,x,y);
  }
  // A row shares one approach direction and a single, shallow bow. The
  // longitudinal component is linear in audio time, including a hold's tail.
  function path(o,seconds) {
    const {n,x,y,travel}=o;
    const v=clamp(seconds/travel,0,1.18);
    const dir=n.dir,edge=dir>0?h+r:-r;
    const span=Math.min(w,H*3.5);
    const dx=span*[.143,.066,.18][n.arc];
    const bend=span*[-.027,.054,-.042][n.arc];
    const shift=dir*(dx*v+bend*Math.sin(Math.PI*v));
    return [x+shift,y+(edge-y)*v];
  }
  function tracer(o,a,b,thickness,col){
    const count=clamp(Math.ceil(Math.abs(b-a)*35),3,42);
    ctx.beginPath();
    for(let i=0;i<=count;i++){
      const xy=path(o,a+(b-a)*i/count);
      if(i===0)ctx.moveTo(...xy);else ctx.lineTo(...xy);
    }
    ctx.lineWidth=thickness;ctx.strokeStyle=col;ctx.stroke();
  }
  // The arrow says which key. The frame around it says how to play it.
  // Every frame is a closed outline from 12 o'clock, so one timer can run around any of them.
  const FRAMES=(()=>{
    const ring=(n,sx,sy=sx)=>Array.from({length:n+1},(_,i)=>[sx*Math.sin(tau*i/n),-sy*Math.cos(tau*i/n)]);
    const pill=[[0,-.92],[.72,-.92]];
    for(let i=1;i<=14;i++)pill.push([.72+.92*Math.sin(Math.PI*i/14),-.92*Math.cos(Math.PI*i/14)]);
    for(let i=0;i<=14;i++)pill.push([-.72-.92*Math.sin(Math.PI*i/14),.92*Math.cos(Math.PI*i/14)]);
    pill.push([0,-.92]);
    const measure=points=>{
      let sum=0;const at=points.map((p,i)=>i?sum+=Math.hypot(p[0]-points[i-1][0],p[1]-points[i-1][1]):0);
      return {points,at:at.map(v=>v/sum)};
    };
    return {round:measure(ring(40,1)),pill:measure(pill),diamond:measure(ring(4,1.02)),hexagon:measure(ring(6,1.12))};
  })();
  // Traces a frame up to a portion of its length and returns where it stopped.
  function trace(frame,x,y,size,to=1){
    const {points,at}=frame;let end=points[0];
    ctx.beginPath();ctx.moveTo(x+end[0]*size,y+end[1]*size);
    for(let i=1;i<points.length&&at[i-1]<to;i++){
      const a=points[i-1],b=points[i],u=Math.min(1,(to-at[i-1])/(at[i]-at[i-1]));
      end=[a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u];
      ctx.lineTo(x+end[0]*size,y+end[1]*size);
    }
    if(to>=1)ctx.closePath();
    return [x+end[0]*size,y+end[1]*size];
  }
  function stroke(col,width){ctx.strokeStyle=col;ctx.lineWidth=width;ctx.stroke();}
  function dial(frame,x,y,size,progress,col,first){
    const outer=size*1.13,topY=y+frame.points[0][1]*size;
    line(x,topY-size*.24,x,topY+size*.02,2.6,'#fff');
    if(progress<=.001)return;
    const [u,v]=trace(frame,x,y,outer,progress);
    stroke(col,first?3.4:1.8);circle(u,v,first?3.4:2.2,'#fff');
  }
  // Two diamonds are two hands, left one on the left, tied by a beam of light.
  const SPLIT=1.06;
  function beam(n,x,y,strong){
    const a=x-SPLIT*r,b=x+SPLIT*r;
    line(a,y,b,y,r*.52,INK);line(a,y,b,y,r*.16,strong?'#fff':'#ffffffa0');
  }
  function twin(n,x,y,moving,part,progress=0,first=false){
    beam(n,x,y,moving||first);
    for(let i=0;i<2;i++){
      const k=i?n.other??n.k:n.k,u=x+(i?SPLIT:-SPLIT)*r,col=pal[k];
      if(moving){glow(k,u,y,.60*r);continue;}
      const on=part&&part.key===(i?RIGHT[k]:LEFT[k]);
      trace(FRAMES.diamond,u,y,r*1.22);ctx.fillStyle=INK;ctx.fill();
      trace(FRAMES.diamond,u,y,r*.92);
      if(on){ctx.fillStyle=col;ctx.fill();}
      stroke(first?'#fff':'#ffffff80',first?2.6:1.4);
      icon(k,u,y,.45*r,on?INK:col,on?INK:first?col:INK);
      dial(FRAMES.diamond,u,y,r*.92,on?1:progress,col,first);
    }
  }
  function starShape(x,y,size,fill,stroke){
    ctx.beginPath();
    for(let j=0;j<10;j++){
      const a=j*Math.PI/5-Math.PI/2,d=j%2?size*.48:size;
      ctx[j?'lineTo':'moveTo'](x+d*Math.cos(a),y+d*Math.sin(a));
    }
    ctx.closePath();
    ctx.fillStyle=fill;ctx.fill();
    ctx.strokeStyle=stroke;ctx.lineWidth=Math.max(1.25,size*.124);ctx.stroke();
  }
  function starMark(n,x,y,moving,part){
    const twin=n.star==='double';
    ctx.save();
    for(const side of twin?[-1,1]:[0]){
      const u=x+r*side*.70;
      const col=side<0?'#7dfaea':side>0?'#f9b7f5':GOLD;
      if(moving)starShape(u,y,(twin?.63:.793)*r*1.42,INK,'#fff');
      const filled=moving||part&&LEFT.includes(part.key)===(side===-1);
      const size=(twin?.63:.793)*r;
      starShape(u,y,size,filled?col:INK,filled?INK:col);
    }
    ctx.restore();
  }
  function starTarget(o,first,part){
    const {n,x,y,wait,travel}=o,twin=n.star==='double';
    const rx=(twin?1.57:1)*r,ry=(twin?.91:1)*r;
    const progress=1-clamp(wait/travel,0,1),a=-Math.PI/2+tau*progress;
    const rim=(sx,sy,from,to,col,width=0)=>{
      ctx.beginPath();ctx.ellipse(x,y,sx,sy,0,from,to);
      if(width){ctx.strokeStyle=col;ctx.lineWidth=width;ctx.stroke();}
      else{ctx.fillStyle=col;ctx.fill();}
    };
    ctx.save();
    rim(rx*1.26,ry*1.26,0,tau,INK);
    rim(rx,ry,0,tau,first?'#fff':'#ffffff80',first?2.6:1.4);
    if(first||progress){
      rim(rx*1.13,ry*1.13,-Math.PI/2,a,GOLD,3.4);
      line(x,y-ry*1.22,x,y-ry*.96,2.2,'#fff');
      if(progress)circle(x+rx*1.12*Math.cos(a),y+ry*1.12*Math.sin(a),first?3:2,'#fff');
    }
    starMark(n,x,y,false,part);
    if(!n.chainPos){
      const tag=twin?'双星':n.star==='link'?'连星':'单星';
      const fs=clamp(.44*r,10,13),ty=clamp(y-n.dir*(r*1.30+fs*.82),top+fs*.35,top+H-fs*.45);
      ctx.fillStyle=INK;ctx.fillRect(x-fs-5,ty-fs*.81,2*fs+10,fs*1.62);
      word(tag,x,ty,fs,GOLD,760);
    }
    ctx.restore();
  }
  function linkPoint(from,to,u){
    const [x,y]=center(from),[a,b]=center(to);
    return [x+(a-x)*u,y+(b-y)*u+from.dir*r*.52*Math.sin(Math.PI*u)];
  }
  function linkStroke(a,b,start,end,width,col){
    if(start>=end)return;
    ctx.beginPath();ctx.moveTo(...linkPoint(a,b,start));
    for(let i=1;i<=14;i++)ctx.lineTo(...linkPoint(a,b,start+(end-start)*i/14));
    ctx.lineWidth=width;ctx.strokeStyle=col;ctx.stroke();
  }
  function linkLines(notes,g,t,show){
    // Keep a finished segment on screen as a fading trace behind the moving star.
    const last=show.at(-1)?.i??g.at;
    for(let i=Math.max(0,g.at-4);i<notes.length&&i<=last;i++){
      const start=notes[i];if(start.star!=='link'||start.chainPos!==0)continue;
      const end=notes[i+start.chainLength-1];
      if(!end||t>end.t+.38||i>=g.at&&!show.some(o=>o.i===i))continue;
      ctx.save();ctx.globalAlpha=clamp((end.t+.38-t)/.38,0,1);
      for(let j=1;j<start.chainLength;j++){
        const a=notes[i+j-1],b=notes[i+j],u=clamp((t-a.t)/(b.t-a.t),0,1);
        linkStroke(a,b,0,1,8,INK);
        linkStroke(a,b,0,1,3,'#fff');
        if(u>0)linkStroke(a,b,0,u,4,GOLD);
        if(t>b.t&&i+j<g.at)circle(...center(b),r*.17,INK);
      }
      ctx.restore();
    }
  }
  function target(o,first,holding,part){
    if(o.n.star)return starTarget(o,first,part);
    const {n,x,y,wait,travel}=o,col=pal[n.k];
    const pair=n.type==='pair',hold=n.type==='hold';
    const remaining=holding?wait+n.end-n.t:wait;
    const progress=1-clamp(remaining/(holding?n.end-n.t:travel),0,1);
    const c=first?'#fff':'#ffffff80',alpha=ctx.globalAlpha;
    ctx.save();
    if(pair)twin(n,x,y,false,part,progress,first);
    else{
      const frame=hold?FRAMES.pill:n.carryUntil?FRAMES.hexagon:FRAMES.round;
      // Runs use smaller beads that grow brighter toward the last one.
      const heat=n.roll?(n.step+1)/n.roll:0,size=n.roll?r*.84:r,edge=n.carryUntil?GOLD:c;
      trace(frame,x,y,size*(first?1.26:1.2));ctx.fillStyle=INK;ctx.fill();
      trace(frame,x,y,size);
      if(heat){ctx.globalAlpha*=.16+.5*heat;ctx.fillStyle=col;ctx.fill();ctx.globalAlpha=alpha;}
      if(hold){
        // Two grips beside the arrow fill from left to right while the key is down.
        for(const side of [-1,1]){
          const from=x+side*size*1.12-size*.24,full=size*.48,fill=holding?clamp(progress*2-(side>0?1:0),0,1):0;
          for(const dy of [-.2,.2])line(from,y+dy*size,from+full,y+dy*size,size*.17,col+'45');
          if(fill)for(const dy of [-.2,.2])line(from,y+dy*size,from+full*fill,y+dy*size,size*.17,'#fff');
        }
      }
      trace(frame,x,y,size);stroke(edge,first||n.carryUntil?2.6:1.4);
      icon(n.k,x,y,size*(hold?.60:.66),holding||heat?'#fff':col,heat===1?'#fff':holding||heat||first?col:INK);
      if(first||progress>.01)dial(frame,x,y,size,progress,n.carryUntil?GOLD:col,first);
    }
    if(hold||n.carryUntil||pair){
      const tag=n.carryUntil?'留键':pair?'双押':holding?(remaining>.072?'按住':'松开'):n.pickup?'接长按':'长按';
      const size=clamp(r*.46,10,14),bw=Math.max(32,tag.length*size+10);
      const ty=clamp(y+(n.dir===1?-1:1)*(r*(n.carryUntil?1.52:1.31)+size*.74),top+size*.36,top+H-size*.52);
      ctx.fillStyle=n.carryUntil?GOLD:INK;ctx.fillRect(x-bw/2,ty-size*.80,bw,size*1.60);
      word(tag,x,ty,size,n.carryUntil?INK:'#fff',740);
    }
    ctx.restore();
  }
  function flying(o,first,held,focus){
    const {n,x,y,wait,travel}=o,col=n.star?'#ffe499':pal[n.k],hold=n.type==='hold',pair=n.type==='pair';
    const until=wait+n.end-n.t;
    if(wait>travel||until<-.045)return;
    if(n.star==='link'&&n.chainPos){
      if(!first)return;
      const portion=clamp(1-wait/travel,0,1);
      linkStroke(o.from,n,Math.max(0,portion-.36),portion,.32*r,INK);
      starMark(n,...linkPoint(o.from,n,portion),true,null);
      return;
    }
    const head=held?0:Math.max(0,wait),tail=hold?Math.max(head,until):head+Math.min(.15,travel*.16);
    const [u,v]=path(o,head),[tx,ty]=path(o,tail);
    const clarity=Math.hypot(u-focus.x,v-focus.y)/r;
    ctx.save();
    ctx.globalAlpha=first?1:clamp((clarity-1)*.65,.10,.78);
    if(hold){
      tracer(o,head,tail,.66*r,INK);
      tracer(o,head,tail,.41*r,col);
      tracer(o,head,tail,.14*r,'#f6fcffb6');
      for(let d=tail-.20;d>head+.055;d-=.20){
        if(d>travel)continue;
        const [cx,cy]=path(o,d);
        circle(cx,cy,Math.max(1.65,.099*r),'#fff');
      }
      if(until<travel){
        circle(tx,ty,r*.72,INK);circle(tx,ty,r*.58,'#fff',2);
        icon(n.k,tx,ty,r*.36,'#fff');
      }
    }else{
      tracer(o,head,tail,r*.34,mark);
      tracer(o,head,tail,r*.16,col);
    }
    if(n.star)starMark(n,u,v,true,null);
    else if(pair)twin(n,u,v,true);
    else if(!held){
      if(n.carryUntil){trace(FRAMES.hexagon,u,v,r*.94);stroke(GOLD,2);}
      const sc=(n.roll?.86:1)*r*(.73+.075*clamp(wait/travel,0,1));
      glow(n.k,u,v,sc);
    }
    ctx.restore();
  }
  // A hit stamps the poster: a flat ring, flying blocks and a word on a slab.
  function burst(e,t){
    const age=(t-e.t)*(e.n.roll?1.52:1);
    if(age<0||age>.41)return;
    const [x,y]=center(e.n);
    const q=clamp(age/.30,0,1),out=1-(1-q)**3;
    const best=e.quality===0,wide=e.n.type==='pair'?1.3:1,arrowCol=pal[e.n.k];
    ctx.save();ctx.translate(x,y);
    if(e.ok&&q<1){
      const radius=r*(.7+out*(e.quality<2?1.25:.5))*wide;
      if(e.quality<2&&age<.10)circle(0,0,r*1.25*wide,'#fff');
      circle(0,0,radius,mark,Math.max(.6,(1-q)*r*(best?.42:.24)));
      if(e.quality<2)for(let i=0;i<(best?10:6);i++){
        const z=r*(best?.34:.26)*(1-q),d=radius+r*(i%2?.55:.25)*out+z;
        ctx.save();ctx.rotate(i*tau/(best?10:6)+.19);ctx.translate(d,0);
        ctx.fillStyle=INK;ctx.fillRect(-z*.9,-z*.62,z*1.8,z*1.24);
        ctx.fillStyle=i%2?'#fff':arrowCol;ctx.fillRect(-z*.62,-z*.36,z*1.24,z*.72);ctx.restore();
      }
    }
    ctx.globalAlpha=clamp((.41-age)/.10,0,1);
    ctx.translate(0,-out*r*.30);
    const pop=1+.22*Math.max(0,1-age/.09);
    ctx.scale(pop,pop);ctx.rotate(-.07);
    const size=clamp(r*.74,12,23);
    ctx.font='900 '+size+'px "Arial Black","Segoe UI",sans-serif';
    ctx.textAlign='center';ctx.textBaseline='middle';
    const half=ctx.measureText(e.grade).width/2+size*.38,tall=size*(e.detail?2.05:1.36);
    ctx.fillStyle='#fff';ctx.fillRect(-half-2,-size*.70-2,half*2+4,tall+4);
    ctx.fillStyle=INK;ctx.fillRect(-half,-size*.70,half*2,tall);
    ctx.fillStyle=e.col;ctx.fillText(e.grade,0,size*.02);
    if(e.detail)word(e.detail,0,size*.86,clamp(r*.44,10,13),'#fff',700);
    ctx.restore();
  }
  // The first ellipse, gradient or word can stall a browser for 150 ms and delay a hit sound.
  // Draw one of everything while the song waits, underneath the background.
  let cold=true,listed=null,scenes=[];
  function warmUp(){
    const base={t:0,end:.6,x:.5,y:.5,k:0,dir:1,arc:0,type:'tap'};
    for(const extra of [{},{type:'pair'},{type:'pair',other:1},{type:'hold'},{carryUntil:1},{roll:3,step:2},{star:'single'},{star:'double'}]){
      const n={...base,...extra},o={n,x:w/2,y:h/2,wait:.4,travel:1.2,i:0};
      for(const wait of [1.19,.9,.4,.02]){
        o.wait=wait;ctx.globalAlpha=.8;target(o,false,false,null);flying(o,false,false,{x:0,y:0});
        ctx.globalAlpha=1;target(o,true,false,null);flying(o,true,false,o);
      }
    }
    linkStroke(base,{...base,x:.6},0,1,3,'#ffde8e');
    HIT_NAMES.forEach((grade,quality)=>{for(const age of [.02,.05,.08,.12,.2,.3])
      burst({t:0,n:base,grade,quality,ok:quality<4,col:HIT_COLORS[quality],detail:'正中 早晚 0123456789 ms'},age);});
    ctx.globalAlpha=1;
  }
  function draw(state){
    const {t,notes,g,feedback,pre,lead,limit,hot,combo}=state;
    if(!w||!h)return;
    ctx.setTransform(ratio,0,0,ratio,0,0);
    ctx.lineJoin='round';ctx.lineCap='round';
    if(pre){
      if(cold){cold=false;warmUp();for(const on of [true,false])for(const i of [0,1,2])poster.drawScene(i,on,58,.5);}
      poster.drawCover(state.level,state.meta);return;
    }
    if(notes!==listed){listed=notes;scenes=sceneList(notes);}
    const last=feedback.findLast(e=>e.ok),since=last?t-last.t:1;
    mark=hot?'#ffffff':INK;
    poster.drawScene(scenes[Math.min(g.at,notes.length-1)],hot,combo,since<0||since>.22?0:(1-since/.22)**2);
    const show=[],cap=w<520?Math.min(limit,3):limit;
    for(let i=g.at;i<notes.length;i++){
      const n=notes[i],wait=n.t-t;
      // Keep the upcoming cluster in view as a unit. Extra space is limited
      // to this one row, so a fifth note can't bring in a second phrase.
      const chain=n.star==='link'&&n.chainPos&&i-n.chainPos<=g.at;
      if(!chain&&show.length>=cap&&!(n.roll&&(show.length<4||notes[g.at].phrase===n.phrase)))break;
      const opening=i<3&&n.t-notes[0].t<=lead+.65;
      if(wait>lead+.30&&!opening&&!chain)break;
      const [x,y]=center(n);
      if(show.some(o=>Math.hypot(x-o.x,y-o.y)<(n.type!=='tap'||o.n.type!=='tap'?2.95:2.36)*r))break;
      const travel=n.chainPos?n.t-notes[i-1].t:n.roll||i<cap?lead:clamp(n.t-notes[i-cap].end-.13,.39,lead);
      show.push({n,x,y,wait,travel,i,from:notes[i-1]});
    }
    linkLines(notes,g,t,show);
    ctx.setLineDash([2,7]);
    for(let j=1;j<show.length;j++){
      const a=show[j-1],b=show[j];
      if(a.n.phrase!==b.n.phrase||a.n.star||b.n.star)continue;
      if(a.n.roll){
        ctx.setLineDash([]);
        const color=pal[a.n.k];
        line(a.x,a.y,b.x,b.y,5,INK);line(a.x,a.y,b.x,b.y,2.2,color);
        circle((a.x+b.x)*.5,(a.y+b.y)*.5,Math.max(2,r*.1),color);
        ctx.setLineDash([2,7]);
      }else line(a.x,a.y,b.x,b.y,2,mark);
    }
    ctx.setLineDash([]);
    for(let j=show.length-1;j>0;j--){
      ctx.globalAlpha=Math.max(show[j].n.roll?.9:.80,.96-.06*j);
      target(show[j],false,false,null);
    }
    ctx.globalAlpha=1;
    {
      ctx.save();ctx.beginPath();ctx.rect(0,top-6,w,H+10);ctx.clip();
      for(let j=show.length-1;j>0;j--)flying(show[j],false,false,show[0]);
      ctx.restore();
    }
    if(g.carry){
      const {n,key}=g.carry,[x,y]=center(n),portion=clamp((t-n.t)/(n.carryUntil-n.t),0,1);
      trace(FRAMES.hexagon,x,y,r*.84);ctx.fillStyle=INK;ctx.fill();stroke('#ffffff50',2.5);
      // The gold outline runs out as the hold is paid.
      const [u,v]=trace(FRAMES.hexagon,x,y,r*.84,1-portion);stroke(GOLD,3.2);circle(u,v,3,'#fff');
      if(LEFT.includes(key))word(key,x,y,clamp(r*.84,12,21),GOLD,800);else icon(n.k,x,y,r*.42,GOLD,GOLD);
    }
    for(const e of feedback)if(!e.head&&e.n!==g.carry?.n)burst(e,t);
    if(show.length){
      const now=()=>target(show[0],true,!!g.held,g.part);
      if(!g.held)now();
      {
        ctx.save();ctx.beginPath();ctx.rect(0,top-6,w,H+10);ctx.clip();
        flying(show[0],true,!!g.held,show[0]);ctx.restore();
      }
      // While a key is down its ribbon slides in behind the frame, so the arrow stays readable.
      if(g.held)now();
    }
  }
  resize();return {draw,resize,dress:poster.dress};
}
