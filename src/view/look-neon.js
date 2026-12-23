// Neon: a concert at night. Moving stage lights, a sea of glow sticks, notes as light tubes.
import {makeLook,rand} from './look-kit.js';

const PINK='#ff4fa3',CYAN='#35e6ff',VIOLET='#9b6bff';
export function neonLook(brush){
  return makeLook(brush,{
    pal:['#4dffb0','#ff7a5c','#45b8ff','#c78bff'],gold:'#ffe066',ink:'#0d0a26',glow:true,path:'#cfd8ff66',
    title:{align:'center',fill:'#ffffff',glow:PINK},
    scenery(c,{w,h,ratio},hot){
      let g=c.createLinearGradient(0,0,0,h);
      for(const [at,col] of hot?[[0,'#1a0838'],[.6,'#4a1168'],[1,'#8a1d72']]:[[0,'#090820'],[.6,'#17124a'],[1,'#35186b']])g.addColorStop(at,col);
      c.fillStyle=g;c.fillRect(0,0,w,h);
      // Light tubes stand at both sides and leave the middle to the notes.
      for(let i=0;i<5;i++)for(const side of [0,1]){
        const x=w*(.03+.045*i),X=side?w-x:x,top=h*(.20+.10*i),col=[PINK,CYAN,VIOLET][(i+side)%3];
        c.shadowColor=col;c.shadowBlur=16*ratio;c.strokeStyle=col;c.globalAlpha=.75-.13*i;c.lineWidth=3;
        c.beginPath();c.moveTo(X,top);c.lineTo(X,h*.86);c.stroke();
      }
      c.shadowBlur=0;c.globalAlpha=1;
      g=c.createLinearGradient(0,h*.72,0,h);g.addColorStop(0,'#ffffff00');g.addColorStop(1,hot?'#ff7ac45c':'#6f6bff4d');c.fillStyle=g;c.fillRect(0,h*.72,w,h*.28);
    },
    art({ctx,z,stamp,wake,strip,circle,line,tau}){
      const beam=(c,col)=>{const g=c.createLinearGradient(0,-1,0,1);g.addColorStop(0,col+'70');g.addColorStop(1,col+'00');c.fillStyle=g;c.beginPath();c.moveTo(-.02,-1);c.lineTo(.02,-1);c.lineTo(.30,1);c.lineTo(-.30,1);c.fill();};
      return {
        live(t,beat,hot){
          const {w,h}=z,len=h*1.25;
          for(let i=0;i<6;i++){
            const col=[PINK,CYAN,VIOLET][i%3],a=.42*Math.sin(t*.55+i*1.9)+(i-2.5)*-.05;
            ctx.save();ctx.globalAlpha=(hot?.9:.55)+.1*beat;ctx.translate(w*(.1+.16*i),-4);ctx.rotate(a);
            stamp('beam'+i%3,0,len/2,len,0,c=>beam(c,col));ctx.restore();
          }
          const n=Math.min(64,Math.round(w/15)),s=Math.max(9,h*.05);
          for(let i=0;i<n;i++){
            const x=w*(i+.5)/n+6*rand(i),lift=h-s*(.35+.9*rand(i,2))-s*.35*beat,a=.36*Math.sin(t*3.1+i*.35);
            ctx.globalAlpha=.75;line(x,lift+s*.5,x+s*Math.sin(a),lift+s*.5-s*Math.cos(a),3.2,[PINK,CYAN,VIOLET][Math.floor(rand(i,5)*3)]);
          }
        },
        // A pink and a cyan tube around a white core, with rings of light left behind.
        trail(tracer,o,head,tail,col,path){
          const {r}=z,L=.30;
          strip(o,head,L,path,u=>r*.95*(1-u),col+'2e');
          strip(o,head,L,path,u=>r*.13*(1-u*.6),PINK,u=>r*.30*(1-u*.5));
          strip(o,head,L,path,u=>r*.13*(1-u*.6),CYAN,u=>-r*.30*(1-u*.5));
          strip(o,head,L*.7,path,u=>r*.20*(1-u),'#fff');
          const a=ctx.globalAlpha;
          wake(o,head,L,.075,path,(x,y,u)=>{ctx.globalAlpha=a*(1-u);circle(x,y,r*(.35+.65*u),col,2);});
          ctx.globalAlpha=a;
        },
        sparks({q,out,best,wide,col}){
          const {r}=z,n=best?20:14,R=r*(.8+.55*out)*wide;
          ctx.globalAlpha=1-q;circle(0,0,R,'#fff',3*(1-q)+.5);circle(0,0,R*1.22,PINK,2.4);circle(0,0,R*1.34,CYAN,2.4);
          for(let i=0;i<n;i++){const a=i*tau/n,d=R*1.45,l=r*(.25+.75*rand(i,3))*(1-q);line(d*Math.cos(a),d*Math.sin(a),(d+l)*Math.cos(a),(d+l)*Math.sin(a),3,i%2?col:'#fff');}
        }
      };
    }
  });
}
