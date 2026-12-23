// What the illustrated looks share: note surfaces, sprites, wakes and the hit word.
// A look adds its scenery, its trail and its sparks.
import {setFont,fit,heavy} from './look-poster.js';

export function rand(a,b=0){const v=Math.sin(a*127.1+b*311.7+1.3)*43758.5453;return v-Math.floor(v);}
export function makeLook(brush,cfg){
  const {ctx,line,circle,arrow,icon,word,trace,stroke,starShape,linkStroke,clamp,tau}=brush;
  const {pal,gold,ink,light}=cfg,calm=matchMedia('(prefers-reduced-motion:reduce)');
  const z={w:0,h:0,r:1,ratio:1},sheet=document.createElement('canvas'),scenes=[document.createElement('canvas'),document.createElement('canvas')];
  let title='',sheetKey='',sprites=new Map();
  function canvasFor(target){
    target.width=Math.round(z.w*z.ratio);target.height=Math.round(z.h*z.ratio);
    const c=target.getContext('2d');c.setTransform(z.ratio,0,0,z.ratio,0,0);c.lineCap=c.lineJoin='round';return c;
  }
  function size(next){
    Object.assign(z,next);sheetKey='';sprites=new Map();
    scenes.forEach((s,hot)=>cfg.scenery(canvasFor(s),z,!!hot));
  }
  function dress(song){
    title=song.title;sheetKey='';
    for(const name of ['--main','--hot'])document.documentElement.style.removeProperty(name);
  }
  // Small pictures are painted once and stamped, because live blur and curves are slow.
  function stamp(name,x,y,d,turn,paint){
    let s=sprites.get(name);
    if(!s){
      const px=Math.min(1400,Math.max(2,Math.ceil(d*z.ratio)));s=document.createElement('canvas');s.width=s.height=px;
      const c=s.getContext('2d');c.scale(px/2,px/2);c.translate(1,1);c.lineCap=c.lineJoin='round';paint(c);sprites.set(name,s);
    }
    ctx.save();ctx.translate(x,y);if(turn)ctx.rotate(turn);ctx.drawImage(s,-d/2,-d/2,d,d);ctx.restore();
  }
  // Marks a note leaves in the air. They stay where they were dropped while the note moves on.
  function wake(o,head,length,gap,path,drop){
    const end=Math.min(head+length,o.travel*1.12);
    for(let i=Math.floor(end/gap);i*gap>head;i--){const [x,y]=path(o,i*gap);drop(x,y,(i*gap-head)/length,i+o.i*31);}
  }
  // A strip along the flight. width and side take 0 at the note and 1 at the far end.
  function strip(o,head,length,path,width,col,side=()=>0){
    const end=Math.min(head+length,o.travel*1.14),n=14,left=[],right=[];
    if(end<=head)return;
    for(let i=0;i<=n;i++){
      const s=head+(end-head)*i/n,[x,y]=path(o,s),[a,b]=path(o,s+.012),len=Math.hypot(a-x,b-y)||1;
      const nx=-(b-y)/len,ny=(a-x)/len,u=(s-head)/length,off=side(u,s),half=width(u)/2;
      left.push([x+nx*(off+half),y+ny*(off+half)]);right.push([x+nx*(off-half),y+ny*(off-half)]);
    }
    ctx.beginPath();left.concat(right.reverse()).forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));
    ctx.closePath();ctx.fillStyle=col;ctx.fill();
  }
  const tools={...brush,z,stamp,wake,strip};
  const art=cfg.art(tools);
  function paintCover(level,meta){
    const c=canvasFor(sheet),{ratio}=z,{w,h}=z.box,m=Math.max(16,w*.05),small=Math.max(12,Math.min(20,h*.045)),T=cfg.title;
    c.drawImage(scenes[0],0,0,z.w,z.h);art.cover?.(c);c.translate(z.box.x,z.box.y);
    c.textAlign=T.align;c.textBaseline='alphabetic';
    const box=fit(c,title,w-m*2,h*.50,Math.min(h*.32,w*.18));setFont(c,box.size);
    const x=T.align==='left'?m:w/2,first=h*(T.y||.45)-(box.lines.length-1)*box.size*.54;
    c.save();c.translate(x,first);c.rotate(T.tilt||0);
    const at=i=>box.size*(.36+1.08*i);
    if(T.glow){c.shadowColor=T.glow;c.shadowBlur=26*ratio;c.fillStyle=c.strokeStyle=T.fill;box.lines.forEach((s,i)=>heavy(c,s,0,at(i),box.size));c.shadowBlur=0;}
    if(T.edge){c.strokeStyle=T.edge;c.lineWidth=box.size*.20;c.lineJoin='round';box.lines.forEach((s,i)=>c.strokeText(s,0,at(i)));}
    c.fillStyle=c.strokeStyle=T.fill;box.lines.forEach((s,i)=>heavy(c,s,0,at(i),box.size));c.restore();
    setFont(c,small);c.fillStyle=T.small||T.fill;
    if(T.edge){c.strokeStyle=T.edge;c.lineWidth=small*.32;c.strokeText((level?level+' · ':'')+meta,x,h-m*.6-small*.4);}
    c.fillText((level?level+' · ':'')+meta,x,h-m*.6-small*.4);
  }
  function cover(level,meta){
    const key=level+'/'+meta;
    if(key!==sheetKey){sheetKey=key;paintCover(level,meta);}
    ctx.drawImage(sheet,0,0,z.w,z.h);
  }
  function scene(state,beat){
    ctx.drawImage(scenes[state.hot?1:0],0,0,z.w,z.h);
    ctx.save();art.live(calm.matches?0:state.t,calm.matches?0:beat,!!state.hot,state.g?.at||0);ctx.restore();
  }
  function backdrop(state){
    const last=state.feedback.findLast(e=>e.ok),since=last?state.t-last.t:1;
    scene(state,since<0||since>.25?0:(1-since/.25)**2);
  }
  function warm(paint){for(const hot of [true,false])paint(()=>scene({t:1,hot},.5));}
  function burst(x,y,e,t){
    const age=(t-e.t)*(e.n.roll?1.52:1);
    if(age<0||age>.41)return;
    const {r}=z,q=clamp(age/.34,0,1),out=1-(1-q)**3;
    ctx.save();ctx.translate(x,y);
    if(e.ok&&q<1){
      ctx.save();
      if(e.quality<2)art.sparks({q,out,age,best:e.quality===0,wide:e.n.type==='pair'?1.3:1,col:pal[e.n.k],seed:Math.round(e.n.t*50)});
      else{ctx.globalAlpha=.8*(1-q);circle(0,0,r*(.93+.3*out),light?ink:e.col,2.4);}
      ctx.restore();
    }
    ctx.globalAlpha=clamp((.41-age)/.12,0,1);
    ctx.translate(0,-out*r*.34);
    const pop=1+.22*Math.max(0,1-age/.09);ctx.scale(pop,pop);
    const s=clamp(r*.74,12,23);
    ctx.font='900 '+s+'px "Arial Black","Segoe UI",sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
    if(light){ctx.lineWidth=s*.52;ctx.strokeStyle='#fff';ctx.strokeText(e.grade,0,0);}
    ctx.lineWidth=s*.30;ctx.strokeStyle=ink;ctx.strokeText(e.grade,0,0);ctx.fillStyle=e.col;ctx.fillText(e.grade,0,0);
    if(e.detail){
      const a=clamp(r*.44,10,13);ctx.font='700 '+a+'px "Segoe UI","Microsoft YaHei",sans-serif';
      ctx.lineWidth=4;ctx.strokeText(e.detail,0,s*.92);ctx.fillStyle='#fff';ctx.fillText(e.detail,0,s*.92);
    }
    ctx.restore();
  }
  const rimmed=(frame,x,y,s)=>{if(light){trace(frame,x,y,s*1.10);ctx.fillStyle='#fff';ctx.fill();}trace(frame,x,y,s);ctx.fillStyle=ink;ctx.fill();};
  return {pal,gold,ink,size,dress,cover,backdrop,warm,burst,
    strong:2.6,thin:1.4,starTimer:gold,starTag:gold,linkDot:gold,linkTrail:gold+'66',pathWidth:2,pathColor:()=>cfg.path,
    edge:(col,first)=>first?'#fff':'#ffffff8c',waiting:(col,first)=>first?col:ink,
    tag:keep=>keep?ink:'#fff',fade:(j,roll)=>Math.max(roll?.9:.74,.96-.07*j),
    arrow(g,k,m,col){
      if(cfg.glow){g.shadowColor=col;g.shadowBlur=11*z.ratio;icon(k,m,m,z.r*.84,ink,ink,g);g.shadowBlur=0;icon(k,m,m,z.r*.80,'#fff',col,g);return;}
      for(const [grow,color] of [[.66,'#fff'],[.40,ink]]){
        g.save();g.translate(m,m);g.rotate(k*Math.PI/2);g.scale(z.r*.80,z.r*.80);arrow(g);
        g.lineWidth=grow;g.strokeStyle=color;g.stroke();g.restore();
      }
      icon(k,m,m,z.r*.80,col,col,g);
    },
    beam(a,b,y,k,strong){if(light)line(a,y,b,y,z.r*.66,'#fff');line(a,y,b,y,z.r*.50,ink);line(a,y,b,y,z.r*.15,strong?'#fff':'#ffffffa0');},
    diamond(frame,x,y,k,on,first){
      rimmed(frame,x,y,z.r*1.12);trace(frame,x,y,z.r*.92);
      if(on){ctx.fillStyle=pal[k];ctx.fill();}
      stroke(first?'#fff':'#ffffff8c',first?2.6:1.4);
      icon(k,x,y,.45*z.r,on?ink:pal[k],on?ink:first?pal[k]:ink);
    },
    star(x,y,s,col,filled,moving){
      if(moving)starShape(x,y,s*1.42,ink,'#fff');
      starShape(x,y,s,filled?col:ink,filled?'#fff':col);
    },
    starRing(rim,rx,ry,first){if(light)rim(rx*1.32,ry*1.32,0,tau,'#fff');rim(rx*1.22,ry*1.22,0,tau,ink);rim(rx,ry,0,tau,first?'#fff':'#ffffff8c',first?2.6:1.4);},
    face(frame,x,y,s,col,first){rimmed(frame,x,y,s*(first?1.22:1.16));},
    plate(x,y,width,height,keep){ctx.fillStyle=keep?gold:ink;ctx.beginPath();ctx.roundRect(x-width/2,y-height/2,width,height,cfg.corner??height/2);ctx.fill();},
    link(a,b,u){if(light)linkStroke(a,b,0,1,10,'#fff');linkStroke(a,b,0,1,7,ink);linkStroke(a,b,0,1,2.6,'#fff');if(u>0)linkStroke(a,b,0,u,3.6,gold);},
    runLine(a,b,col){line(a.x,a.y,b.x,b.y,5,ink);line(a.x,a.y,b.x,b.y,2.2,col);},
    holdBack(tracer,o,head,tail){if(light)tracer(o,head,tail,.80*z.r,'#fff');tracer(o,head,tail,.62*z.r,ink);},
    holdEnd(x,y,col){circle(x,y,z.r*.70,ink);circle(x,y,z.r*.58,col,3);circle(x,y,z.r*.46,'#fff',1.4);},
    trail:art.trail
  };
}
