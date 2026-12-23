// The neon look: night sky, striped sun and glowing notes.
import {setFont,fit,heavy} from './look-poster.js';

export function neonLook({ctx,line,circle,icon,word,trace,stroke,starShape,linkStroke,clamp,tau}){
  const pal=['#5fe8b4','#ff9566','#62b4ff','#c39bff'],gold='#ffdb76',ink='#19172f';
  const bg=document.createElement('canvas'),sheet=document.createElement('canvas');
  let w=0,h=0,r=1,ratio=1,title='',sheetKey='';
  function size(z){({w,h,r,ratio}=z);sheetKey='';paintSky();}
  function dress(song){
    title=song.title;sheetKey='';
    for(const name of ['--main','--hot'])document.documentElement.style.removeProperty(name);
  }
  function paintSky(){
    bg.width=Math.round(w*ratio);bg.height=Math.round(h*ratio);
    const c=bg.getContext('2d');c.scale(ratio,ratio);
    let g=c.createLinearGradient(0,0,0,h);
    g.addColorStop(0,'#131831');g.addColorStop(.6,'#273467');g.addColorStop(.86,'#5a4986');g.addColorStop(1,'#151830');
    c.fillStyle=g;c.fillRect(0,0,w,h);
    let seed=81;const random=()=>{seed=seed*16807%2147483647;return seed/2147483647;};
    for(let i=0;i<w/3;i++){const x=random()*w,y=random()*h*.76,s=random()*1.8;c.fillStyle='rgba(200,238,255,'+(.18+random()*.4)+')';c.fillRect(x,y,s,s);}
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
      for(let u=-.02;u<=1.05;u+=.012+random()*.035)
        c.lineTo(w*u,y+h*(.08*Math.cos((u-.5)*7)+.03*Math.sin(u*31+lay*4)+random()*.065));
      c.lineTo(w,h);c.closePath();c.fill();
    }
  }
  const sky=()=>ctx.drawImage(bg,0,0,w,h);
  // Before the first beat: the song title in light over the skyline.
  function paintCover(level,meta){
    sheet.width=bg.width;sheet.height=bg.height;
    const c=sheet.getContext('2d'),m=Math.max(16,w*.05),small=Math.max(12,Math.min(20,h*.045));
    c.drawImage(bg,0,0);c.setTransform(ratio,0,0,ratio,0,0);
    c.textAlign='center';c.textBaseline='alphabetic';
    const box=fit(c,title,w-m*2,h*.46,Math.min(h*.30,w*.19));setFont(c,box.size);
    const first=h*.44-(box.lines.length-1)*box.size*.54;
    for(const glow of [true,false]){
      c.shadowColor='#72f3da';c.shadowBlur=glow?26*ratio:0;c.fillStyle=c.strokeStyle='#f5f6ff';
      box.lines.forEach((text,i)=>heavy(c,text,w/2,first+box.size*(.36+1.08*i),box.size));
    }
    setFont(c,small);c.fillStyle='#d8e0f8';c.fillText(level+' · '+meta,w/2,h-m*.6-small*.4);
  }
  function cover(level,meta){
    const key=level+'/'+meta;
    if(key!==sheetKey){sheetKey=key;paintCover(level,meta);}
    ctx.drawImage(sheet,0,0,w,h);
  }
  function burst(x,y,e,t){
    const age=(t-e.t)*(e.n.roll?1.52:1);
    if(age<0||age>.41)return;
    const q=clamp(age/.30,0,1),out=1-(1-q)**3;
    const best=e.quality===0,col=e.col,wide=e.n.type==='pair'?1.3:1;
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
        ctx.globalAlpha=.78*(1-age/.095);circle(0,0,r*1.12,'#fff');
        ctx.globalAlpha=(1-q)**1.25;
      }
      for(let i=0;i<(best?12:8);i++){
        const d=r*(.66+out*(i%2?1.47:1.03))*wide,z=Math.max(1,r*.13*(1-q));
        ctx.save();ctx.rotate(i*tau/(best?12:8)+.19);ctx.translate(d,0);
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
    g.addColorStop(0,'#fff');g.addColorStop(.47,best?'#fff9af':col);g.addColorStop(1,best?'#ffab24':col);
    ctx.fillStyle=g;ctx.fillText(e.grade,0,0);
    if(e.detail){
      const a=clamp(r*.46,10,13);
      ctx.font='bold '+a+'px "Segoe UI","Microsoft YaHei",sans-serif';
      ctx.lineWidth=3;ctx.strokeText(e.detail,0,size*.87);
      ctx.fillStyle=col;ctx.fillText(e.detail,0,size*.87);
    }
    ctx.restore();
  }
  return {pal,gold,ink,size,dress,cover,burst,backdrop:sky,warm:paint=>paint(sky),
    strong:2.3,thin:1.3,starTimer:'#fff1a8',starTag:'#ffecad',linkDot:'#ffeab5',linkTrail:'#ffdfa353',pathWidth:1.6,pathColor:()=>'#d8e8ff75',
    edge:(col,first)=>first?col:'#cbd6f3',waiting:col=>col+'2e',
    tag:(keep,pair,col)=>keep?'#272036':pair?'#fff':col,fade:(j,roll)=>Math.max(roll?.86:.52,.94-.11*j),
    arrow(g,k,m,col){
      g.shadowColor=col;g.shadowBlur=11*ratio;icon(k,m,m,r*.86,'#0c1139','#0c1139',g);
      g.shadowBlur=0;icon(k,m,m,r*.80,'#fff',col,g);
    },
    beam(a,b,y,k,strong){line(a,y,b,y,r*.42,pal[k]+(strong?'55':'30'));line(a,y,b,y,r*.13,strong?'#fff':'#d9e4ffb0');},
    diamond(frame,x,y,k,on,first){
      const col=pal[k];
      trace(frame,x,y,r*.92);ctx.fillStyle='#0e152e';ctx.fill();
      ctx.fillStyle=col+(on?'8c':'1f');ctx.fill();stroke(first?col:'#cbd6f3',first?2.3:1.3);
      icon(k,x,y,.45*r,on?'#fff':col,on?col:col+'2e');
    },
    star(x,y,size,col,filled){
      if(filled){ctx.shadowColor=col;ctx.shadowBlur=13;}
      starShape(x,y,size,filled?col:'#242040',filled?'#ffffef':col);
      if(filled){ctx.shadowBlur=0;starShape(x,y,size*.47,'#fffde9','#fffde9');}
    },
    starRing(rim,rx,ry,first){
      if(first){ctx.shadowColor='#ffb56a';ctx.shadowBlur=9;}
      rim(rx,ry,0,tau,'#191630f5');ctx.shadowBlur=0;
      rim(rx,ry,0,tau,first?'#ffdb83':'#ffe8ad',first?2.2:1.2);
    },
    face(frame,x,y,size,col,first,hold){
      if(first){trace(frame,x,y,size*1.26);ctx.fillStyle=col+'20';ctx.fill();}
      const g=ctx.createRadialGradient(x,y-size*.34,size*.09,x,y,size*(hold?1.6:1.1));
      g.addColorStop(0,first?'#2b3658':'#202945');g.addColorStop(1,'#090f27');
      trace(frame,x,y,size);ctx.fillStyle=g;ctx.fill();
    },
    plate(x,y,width,height,keep){
      ctx.fillStyle=keep?'#ffda7c':'#0d132e';ctx.beginPath();ctx.roundRect(x-width/2,y-height/2,width,height,4);ctx.fill();
    },
    link(a,b,u){linkStroke(a,b,0,1,5,'#1b173dba');linkStroke(a,b,0,1,2.7,'#dfbbfbbe');if(u>0)linkStroke(a,b,0,u,3.3,'#ffde8e');},
    runLine(a,b,col){line(a.x,a.y,b.x,b.y,2.2,col+'94');},
    holdBack(tracer,o,head,tail){tracer(o,head,tail,.58*r,'#0a102b');},
    holdEnd(x,y,col){circle(x,y,r*.64,'#12152f');circle(x,y,r*.62,col,3);circle(x,y,r*.47,'#fff',1.4);},
    trail(tracer,o,head,tail,col){
      tracer(o,head,tail,r*.45,col+'30');
      tracer(o,head,head+(tail-head)*.76,r*.22,col+'62');
      tracer(o,head,head+(tail-head)*.5,r*.08,'#fafcffd9');
    }
  };
}
