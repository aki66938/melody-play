// The poster behind the notes: flat colour, one big shape, one big word.
// Every song title picks its own colours, so an imported song needs no artwork.
export const INK='#111111';
// ground, pop. Both stay light enough for black type.
const THEMES=[['#ff5f3f','#ffe04a'],['#ffd21f','#ff7fb2'],['#55bcff','#fff04f'],['#ff9ccb','#7fe3ff'],
  ['#35d9a0','#ff8f5a'],['#b7a1ff','#d9ff4d'],['#f4eee1','#ff6242'],['#c8f23c','#ff93d2']];
const FONT='"Arial Black","Segoe UI Black","Noto Sans SC","Source Han Sans SC","PingFang SC","Microsoft YaHei",sans-serif';
const tau=Math.PI*2;

export function themeOf(song){
  if(song.theme!=null)return THEMES[song.theme%THEMES.length];
  let id=2166136261;
  for(const c of song.title)id=Math.imul(id^c.codePointAt(0),16777619);
  return THEMES[(id>>>0)%THEMES.length];
}
// Chinese system fonts stop at bold. A stroke in the same colour makes them poster weight.
function heavy(c,text,x,y,size){
  c.lineWidth=size*.035;c.lineJoin='round';c.strokeText(text,x,y);c.fillText(text,x,y);
}
const setFont=(c,size)=>{c.font='900 '+size+'px '+FONT;};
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
function fit(c,text,width,height,largest){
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
export function setupPoster(ctx){
  let w=0,h=0,ratio=1,ground=THEMES[0][0],pop=THEMES[0][1],title='';
  const cover=document.createElement('canvas'),count=document.createElement('canvas');
  let coverKey='',countKey='',clear=[0,0];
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
  function size(width,height,scale,rows){w=width;h=height;ratio=scale;clear=rows;coverKey=countKey='';}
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
    const c=canvasFor(cover),m=Math.max(14,w*.035);
    c.fillStyle=ground;c.fillRect(0,0,w,h);
    c.fillStyle=pop;c.beginPath();c.arc(w*.80,h*.70,Math.min(w*.42,h*.62),0,tau);c.fill();
    c.fillStyle=c.strokeStyle=INK;c.textBaseline='alphabetic';c.textAlign='left';
    const small=Math.max(11,Math.min(20,h*.045));
    // A title of up to four characters stays on one line.
    const few=[...title].length,largest=Math.min(h*.56,w*.40,few<=4?(w-m*2)/few*.97:Infinity);
    const box=fit(c,title,w-m*2,h*.62,largest);
    setFont(c,box.size);
    box.lines.forEach((line,i)=>heavy(c,line,m-box.size*.03,m+box.size*(.90+1.08*i),box.size));
    c.fillRect(m,h-m-small*2.35,w-m*2,Math.max(2,h*.008));
    setFont(c,small);c.fillText(meta,m,h-m-small*.35);
    c.textAlign='right';c.fillText(level,w-m,h-m-small*.35);
  }
  function drawCover(level,meta){
    const key=level+'/'+meta;
    if(key!==coverKey){coverKey=key;paintCover(level,meta);}
    ctx.drawImage(cover,0,0,w,h);
  }
  function drawCombo(combo,hot,beat){
    if(combo<5)return;
    const key=combo+'/'+hot;
    if(key!==countKey){
      countKey=key;
      const c=canvasFor(count),text=String(combo);
      let s=h*.92;setFont(c,s);
      const wide=c.measureText(text).width;if(wide>w*.92)s*=w*.92/wide;
      setFont(c,s);c.textAlign='center';c.textBaseline='alphabetic';
      c.fillStyle=hot?'#ffffff24':'#1111111c';c.fillText(text,w/2,h*.54+s*.36);
    }
    const z=1+.035*beat;
    ctx.drawImage(count,w*(1-z)/2,h*(1-z)/2,w*z,h*z);
  }
  // The highlight section swaps ink and ground.
  function drawScene(scene,hot,combo,beat){
    if(calm.matches)beat=0;
    ctx.fillStyle=hot?INK:ground;ctx.fillRect(0,0,w,h);
    // White type sits on black here, so the shape stays clear of the top and bottom rows.
    ctx.save();
    if(hot){ctx.beginPath();ctx.rect(0,clear[0],w,h-clear[0]-clear[1]);ctx.clip();}
    ctx.fillStyle=hot?ground:pop;scenes[scene%scenes.length](ctx,beat);ctx.restore();
    drawCombo(combo,hot,beat);
  }
  return {size,dress,drawCover,drawScene};
}
// Change the layout at the start of a phrase, at most every eight seconds.
export function sceneList(notes){
  let scene=0,since=notes[0]?.t??0;
  return notes.map((n,i)=>{
    if(i&&n.phrase!==notes[i-1].phrase&&n.t-since>=8){scene++;since=n.t;}
    return scene;
  });
}
