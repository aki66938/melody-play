import {LEFT,RIGHT} from '../play/input.js';
import {HIT_NAMES,HIT_COLORS} from '../play/score.js';

export function setupStage(canvas) {
  const ctx=canvas.getContext('2d'),main=ctx,bg=document.createElement('canvas'),pal=['#5fe8b4','#ff9566','#62b4ff','#c39bff'];
  const tau=Math.PI*2,clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
  let w,h,r,ratio,top,H;
  function resize(){
    w=canvas.clientWidth;h=canvas.clientHeight;ratio=Math.min(2,devicePixelRatio||1);
    if(!w||!h)return;
    canvas.width=bg.width=Math.round(w*ratio);canvas.height=bg.height=Math.round(h*ratio);
    const compact=matchMedia('(max-height:550px) and (min-width:621px)').matches;
    top=compact?29:clamp(h*.20,59,74);H=h-top-(compact?37:53);
    r=clamp(Math.min(w*.038,H*.113),13,32);
    const c=bg.getContext('2d');c.scale(ratio,ratio);
    let g=c.createLinearGradient(0,0,0,h);
    g.addColorStop(0,'#131831');g.addColorStop(.6,'#273467');g.addColorStop(.86,'#5a4986');g.addColorStop(1,'#151830');
    c.fillStyle=g;c.fillRect(0,0,w,h);
    let seed=81;const random=()=>{seed=seed*16807%2147483647;return seed/2147483647;};
    for(let i=0;i<w/3;i++){let x=random()*w,y=random()*h*.76,s=random()*1.8;c.fillStyle='rgba(200,238,255,'+(.18+random()*.4)+')';c.fillRect(x,y,s,s);}
    const cx=w*.52,cy=h*.65,rad=Math.min(w*.145,h*.28);
    g=c.createRadialGradient(cx,cy,0,cx,cy,rad*2.3);
    g.addColorStop(0,'#ea94f45c');g.addColorStop(1,'#ea94f400');c.fillStyle=g;c.fillRect(0,0,w,h);
    c.save();c.beginPath();c.arc(cx,cy,rad,0,tau);c.clip();
    g=c.createLinearGradient(0,cy-rad,0,cy+rad);g.addColorStop(0,'#ffbaac8a');g.addColorStop(.56,'#ef99dc42');g.addColorStop(1,'#ac8df412');c.fillStyle=g;
    for(let i=-rad;i<=rad;i+=6)c.fillRect(cx-rad,cy+i,2*rad,i<-.26*rad?6.1:4.4-i/rad*2);
    c.restore();
    for(let lay=0;lay<4;lay++){
      const y=h*(.66+lay*.077);
      c.fillStyle=['#484078','#373665','#25294e','#161c38'][lay];c.beginPath();c.moveTo(0,h);
      for(let u=-.02;u<=1.05;u+=.012+random()*.035){
        const xx=w*u,yy=y+h*(.08*Math.cos((u-.5)*7)+.03*Math.sin(u*31+lay*4)+random()*.065);
        c.lineTo(xx,yy);
      }
      c.lineTo(w,h);c.closePath();c.fill();
    }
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
  // One block arrow for every input: an outline waits, a solid one arrives.
  function icon(k,x,y,size,color,fill='',ctx=main){
    ctx.save();ctx.translate(x,y);ctx.rotate(k*Math.PI/2);ctx.scale(size,size);
    ctx.beginPath();ctx.moveTo(0,-.94);
    for(const [a,b] of [[.86,-.02],[.38,-.02],[.38,.86],[-.38,.86],[-.38,-.02],[-.86,-.02]])ctx.lineTo(a,b);
    ctx.closePath();
    if(fill){ctx.fillStyle=fill;ctx.fill();}
    ctx.lineWidth=.17;ctx.strokeStyle=color;ctx.stroke();ctx.restore();
  }
  // Arriving arrows glow. Blur is slow to draw live, so each one is painted once per size.
  const GLOW=1.7;let glows=[];
  function paintGlows(){
    const side=Math.ceil(r*GLOW*2*ratio);
    glows=pal.map((col,k)=>{
      const c=document.createElement('canvas');c.width=c.height=side;
      const g=c.getContext('2d');g.scale(ratio,ratio);g.lineJoin='round';
      const m=side/ratio/2;
      g.shadowColor=col;g.shadowBlur=11*ratio;icon(k,m,m,r*.86,'#0c1139','#0c1139',g);
      g.shadowBlur=0;icon(k,m,m,r*.80,'#fff',col,g);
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
  // Two arrows are two hands, left one on the left.
  const TWIN=.88;
  function twin(n,x,y,moving,part){
    const s=r*TWIN,gap=.865*s;
    if(!moving)line(x-gap,y,x+gap,y,.5*s,'#edf3ff');
    for(let i=0;i<2;i++){
      const k=i?n.other??n.k:n.k,u=x+(i?gap:-gap),col=pal[k];
      const on=part&&part.key===(i?RIGHT[k]:LEFT[k]);
      if(!moving){
        circle(u,y,.79*s,'#10162f');
        circle(u,y,.77*s,col,2);
        icon(k,u,y,.56*s,on?'#fff':col,on?col:col+'2e');
      }else glow(k,u,y,.66*s);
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
      const col=side<0?'#7dfaea':side>0?'#f9b7f5':'#ffdb78';
      const filled=moving||part&&LEFT.includes(part.key)===(side===-1);
      if(filled){ctx.shadowColor=col;ctx.shadowBlur=13;}
      const size=(twin?.63:.793)*r;
      starShape(u,y,size,filled?col:'#242040',filled?'#ffffef':col);
      if(filled){
        ctx.shadowBlur=0;
        starShape(u,y,size*.47,'#fffde9','#fffde9');
      }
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
    if(first){ctx.shadowColor='#ffb56a';ctx.shadowBlur=9;}
    rim(rx,ry,0,tau,'#191630f5');ctx.shadowBlur=0;
    rim(rx,ry,0,tau,first?'#ffdb83':'#ffe8ad',first?2.2:1.2);
    if(first||progress){
      rim(rx*1.12,ry*1.12,-Math.PI/2,a,'#fff1a8',2.5);
      line(x,y-ry*1.22,x,y-ry*.96,2.2,'#fff');
      if(progress)circle(x+rx*1.12*Math.cos(a),y+ry*1.12*Math.sin(a),first?3:2,'#fff');
    }
    starMark(n,x,y,false,part);
    if(!n.chainPos){
      const tag=twin?'双星':n.star==='link'?'连星':'单星';
      const fs=clamp(.44*r,10,13),ty=clamp(y-n.dir*(r*1.30+fs*.82),top+fs*.35,top+H-fs*.45);
      ctx.fillStyle='#1c1631';ctx.beginPath();ctx.roundRect(x-fs-5,ty-fs*.81,2*fs+10,fs*1.62,5);ctx.fill();
      word(tag,x,ty,fs,'#ffecad',760);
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
        linkStroke(a,b,0,1,5,'#1b173dba');
        linkStroke(a,b,0,1,2.7,'#dfbbfbbe');
        if(u>0)linkStroke(a,b,0,u,3.3,'#ffde8e');
        if(t>b.t&&i+j<g.at)circle(...center(b),r*.14,'#ffeab5');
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
    const a=-Math.PI/2+tau*progress;
    const c=first?col:'#cbd6f3';
    ctx.save();
    if(pair){
      // One shared timer runs around both arrows.
      const rx=r*1.84*TWIN,ry=r*1.11*TWIN;
      const rim=(to,colour,size)=>{
        ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,-Math.PI/2,to);
        ctx.strokeStyle=colour;ctx.lineWidth=size;ctx.stroke();
      };
      rim(1.5*Math.PI,'#b9c9eeaa',first?2.3:1.3);
      ctx.fillStyle='#0e152eee';ctx.fill();
      if(progress>.001){
        const strip=ctx.createLinearGradient(x-rx,y,x+rx,y);
        strip.addColorStop(0,col);strip.addColorStop(.5,'#fff5c5');strip.addColorStop(1,pal[n.other??n.k]);
        rim(a,strip,first?3.1:1.8);
        circle(x+rx*Math.cos(a),y+ry*Math.sin(a),first?3.5:2.3,'#fff');
      }
      line(x,y-ry-3,x,y-ry+3,2.5,'#fff');
      twin(n,x,y,false,part);
    }else{
      if(first){
        circle(x,y,r*1.29,col+'20');
        ctx.shadowColor=col;ctx.shadowBlur=holding||part?18:7;
      }
      const face=ctx.createRadialGradient(x,y-r*.34,r*.09,x,y,r);
      face.addColorStop(0,first?'#2b3658':'#202945');face.addColorStop(1,'#090f27');
      circle(x,y,r,face);
      circle(x,y,r,c,first?2.3:1.3);
      ctx.shadowBlur=0;
      circle(x,y,r*.88,col+'38',1.3,3.62,5.82);
      if(first&&r>17){
        for(let j=0;j<4;j++){
          const u=.25*Math.PI+j*.5*Math.PI;
          circle(x,y,r*1.235,col+'ba',2.3,u-.105,u+.105);
        }
      }
      if(holding||part){
        circle(x,y,r*.90,col+'4b');
        circle(x,y,1.19*r,col,2);
      }
      icon(n.k,x,y,r*.66,holding?'#fff':col,holding?col:col+'2e');
      if(n.carryUntil)circle(x,y,r*1.23,'#ffdb76',2.5);
      // The rim fills clockwise and closes at 12 o'clock on the beat.
      if(first||progress>.01){
        if(progress>.001)circle(x,y,1.105*r,col,first?3.4:1.8,-Math.PI/2,a);
        line(x,y-r*1.22,x,y-r*.96,2.6,'#f9ffff');
        if(progress>.002||holding)circle(x+Math.cos(a)*r*1.10,y+Math.sin(a)*r*1.10,first?3.4:2.2,'#fff');
      }
    }
    if(hold||n.carryUntil||pair){
      const tag=n.carryUntil?'留键':pair?'双押':holding?(remaining>.072?'按住':'松开'):n.pickup?'接长按':'长按';
      const size=clamp(r*.46,10,14),bw=Math.max(32,tag.length*size+10);
      const ty=clamp(y+(n.dir===1?-1:1)*(r*1.31+size*.74),top+size*.36,top+H-size*.52);
      ctx.fillStyle=n.carryUntil?'#ffda7c':'#0d132e';ctx.beginPath();ctx.roundRect(x-bw/2,ty-size*.80,bw,size*1.60,4);ctx.fill();
      word(tag,x,ty,size,n.carryUntil?'#272036':pair?'#fff':col,740);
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
      linkStroke(o.from,n,Math.max(0,portion-.36),portion,.32*r,'#ffdfa353');
      starMark(n,...linkPoint(o.from,n,portion),true,null);
      return;
    }
    const head=held?0:Math.max(0,wait),tail=hold?Math.max(head,until):head+Math.min(.15,travel*.16);
    const [u,v]=path(o,head),[tx,ty]=path(o,tail);
    const clarity=Math.hypot(u-focus.x,v-focus.y)/r;
    ctx.save();
    ctx.globalAlpha=first?1:clamp((clarity-1)*.65,.10,.78);
    if(hold){
      tracer(o,head,tail,.58*r,'#0a102b');
      tracer(o,head,tail,.41*r,col);
      tracer(o,head,tail,.14*r,'#f6fcffb6');
      for(let d=tail-.20;d>head+.055;d-=.20){
        if(d>travel)continue;
        const [cx,cy]=path(o,d);
        circle(cx,cy,Math.max(1.65,.099*r),'#fff');
      }
      if(until<travel){
        circle(tx,ty,r*.64,'#12152f');
        circle(tx,ty,r*.62,col,3);circle(tx,ty,r*.47,'#fff',1.4);
        icon(n.k,tx,ty,r*.36,'#fff');
      }
    }else{
      tracer(o,head,tail,r*.45,col+'30');
      tracer(o,head,head+(tail-head)*.76,r*.22,col+'62');
      tracer(o,head,head+(tail-head)*.5,r*.08,'#fafcffd9');
    }
    if(n.star)starMark(n,u,v,true,null);
    else if(pair)twin(n,u,v,true);
    else if(!held){
      const sc=r*(.73+.075*clamp(wait/travel,0,1));
      glow(n.k,u,v,sc);
    }
    ctx.restore();
  }
  function burst(e,t){
    const age=(t-e.t)*(e.n.roll?1.52:1);
    if(age<0||age>.41)return;
    const [x,y]=center(e.n);
    const q=clamp(age/.30,0,1),out=1-(1-q)**3;
    const gold=e.quality===0,col=e.col;
    const wide=e.n.type==='pair'?1.3:1;
    ctx.save();ctx.translate(x,y);
    if(e.ok&&e.quality>=2&&q<1){
      ctx.globalAlpha=.77*(1-q);circle(0,0,r*(.93+.29*out),col,2.4);
    }else if(e.ok&&q<1){
      ctx.globalAlpha=(1-q)**1.25;
      const radius=r*(.64+out*1.08)*wide;
      circle(0,0,radius,col+'21');
      circle(0,0,radius,col,Math.max(.6,(1-q)*4.1));
      for(let j=0;j<4;j++){
        const a=j*tau/4+out*.38;
        circle(0,0,radius*1.18,j%2?col:'#fff',2.25,a+.08,a+1.09);
      }
      if(age<.095){
        const f=1-age/.095;
        ctx.globalAlpha=.78*f;circle(0,0,r*1.12,'#fff');
        ctx.globalAlpha=(1-q)**1.25;
      }
      for(let i=0;i<(gold?12:8);i++){
        const a=i*tau/(gold?12:8)+.19;
        const d=r*(.66+out*(i%2?1.47:1.03))*wide;
        ctx.save();ctx.rotate(a);ctx.translate(d,0);
        const z=Math.max(1,r*.13*(1-q));
        ctx.fillStyle=i%3===0?'#fff':i%3===1?col:pal[e.n.k];
        ctx.beginPath();ctx.moveTo(-z*2.3,0);ctx.lineTo(0,z);ctx.lineTo(z*2.3,0);ctx.lineTo(0,-z);ctx.fill();ctx.restore();
      }
    }
    ctx.globalAlpha=clamp((.41-age)/.15,0,1);
    ctx.translate(0,-out*r*.36);
    const pop=.88+.26*Math.sin(Math.min(1,age/.105)*Math.PI)+.12*out;
    ctx.scale(pop,pop);ctx.transform(1,0,-.13,1,0,0);
    const size=clamp(r*.72,12,22);
    ctx.font='900 '+size+'px "Arial Black","Segoe UI",sans-serif';
    ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.lineWidth=Math.max(3,size*.22);ctx.strokeStyle='#0e1231';ctx.strokeText(e.grade,0,0);
    const g=ctx.createLinearGradient(0,-size*.48,0,size*.55);
    g.addColorStop(0,'#fff');g.addColorStop(.47,gold?'#fff9af':col);g.addColorStop(1,gold?'#ffab24':col);
    ctx.fillStyle=g;ctx.fillText(e.grade,0,0);
    if(e.detail){
      const a=clamp(r*.46,10,13);
      ctx.font='bold '+a+'px "Segoe UI","Microsoft YaHei",sans-serif';
      ctx.lineWidth=3;ctx.strokeText(e.detail,0,size*.87);
      ctx.fillStyle=col;ctx.fillText(e.detail,0,size*.87);
    }
    ctx.restore();
  }
  // The first ellipse, gradient or word can stall a browser for 150 ms and delay a hit sound.
  // Draw one of everything while the song waits, underneath the background.
  let cold=true;
  function warmUp(){
    const base={t:0,end:.6,x:.5,y:.5,k:0,dir:1,arc:0,type:'tap'};
    for(const extra of [{},{type:'pair'},{type:'pair',other:1},{type:'hold'},{carryUntil:1},{star:'single'},{star:'double'}]){
      const n={...base,...extra},o={n,x:w/2,y:h/2,wait:.4,travel:1.2,i:0};
      for(const wait of [1.19,.9,.4,.02]){
        o.wait=wait;ctx.globalAlpha=.8;target(o,false,false,null);flying(o,false,false,{x:0,y:0});
        ctx.globalAlpha=1;target(o,true,false,null);flying(o,true,false,o);
      }
    }
    linkStroke(base,{...base,x:.6},0,1,3,'#ffde8e');
    HIT_NAMES.forEach((grade,quality)=>{for(const age of [.02,.05,.08,.12,.2,.3])
      burst({t:0,n:base,grade,quality,ok:quality<4,col:HIT_COLORS[quality],detail:'正中 早晚 0123456789 ms'},age);});
    ctx.globalAlpha=1;ctx.shadowBlur=0;
  }
  function draw(state){
    const {t,notes,g,feedback,pre,lead,limit}=state;
    if(!w||!h)return;
    ctx.setTransform(ratio,0,0,ratio,0,0);
    ctx.lineJoin='round';ctx.lineCap='round';
    if(cold&&pre){
      cold=false;warmUp();
      // Two halves, because one full cover lets the browser skip what lies beneath.
      const cut=bg.height>>1,mid=cut/ratio;
      ctx.drawImage(bg,0,0,bg.width,cut,0,0,w,mid);ctx.drawImage(bg,0,cut,bg.width,bg.height-cut,0,mid,w,h-mid);
    }else ctx.drawImage(bg,0,0,w,h);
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
      if(show.some(o=>Math.hypot(x-o.x,y-o.y)<(n.type==='pair'||o.n.type==='pair'?2.72:2.28)*r))break;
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
        line(a.x,a.y,b.x,b.y,2.2,color+'94');
        circle((a.x+b.x)*.5,(a.y+b.y)*.5,Math.max(2,r*.1),color);
        ctx.setLineDash([2,7]);
      }else line(a.x,a.y,b.x,b.y,1.6,'#d8e8ff75');
    }
    ctx.setLineDash([]);
    for(let j=show.length-1;j>0;j--){
      ctx.globalAlpha=Math.max(.52,.94-.11*j);
      target(show[j],false,false,null);
    }
    ctx.globalAlpha=1;
    if(!pre){
      ctx.save();ctx.beginPath();ctx.rect(0,top-6,w,H+10);ctx.clip();
      for(let j=show.length-1;j>0;j--)flying(show[j],false,false,show[0]);
      ctx.restore();
    }
    if(g.carry){
      const {n,key}=g.carry,[x,y]=center(n),portion=clamp((t-n.t)/(n.carryUntil-n.t),0,1);
      circle(x,y,r*.84,'#19172f');circle(x,y,r*.80,'#f5ce794f',2.5);
      circle(x,y,r*.80,'#ffda7d',3,-Math.PI/2,-Math.PI/2+tau*portion);
      word(key,x,y,clamp(r*.84,12,21),'#ffdc8a',800);
    }
    for(const e of feedback)if(!e.head&&e.n!==g.carry?.n)burst(e,t);
    if(show.length){
      target(show[0],true,!!g.held,g.part);
      if(!pre){
        ctx.save();ctx.beginPath();ctx.rect(0,top-6,w,H+10);ctx.clip();
        flying(show[0],true,!!g.held,show[0]);ctx.restore();
      }
    }
  }
  resize();return {draw,resize};
}
