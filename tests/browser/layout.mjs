// 各种屏幕下游玩所需的控件是否都在首屏、是否溢出、触控目标大小。可存截图。
import path from 'node:path';
import fs from 'node:fs';
import {launch,testPage} from './cdp.mjs';
const views=[[320,568],[360,640],[375,667],[390,844],[412,915],[390,700],[568,320],[667,375],[844,390],[915,412],[768,1024],[1024,768],[1280,720],[1440,900],[1920,1080]];
(async()=>{
  const shots=process.argv[2];
  const url=testPage();
  if(shots)fs.mkdirSync(shots,{recursive:true});
  const b=await launch();
  try{
    await Promise.all(views.map(async([w,h])=>{
      const p=await b.page({w,h,dpr:w<1000?2:1,mobile:w<1000});await p.goto(url);await p.ready();
      const r=await p.run(async()=>{
        document.querySelector('[data-level=hard]').click();document.getElementById('auto').checked=true;__t.reset();__t.position=8;await __t.toggle();
        await new Promise(r=>setTimeout(r,900));
        const W=document.documentElement.clientWidth,H=innerHeight,R=id=>document.getElementById(id).getBoundingClientRect();
        const out=[];
        for(const id of ['stage','left','right','play'])if(R(id).bottom>H+1||R(id).right>W+1||R(id).left<-1)out.push(id+' 出屏 '+Math.round(R(id).bottom-H));
        const pad=document.querySelector('#left button').getBoundingClientRect(),s=R('stage');
        return {横向溢出:document.documentElement.scrollWidth-W,出首屏:out,舞台:[Math.round(s.width),Math.round(s.height)],键px:Math.round(pad.width),页面高:document.documentElement.scrollHeight-H};
      });
      if(shots)await p.shot(path.join(shots,w+'x'+h+'.png'));
      console.log(w+'x'+h,JSON.stringify(r),p.errors.slice(0,1).join(''));
      await p.close();
    }));
  }finally{await b.close();}
})().catch(e=>{console.error(e);process.exit(1);});
