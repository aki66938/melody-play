// Starry night: a turning magic circle in the sky, notes trailing two strands of stardust.
import {makeLook,rand} from './look-kit.js';

const GOLD='#ffe08a';
function seal(c,col,rich){
  const tau=Math.PI*2;c.strokeStyle=c.fillStyle=col;
  const ring=(s,width)=>{c.lineWidth=width;c.beginPath();c.arc(0,0,s,0,tau);c.stroke();};
  const star=(n,skip,s,turn=0)=>{c.beginPath();for(let i=0;i<=n;i++){const a=turn+i*skip*tau/n-tau/4;c[i?'lineTo':'moveTo'](s*Math.cos(a),s*Math.sin(a));}c.stroke();};
  ring(.96,.012);ring(.90,.006);ring(.70,.010);
  c.lineWidth=.009;star(3,1,.70);star(3,1,.70,tau/6);
  if(!rich)return;
  ring(.40,.007);c.lineWidth=.006;star(8,3,.40);
  // Invented marks, not letters from any real script.
  for(let i=0;i<24;i++){
    c.save();c.rotate(i*tau/24);c.translate(0,-.80);c.lineWidth=.010;c.beginPath();
    for(let j=0;j<3;j++){c.moveTo((rand(i,j)-.5)*.09,(rand(i,j+5)-.5)*.11);c.lineTo((rand(i,j+9)-.5)*.09,(rand(i,j+14)-.5)*.11);}
    c.stroke();c.restore();
  }
  for(let i=0;i<6;i++){const a=i*tau/6;c.beginPath();c.arc(.70*Math.sin(a),.70*Math.cos(a),.035,0,tau);c.fill();}
}
function twinkle(c,col){
  const g=c.createRadialGradient(0,0,0,0,0,.6);g.addColorStop(0,col);g.addColorStop(1,col+'00');c.fillStyle=g;c.fillRect(-1,-1,2,2);
  c.fillStyle='#fff';c.beginPath();for(let i=0;i<8;i++){const a=i*Math.PI/4,d=i%2?.16:.95;c[i?'lineTo':'moveTo'](d*Math.sin(a),-d*Math.cos(a));}c.fill();
}
export function magicLook(brush){
  return makeLook(brush,{
    pal:['#d39bff','#6cbcff','#ff8f6b','#5ff0b8'],gold:GOLD,ink:'#170f42',glow:true,path:'#e8dcff70',
    title:{align:'center',fill:'#fff8e0',glow:'#b98cff',small:'#fff0c0'},
    scenery(c,{w,h},hot){
      const g=c.createLinearGradient(0,0,0,h);
      for(const [at,col] of hot?[[0,'#2a0f5c'],[.55,'#7a2f9c'],[1,'#e58a8a']]:[[0,'#0c0a30'],[.55,'#251c6b'],[1,'#5b3fa8']])g.addColorStop(at,col);
      c.fillStyle=g;c.fillRect(0,0,w,h);
      for(let i=0;i<w*h/2600;i++){const y=rand(i,1)**1.4*h,s=.5+1.5*rand(i,2);c.globalAlpha=.25+.6*rand(i,3);c.fillStyle=rand(i,4)>.8?GOLD:'#fff';c.beginPath();c.arc(rand(i)*w,y,s*.7,0,7);c.fill();}
      c.globalAlpha=1;
      // Rooftops and a clock tower keep the horizon.
      c.fillStyle=hot?'#31124f':'#100b33';let x=0;
      for(let i=0;x<w;i++){const a=h*(.05+.08*rand(i,6)),b=Math.max(14,h*(.05+.07*rand(i,7)));c.beginPath();c.moveTo(x,h);c.lineTo(x,h-a);c.lineTo(x+b/2,h-a-b*.6*rand(i,8));c.lineTo(x+b,h-a);c.lineTo(x+b,h);c.fill();x+=b;}
      const X=w*.86,W=Math.min(h*.075,w*.06);c.fillRect(X-W/2,h*.62,W,h);c.beginPath();c.moveTo(X-W*.7,h*.62);c.lineTo(X,h*.46);c.lineTo(X+W*.7,h*.62);c.fill();
      c.fillStyle=GOLD;c.beginPath();c.arc(X,h*.68,W*.30,0,7);c.fill();
    },
    art({ctx,z,stamp,wake,strip,circle,tau}){
      const star=(i,x,y,d,turn=0)=>{const col=['#ffe08a','#c9a2ff','#8fd6ff'][i%3];stamp('star'+i%3,x,y,d,turn,c=>twinkle(c,col));};
      return {
        cover(c){c.save();c.globalAlpha=.55;const b=z.box;c.translate(b.x+b.w/2,b.y+b.h*.47);const s=Math.min(b.h*.56,z.w*.48);c.scale(s,s);seal(c,'#d9c2ff',true);c.restore();},
        live(t,beat,hot){
          const {w,h,box:b}=z,d=Math.min(b.h*1.12,w*.96)*(1+.03*beat);
          ctx.globalAlpha=(hot?.62:.34)+.16*beat;
          stamp(hot?'sealHot':'seal',b.x+b.w/2,b.y+b.h*.47,d,t*(hot?.22:.09),c=>seal(c,hot?GOLD:'#bba4ff',true));
          for(let i=0;i<14;i++){ctx.globalAlpha=.25+.6*Math.abs(Math.sin(t*(.6+rand(i,2))+i));star(i,rand(i,11)*w,rand(i,12)*h*.7,h*(.022+.03*rand(i,13)));}
        },
        // Two strands wind around each other, one gold and one in the colour of the key.
        trail(tracer,o,head,tail,col,path){
          const {r}=z,a=ctx.globalAlpha,L=.44,turn=s=>Math.sin(s*30+o.i);
          strip(o,head,L*.8,path,u=>r*.9*(1-u),col+'2c');
          strip(o,head,L,path,u=>r*.20*(1-u*.8),GOLD,(u,s)=>r*.42*turn(s)*(.35+.65*u));
          strip(o,head,L,path,u=>r*.20*(1-u*.8),col,(u,s)=>-r*.42*turn(s)*(.35+.65*u));
          wake(o,head,L,.032,path,(x,y,u,i)=>{
            ctx.globalAlpha=a*Math.min(1,(1-u)*1.5)*(.65+.35*Math.sin(i*2+u*20));
            star(i,x+(rand(i)-.5)*r*1.5,y+(rand(i,1)-.5)*r*1.1,r*(1.25-.45*u)*(.6+.5*rand(i,2)),u);
          });
          ctx.globalAlpha=a;
        },
        // Every hit stamps a small seal.
        sparks({q,out,best,wide,seed}){
          const {r}=z,n=best?9:5;
          ctx.globalAlpha=(1-q)**.8;stamp('stampSeal',0,0,r*(2.1+1.9*out)*wide,out*1.1,c=>{c.save();c.scale(1,1);for(let i=0;i<4;i++)seal(c,GOLD,false);c.restore();});
          circle(0,0,r*(.7+.7*out)*wide,'#fff',3*(1-q)+.4);
          for(let i=0;i<n;i++){const a=i*tau/n+rand(seed,i),d=r*(.9+1.5*out*(.7+.5*rand(i,seed)));star(i,d*Math.cos(a),d*Math.sin(a),r*(1.05-.6*q),a);}
        }
      };
    }
  });
}
