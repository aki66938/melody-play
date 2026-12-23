// Manga: ink, paper and screentone. Only the keys carry colour.
import {makeLook,rand} from './look-kit.js';

const INK='#111111';
export function mangaLook(brush){
  return makeLook(brush,{
    pal:['#2fd67f','#ff6a3d','#3fa9ff','#bd86ff'],gold:'#ffd400',ink:INK,light:true,path:'#111111a0',corner:0,
    title:{align:'center',fill:INK,edge:'#fff',tilt:-.045},
    scenery(c,{w,h},hot){
      const paper=hot?INK:'#ffffff',mark=hot?'#ffffff':INK;
      c.fillStyle=paper;c.fillRect(0,0,w,h);
      // Screentone grows toward two corners.
      const gap=Math.max(7,h*.019);c.fillStyle=mark;c.globalAlpha=hot?.42:.30;
      for(let j=0,y=0;y<h+gap;j++,y+=gap*.5)for(let x=j%2?gap/2:0;x<w+gap;x+=gap){
        const u=Math.max(1-Math.hypot(x/w,(h-y)/h*.9)/.62,1-Math.hypot((w-x)/w,y/h*.9)/.62);
        if(u>0){c.beginPath();c.arc(x,y,gap*.36*Math.sqrt(u)+.2,0,7);c.fill();}
      }
      c.globalAlpha=1;
      // Slanted gutters cut the sheet into panels.
      for(const [a,b,x,y] of [[.20,0,.10,1],[.92,0,.82,1]]){
        for(const [width,col] of [[h*.030,mark],[h*.018,paper]]){c.strokeStyle=col;c.lineWidth=width;c.beginPath();c.moveTo(w*a,-20);c.lineTo(w*x,h+20);c.stroke();}
      }
    },
    art({ctx,z,wake,strip,circle,tau}){
      const spikes=(n,inner,outer,seed)=>{ctx.beginPath();for(let i=0;i<n*2;i++){const a=i*tau/n/2+seed,d=i%2?inner:outer*(.78+.4*rand(i,seed));ctx[i?'lineTo':'moveTo'](d*Math.cos(a),d*Math.sin(a));}ctx.closePath();};
      return {
        // Focus lines close in from the edges and are redrawn on every note, like a new frame.
        live(t,beat,hot,at){
          const {w,h}=z,cx=w/2,cy=h*.5,R=Math.hypot(w,h)*.56,n=hot?84:56,seed=at%7;
          ctx.fillStyle=hot?'#fff':INK;ctx.globalAlpha=hot?.85:.62;ctx.beginPath();
          for(let i=0;i<n;i++){
            const a=(i+.8*rand(i,seed))*tau/n,d=.0035+.010*rand(i,seed+20),near=.80+.16*rand(i,seed+40)-.05*beat,sx=w*.60,sy=h*.62;
            ctx.moveTo(cx+R*Math.cos(a-d)*1.1,cy+R*Math.sin(a-d)*1.1);ctx.lineTo(cx+sx*near*Math.cos(a),cy+sy*near*Math.sin(a));ctx.lineTo(cx+R*Math.cos(a+d)*1.1,cy+R*Math.sin(a+d)*1.1);
          }
          ctx.fill();
        },
        // Speed lines of uneven length.
        trail(tracer,o,head,tail,col,path){
          const {r}=z;
          for(let i=-3;i<=3;i++){
            const L=(i?.24:.34)+.20*rand(i+4,o.i),off=i*r*.27;
            strip(o,head,L,path,u=>r*(i?.17:.44)*(1-u),'#fff',()=>off);
            strip(o,head,L*.97,path,u=>r*(i?.09:.32)*(1-u),INK,()=>off);
          }
          strip(o,head,.26,path,u=>r*.17*(1-u),col);
        },
        // An impact burst, then flying ink.
        sparks({q,out,best,wide,col,seed}){
          const {r}=z,s=r*(1.35+.95*out)*wide,n=best?14:10;
          ctx.globalAlpha=q<.6?1:(1-q)/.4;
          spikes(n,s*.74,s*1.30,seed%9);ctx.fillStyle=INK;ctx.fill();
          spikes(n,s*.64,s*1.12,seed%9);ctx.fillStyle=q<.22?col:'#fff';ctx.fill();
          for(let i=0;i<n;i++){const a=i*tau/n+.2,d=s*(1.25+.5*out);circle(d*Math.cos(a),d*Math.sin(a),r*.13*(1-q)*(1+rand(i,seed)),i%3?INK:col);}
        }
      };
    }
  });
}
