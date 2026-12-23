// Sakura: spring haze by day, lantern-lit blossom at night for the highlight section.
import {makeLook,rand} from './look-kit.js';

function petal(c,col){
  c.beginPath();c.moveTo(0,.9);c.bezierCurveTo(-.95,.35,-.75,-.7,-.22,-.88);c.lineTo(0,-.62);c.lineTo(.22,-.88);c.bezierCurveTo(.75,-.7,.95,.35,0,.9);
  c.fillStyle=col;c.fill();
}
function flower(c,x,y,s,turn,col,heart){
  for(let i=0;i<5;i++){c.save();c.translate(x,y);c.rotate(turn+i*Math.PI*.4);c.translate(0,-s*.55);c.scale(s*.42,s*.55);petal(c,col);c.restore();}
  c.fillStyle=heart;c.beginPath();c.arc(x,y,s*.16,0,7);c.fill();
}
export function sakuraLook(brush){
  return makeLook(brush,{
    pal:['#d79bff','#6cc0ff','#ff8a5c','#4fe0a0'],gold:'#ffd35c',ink:'#4b1d48',light:true,path:'#8a3f7a99',
    title:{align:'center',fill:'#7a2560',edge:'#fff'},
    scenery(c,{w,h},hot){
      let g=c.createLinearGradient(0,0,0,h);
      for(const [at,col] of hot?[[0,'#1f1147'],[.55,'#5a2374'],[1,'#c04c8e']]:[[0,'#cfe6ff'],[.45,'#ffe6f0'],[1,'#ffb9d3']])g.addColorStop(at,col);
      c.fillStyle=g;c.fillRect(0,0,w,h);
      c.fillStyle=hot?'#ffe9b8':'#ffffffb0';c.beginPath();c.arc(w*.66,h*.40,Math.min(w*.16,h*.27),0,7);c.fill();
      ['#e7b4d8','#d79acb','#c37fba'].forEach((day,i)=>{
        c.fillStyle=hot?['#54256f','#43205f','#321a4d'][i]:day;c.globalAlpha=hot?1:.55;
        c.beginPath();c.moveTo(0,h);
        for(let x=0;x<=w+8;x+=8)c.lineTo(x,h*(.74+.075*i)-h*(.07*Math.sin(x/w*5+i*2.1)+.03*Math.sin(x/w*13+i)));
        c.lineTo(w,h);c.fill();
      });
      c.globalAlpha=1;
      // Two boughs reach in from the sides, below the song name and the score.
      const s=Math.min(w*.05,h*.095);
      for(const side of [1,-1]){
        c.save();if(side<0){c.translate(w,0);c.scale(-1,1);}
        const pts=[];c.strokeStyle=hot?'#241036':'#7a4a5e';
        const bough=(x,y,a,len,width,deep)=>{
          const X=x+Math.cos(a)*len,Y=y+Math.sin(a)*len;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.quadraticCurveTo((x+X)/2,(y+Y)/2-len*.12,X,Y);c.stroke();
          pts.push([X,Y],[(x+X)/2,(y+Y)/2]);if(deep)for(const d of [-.42,.5])bough(X,Y,a+d*(.8+.4*rand(deep,side)),len*.66,width*.6,deep-1);
        };
        bough(-s*1.9,h*(side>0?.43:.47),side>0?.05:-.12,s*(side>0?2.1:1.5),s*.16,3);
        pts.forEach(([x,y],i)=>{for(let j=0;j<3;j++)flower(c,x+(rand(i,j)-.5)*s*1.1,y+(rand(i,j+9)-.5)*s,s*(.30+.18*rand(i,j+4)),rand(i,j)*6,['#fff2f7','#ffd3e4','#ffb3d0'][(i+j)%3],'#e0588f');});
        c.restore();
      }
    },
    art({ctx,z,stamp,wake,strip,circle,tau}){
      const put=(i,x,y,d,turn)=>{const col=['#ff9cc2','#ffd0e2','#ff7fb0'][i%3];stamp('petal'+i%3,x,y,d,turn,c=>{petal(c,'#fff');c.scale(.82,.84);petal(c,col);});};
      return {
        live(t,beat,hot){
          const {w,h,r}=z,n=hot?34:20;
          for(let i=0;i<n;i++){
            const speed=.05+.06*rand(i,1),v=(rand(i,2)+t*speed)%1.1,x=((rand(i)+t*.022+.05*Math.sin(t*.8+i))%1.05)*w;
            ctx.globalAlpha=.8;put(i,x,v*h*1.02-8,r*(.36+.26*rand(i,3)),t*(1+rand(i,4))+i);
          }
        },
        // Petals come loose from a soft ribbon and drift away on the wind.
        trail(tracer,o,head,tail,col,path){
          const {r}=z,a=ctx.globalAlpha,L=.50;
          strip(o,head,L*.8,path,u=>r*.80*(1-u),'#ffffffd8');strip(o,head,L*.7,path,u=>r*.34*(1-u),col);
          wake(o,head,L,.017,path,(x,y,u,i)=>{
            ctx.globalAlpha=a*Math.min(1,(1-u)*1.8);
            put(i,x+(rand(i)-.5)*r*(.9+2.2*u)+u*r*.5,y+(rand(i,1)-.5)*r*(.4+1.2*u),r*(.86-.30*u),i*2.4+u*5);
          });
          ctx.globalAlpha=a;
        },
        // A flower opens on the beat, then lets its petals go.
        sparks({q,out,best,wide,seed}){
          const {r}=z,n=best?10:5;
          ctx.globalAlpha=(1-q)**.7;circle(0,0,r*(.8+.9*out)*wide,'#fff',4*(1-q)+.6);
          for(let i=0;i<5;i++){const a=i*tau/5+out*.5,d=r*(.6+.95*out)*wide;put(2,d*Math.sin(a),-d*Math.cos(a),r*1.15*(1-.45*q),a);}
          for(let i=0;i<n;i++){const a=i*tau/n+rand(seed,i),d=r*(.8+(1.5+rand(i,seed))*out);put(i,d*Math.cos(a),d*Math.sin(a)+r*q*q,r*.5,a+q*4);}
        }
      };
    }
  });
}
