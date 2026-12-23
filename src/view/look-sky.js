// Summer sky: towering clouds over the sea, turning to sunset for the highlight section.
import {makeLook,rand} from './look-kit.js';

export function skyLook(brush){
  return makeLook(brush,{
    pal:['#3fe08f','#ff7d4d','#5cc4ff','#cf9bff'],gold:'#ffd83d',ink:'#0f2f66',light:true,path:'#ffffffd0',
    title:{align:'left',fill:'#ffffff',edge:'#1766c4',y:.40},
    scenery(c,{w,h},hot){
      const sea=h*.86;let g=c.createLinearGradient(0,0,0,sea);
      for(const [at,col] of hot?[[0,'#4a3a9c'],[.45,'#e8668a'],[1,'#ffc46b']]:[[0,'#1f86e8'],[.55,'#5fbcf8'],[1,'#c9f0ff']])g.addColorStop(at,col);
      c.fillStyle=g;c.fillRect(0,0,w,h);
      const sx=w*.80,sy=hot?h*.66:h*.16;g=c.createRadialGradient(sx,sy,0,sx,sy,h*.55);
      g.addColorStop(0,'#fffbe0');g.addColorStop(.12,'#fff6c8d0');g.addColorStop(1,'#ffffff00');c.fillStyle=g;c.fillRect(0,0,w,h);
      // Each cloud is the same heap of circles drawn twice: shade below, light above.
      const heap=(x,base,s,seed)=>{
        const puffs=[];
        for(let i=0;i<26;i++){const u=rand(seed,i)*2-1,v=rand(seed,i+40)*(1-u*u);puffs.push([x+u*s*1.5,base-v*s*1.5,s*(.22+.26*rand(seed,i+80))*(1.1-.4*v)]);}
        for(const [dx,dy,col] of hot?[[0,0,'#9c5a9c'],[.07,-.07,'#ffb59a'],[.13,-.13,'#ffe3bd']]:[[0,0,'#a9d3f5'],[-.05,-.07,'#e6f5ff'],[-.10,-.13,'#ffffff']]){
          c.fillStyle=col;for(const [a,b,q] of puffs){c.beginPath();c.arc(a+dx*s,b+dy*s,q*(1+dy*.7),0,7);c.fill();}
        }
      };
      c.save();c.beginPath();c.rect(0,0,w,sea);c.clip();
      const m=Math.min(h,w*.62);heap(w*.12,sea,m*.30,3);heap(w*.93,sea,m*.24,8);heap(w*.50,sea+m*.05,m*.13,5);heap(w*.70,sea+m*.05,m*.15,12);c.restore();
      g=c.createLinearGradient(0,sea,0,h);g.addColorStop(0,hot?'#e0708c':'#2f9fe6');g.addColorStop(1,hot?'#5a3a8c':'#1569bd');c.fillStyle=g;c.fillRect(0,sea,w,h-sea);
      c.fillStyle='#ffffff90';for(let i=0;i<46;i++)c.fillRect(rand(i)*w,sea+rand(i,1)*(h-sea),6+22*rand(i,2),1.4);
    },
    art({ctx,z,stamp,wake,strip,circle,line,tau}){
      const puff=(x,y,d)=>stamp('puff',x,y,d,0,c=>{const g=c.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,'#fff');g.addColorStop(.55,'#ffffffd8');g.addColorStop(1,'#ffffff00');c.fillStyle=g;c.fillRect(-1,-1,2,2);});
      return {
        live(t,beat){
          const {w,h}=z;
          for(let i=0;i<4;i++){
            const x=((rand(i,7)+t*(.006+.004*i))%1.3-.15)*w,y=h*(.30+.11*i),s=Math.min(h,w*.6)*(.10+.04*rand(i));
            ctx.globalAlpha=.55;for(let j=-2;j<=2;j++)puff(x+j*s*.7,y+Math.abs(j)*s*.13,s*(1.5-.3*Math.abs(j)));
          }
        },
        // A vapour trail: thin at the note, spreading into puffs as it ages.
        trail(tracer,o,head,tail,col,path){
          const {r}=z,a=ctx.globalAlpha,L=.50;
          // A blue shade underneath keeps the trail visible in front of a white cloud.
          ctx.globalAlpha=a*.55;strip(o,head,L,path,u=>r*(.8+1.5*u)*Math.min(1,(1-u)*2.5),'#4f9be0');
          wake(o,head,L,.017,path,(x,y,u,i)=>{ctx.globalAlpha=a*Math.min(1,(1-u)*1.5);puff(x+(rand(i)-.5)*r*.7*u,y+(rand(i,1)-.5)*r*.5*u,r*(.95+1.35*u));});
          ctx.globalAlpha=a;strip(o,head,.20,path,u=>r*.44*(1-u),ink());strip(o,head,.18,path,u=>r*.24*(1-u),col);
        },
        // A splash: a ring of water and drops that fall back.
        sparks({q,out,best,wide,seed}){
          const {r}=z,n=best?14:9;
          ctx.globalAlpha=(1-q)*.9;for(let i=0;i<8;i++){const a=i*tau/8;puff(r*1.35*out*wide*Math.cos(a),r*1.35*out*wide*Math.sin(a),r*(1.1-.4*q));}
          ctx.globalAlpha=1-q;circle(0,0,r*(.8+1.0*out)*wide,'#fff',r*.20*(1-q)+.6);
          for(let i=0;i<n;i++){
            const a=i*tau/n+rand(seed,i)*.5,d=r*(.9+(1.3+.8*rand(i,seed))*out),x=d*Math.cos(a),y=d*Math.sin(a)+r*1.1*q*q,s=r*.17*(1-q*.6);
            circle(x,y,s*1.45,ink());circle(x,y,s,i%3?'#7fe0ff':'#fff');
          }
        }
      };
    }
  });
}
const ink=()=>'#0f2f66';
