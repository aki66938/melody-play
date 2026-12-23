// The poster look: flat colour, one big shape, one big word, notes as stickers.
// Every song title picks its own colours, so an imported song needs no artwork.
const INK='#111111';
// ground, pop. Both stay light enough for black type.
const THEMES=[['#ff5f3f','#ffe04a'],['#ffd21f','#ff7fb2'],['#55bcff','#fff04f'],['#ff9ccb','#7fe3ff'],
  ['#35d9a0','#ff8f5a'],['#b7a1ff','#d9ff4d'],['#f4eee1','#ff6242'],['#c8f23c','#ff93d2']];
const FONT='"Arial Black","Segoe UI Black","Noto Sans SC","Source Han Sans SC","PingFang SC","Microsoft YaHei",sans-serif';
const tau=Math.PI*2;

function themeOf(song){
  if(song.theme!=null)return THEMES[song.theme%THEMES.length];
  let id=2166136261;
  for(const c of song.title)id=Math.imul(id^c.codePointAt(0),16777619);
  return THEMES[(id>>>0)%THEMES.length];
}
// Chinese system fonts stop at bold. A stroke in the same colour makes them poster weight.
export function heavy(c,text,x,y,size){
  c.lineWidth=size*.035;c.lineJoin='round';c.strokeText(text,x,y);c.fillText(text,x,y);
}
export const setFont=(c,size)=>{c.font='900 '+size+'px '+FONT;};
// Words stay whole when they fit. Chinese and Japanese may break anywhere.
function wrap(c,text,width){
  const lines=[];let line='';
  for(const bit of text.match(/[\x21-\u024f]+\s*|\s+|[^\x21-\u024f\s]/gu)||[]){
    if(line&&c.measureText((line+bit).trimEnd()).width>width){lines.push(line.trimEnd());line='';}
    line+=bit;
    while(c.measureText(line.trimEnd()).width>width&&[...line].length>1){
      const all=[...line];let n=all.length-1;
      while(n>1&&c.measureText(all.slice(0,n).join('')).width>width)n--;
      lines.push(all.slice(0,n).join(''));line=all.slice(n).join('');
    }
  }
  if(line.trim())lines.push(line.trimEnd());
  return lines;
}
export function fit(c,text,width,height,largest){
  for(let size=largest;;size*=.93){
    setFont(c,size);const lines=wrap(c,text,width);
    if(size>=16&&(lines.length*size*1.08>height||lines.length>4))continue;
    // Even out the lines, so one character is never left alone on the last.
    let best=lines;
    for(let part=.95;part>.4&&lines.length>1;part-=.05){
      const next=wrap(c,text,width*part);
      if(next.length>lines.length)break;
      best=next;
    }
    return {size,lines:best.slice(0,4)};
  }
}
export function posterLook({ctx,circle,line,arrow,icon,word,trace,stroke,starShape,linkStroke,clamp}){
  const pal=['#c993ff','#4ab6ff','#ff7146','#36e28a'],gold='#ffd84a';
  let w=0,h=0,r=1,ratio=1,mark=INK,listed=null,plan=[],ground=THEMES[0][0],pop=THEMES[0][1],title='';
  const sheet=document.createElement('canvas'),count=document.createElement('canvas');
  let coverKey='',countKey='',box={x:0,y:0,w:0,h:0};
  const calm=matchMedia('(prefers-reduced-motion:reduce)');
  // Three layouts. `beat` runs from 1 to 0 after each hit and pushes the shape.
  const scenes=[
    (c,beat)=>{
      const R=Math.min(w*.30,h*.44)*(1+.07*beat);
      c.beginPath();c.arc(w*.66,h*.55,R,0,tau);c.fill();
    },
    (c,beat)=>{
      const half=w*(.13+.018*beat),lean=h*.42,x=w*.40;
      c.beginPath();c.moveTo(x-half+lean/2,0);c.lineTo(x+half+lean/2,0);c.lineTo(x+half-lean/2,h);c.lineTo(x-half-lean/2,h);c.fill();
    },
    (c,beat)=>{
      const n=7,gap=w/n;
      for(let i=0;i<n;i++){
        const y=h*(.20+.09*((i*5)%n)+(i%2?.03:-.05)*beat);
        c.fillRect(i*gap,y,gap*.62,h-y);
      }
    }
  ];
  function size(z){({w,h,r,ratio,box}=z);coverKey=countKey='';}
  function dress(song){
    [ground,pop]=themeOf(song);title=song.title;coverKey=countKey='';
    const root=document.documentElement.style;
    root.setProperty('--main',ground);root.setProperty('--hot',pop);
  }
  function canvasFor(target){
    target.width=Math.round(w*ratio);target.height=Math.round(h*ratio);
    const c=target.getContext('2d');c.setTransform(ratio,0,0,ratio,0,0);return c;
  }
  // Before the first beat the stage is simply the poster of the song.
  function paintCover(level,meta){
    const c=canvasFor(sheet);
    c.fillStyle=ground;c.fillRect(0,0,w,h);
    c.fillStyle=pop;c.beginPath();c.arc(w*.80,h*.62,Math.min(w*.42,h*.62),0,tau);c.fill();
    c.translate(box.x,box.y);coverText(c,level,meta,box.w,box.h);
  }
  function coverText(c,level,meta,w,h){
    const m=Math.max(14,w*.035);
    c.fillStyle=c.strokeStyle=INK;c.textBaseline='alphabetic';c.textAlign='left';
    const small=Math.max(11,Math.min(20,h*.045));
    // A title of up to four characters stays on one line.
    const few=[...title].length,largest=Math.min(h*.56,w*.40,few<=4?(w-m*2)/few*.97:Infinity);
    const type=fit(c,title,w-m*2,h*.62,largest);
    setFont(c,type.size);
    type.lines.forEach((line,i)=>heavy(c,line,m-type.size*.03,m+type.size*(.90+1.08*i),type.size));
    c.fillRect(m,h-m-small*2.35,w-m*2,Math.max(2,h*.008));
    setFont(c,small);c.fillText(meta,m,h-m-small*.35);
    c.textAlign='right';c.fillText(level,w-m,h-m-small*.35);
  }
  function cover(level,meta){
    const key=level+'/'+meta;
    if(key!==coverKey){coverKey=key;paintCover(level,meta);}
    ctx.drawImage(sheet,0,0,w,h);
  }
  function drawCombo(combo,hot,beat){
    if(combo<5)return;
    const key=combo+'/'+hot;
    if(key!==countKey){
      countKey=key;
      const c=canvasFor(count),text=String(combo);
      let s=box.h*1.05;setFont(c,s);
      const wide=c.measureText(text).width;if(wide>w*.92)s*=w*.92/wide;
      setFont(c,s);c.textAlign='center';c.textBaseline='alphabetic';
      c.fillStyle=hot?'#ffffff24':'#1111111c';c.fillText(text,w/2,box.y+box.h*.52+s*.36);
    }
    const z=1+.035*beat;
    ctx.drawImage(count,w*(1-z)/2,h*(1-z)/2,w*z,h*z);
  }
  // The highlight section swaps ink and ground.
  function drawScene(scene,hot,combo,beat){
    if(calm.matches)beat=0;
    ctx.fillStyle=hot?INK:ground;ctx.fillRect(0,0,w,h);
    // White type crosses the shape here, so the shape is a dark tint of the song's colour.
    ctx.save();if(hot)ctx.globalAlpha=.42;
    ctx.fillStyle=hot?ground:pop;scenes[scene%scenes.length](ctx,beat);ctx.restore();
    drawCombo(combo,hot,beat);
  }
  function backdrop({t,notes,g,feedback,hot,combo}){
    if(notes!==listed){listed=notes;plan=sceneList(notes);}
    const last=feedback.findLast(e=>e.ok),since=last?t-last.t:1;
    mark=hot?'#ffffff':INK;
    drawScene(plan[Math.min(g.at,notes.length-1)],hot,combo,since<0||since>.22?0:(1-since/.22)**2);
  }
  function warm(paint){for(const on of [true,false])for(const i of [0,1,2])paint(()=>drawScene(i,on,58,.5));}
  // A hit stamps the poster: a flat ring, flying blocks and a word on a slab.
  function burst(x,y,e,t){
    const age=(t-e.t)*(e.n.roll?1.52:1);
    if(age<0||age>.41)return;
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
  return {pal,gold,ink:INK,size,dress,cover,backdrop,warm,burst,
    strong:2.6,thin:1.4,starTimer:gold,starTag:gold,linkDot:INK,linkTrail:INK,pathWidth:2,pathColor:()=>mark,
    edge:(col,first)=>first?'#fff':'#ffffff80',waiting:(col,first)=>first?col:INK,
    tag:keep=>keep?INK:'#fff',fade:(j,roll)=>Math.max(roll?.9:.80,.96-.06*j),
    // A sticker: white edge, black line, flat colour.
    arrow(g,k,m,col){
      for(const [grow,color] of [[.70,'#fff'],[.43,INK]]){
        g.save();g.translate(m,m);g.rotate(k*Math.PI/2);g.scale(r*.80,r*.80);arrow(g);
        g.lineWidth=grow;g.strokeStyle=color;g.stroke();g.restore();
      }
      icon(k,m,m,r*.80,col,col,g);
    },
    beam(a,b,y,k,strong){line(a,y,b,y,r*.52,INK);line(a,y,b,y,r*.16,strong?'#fff':'#ffffffa0');},
    diamond(frame,x,y,k,on,first){
      trace(frame,x,y,r*1.22);ctx.fillStyle=INK;ctx.fill();
      trace(frame,x,y,r*.92);
      if(on){ctx.fillStyle=pal[k];ctx.fill();}
      stroke(first?'#fff':'#ffffff80',first?2.6:1.4);
      icon(k,x,y,.45*r,on?INK:pal[k],on?INK:first?pal[k]:INK);
    },
    star(x,y,size,col,filled,moving){
      if(moving)starShape(x,y,size*1.42,INK,'#fff');
      starShape(x,y,size,filled?col:INK,filled?INK:col);
    },
    starRing(rim,rx,ry,first){rim(rx*1.26,ry*1.26,0,tau,INK);rim(rx,ry,0,tau,first?'#fff':'#ffffff80',first?2.6:1.4);},
    face(frame,x,y,size,col,first){trace(frame,x,y,size*(first?1.26:1.2));ctx.fillStyle=INK;ctx.fill();},
    plate(x,y,width,height,keep){ctx.fillStyle=keep?gold:INK;ctx.fillRect(x-width/2,y-height/2,width,height);},
    link(a,b,u){linkStroke(a,b,0,1,8,INK);linkStroke(a,b,0,1,3,'#fff');if(u>0)linkStroke(a,b,0,u,4,gold);},
    runLine(a,b,col){line(a.x,a.y,b.x,b.y,5,INK);line(a.x,a.y,b.x,b.y,2.2,col);},
    holdBack(tracer,o,head,tail){tracer(o,head,tail,.66*r,INK);},
    holdEnd(x,y){circle(x,y,r*.72,INK);circle(x,y,r*.58,'#fff',2);},
    // Cut-paper blocks that shrink as they fall behind.
    trail(tracer,o,head,tail,col,path){
      const end=Math.min(head+.36,o.travel*1.12),gap=.045;
      for(let i=Math.floor(end/gap);i*gap>head;i--){
        const u=(i*gap-head)/.36,[x,y]=path(o,i*gap),s=r*(1.02-.80*u);
        ctx.save();ctx.translate(x,y);ctx.rotate(.5*(i%2?1:-1)+i*.3);
        ctx.fillStyle=mark;ctx.fillRect(-s*.62,-s*.62,s*1.24,s*1.24);
        ctx.fillStyle=i%2?'#fff':col;ctx.fillRect(-s*.42,-s*.42,s*.84,s*.84);ctx.restore();
      }
    }
  };
}
// Change the layout at the start of a phrase, at most every eight seconds.
function sceneList(notes){
  let scene=0,since=notes[0]?.t??0;
  return notes.map((n,i)=>{
    if(i&&n.phrase!==notes[i-1].phrase&&n.t-since>=8){scene++;since=n.t;}
    return scene;
  });
}
