// 快速连点、暂停续播、乱按、切难度、切后台和中断。检查时钟、分数不变量、节点与内存。
import {launch,testPage} from './cdp.mjs';
const COUNT=`(()=>{window.__n={live:0,made:0};const o=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(...a){__n.live++;__n.made++;this.addEventListener('ended',()=>__n.live--);return o.apply(this,a)};})();`;
(async()=>{
  const url=testPage({before:COUNT});
  const b=await launch();
  const log=(n,v)=>console.log(n,JSON.stringify(v));
  const each=async(name,fn,o={w:1280,h:800})=>{
    const p=await b.page(o);await p.goto(url);await p.ready();
    try{const r=await fn(p);log(name,{...r,错误:[...new Set(p.errors.map(e=>e.split('\n').slice(0,2).join(' ')))]});}catch(e){log(name,{崩溃:e.message.split('\n')[0],错误:p.errors.slice(0,2)});}
    await p.close();
  };
  try{
    await Promise.all([
      each('连点播放 200 次',p=>p.run(async()=>{
        for(let i=0;i<200;i++){document.getElementById('play').click();if(i%3===0)await new Promise(r=>setTimeout(r,8));}
        await new Promise(r=>setTimeout(r,300));if(__t.playing)await __t.toggle();
        for(let i=0;i<30&&__n.live;i++)await new Promise(r=>setTimeout(r,100));return {残留声音:__n.live,playing:__t.playing};
      })),
      each('暂停续播 40 次的位置漂移',p=>p.run(async()=>{
        document.getElementById('practice').checked=true;__t.reset();
        const jump=[];
        for(let i=0;i<40;i++){await __t.toggle();await new Promise(r=>setTimeout(r,60));const a=__t.toSong();__t.pause();const c=__t.toSong();jump.push(c-a);}
        return {最大跳变ms:Math.max(...jump.map(x=>Math.abs(x)*1000)).toFixed(1),残留声音:__n.live};
      })),
      each('随机乱按 12 秒 + 切难度',p=>p.run(async()=>{
        document.getElementById('practice').checked=true;__t.reset();await __t.toggle();
        const K=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowLeft','ArrowDown','ArrowRight'];let n=0,bad=[];const end=performance.now()+12000;
        while(performance.now()<end){
          const k=K[Math.random()*8|0],type=Math.random()<.5?'keydown':'keyup';
          window.dispatchEvent(new KeyboardEvent(type,{code:k,bubbles:true}));n++;
          const s=__t.book.state;
          if(s.counts.reduce((a,b)=>a+b,0)!==s.judged||s.good>s.judged||!Number.isFinite(s.score)||s.energy<0||s.energy>100)bad.push({...s});
          if(Math.random()<.0003)document.querySelectorAll('[data-level]')[Math.random()*3|0].click();
          if(!__t.playing&&!__t.done&&Math.random()<.1)await __t.toggle();
          if(n%4===0)await new Promise(r=>setTimeout(r,1));
        }
        const v=__t.book.state;return {按键事件:n,不变量破坏:bad.length,judged:v.judged,声音总数:__n.made,同时存活:__n.live};
      })),
      each('整曲演示到结算再重试',p=>p.run(async()=>{
        document.getElementById('auto').checked=true;__t.reset();__t.position=20;await __t.toggle();
        const t=performance.now();while(!__t.done&&performance.now()-t<12000)await new Promise(r=>setTimeout(r,50));
        const done=__t.done,shown=!document.getElementById('results').hidden;
        document.getElementById('retry').click();await new Promise(r=>setTimeout(r,400));
        return {done,shown,重试后播放:__t.playing,特效残留:!document.getElementById('results').hidden};
      })),
      each('系统中断音频（来电、抢占）',p=>p.run(async()=>{
        document.getElementById('auto').checked=true;__t.reset();await __t.toggle();await new Promise(r=>setTimeout(r,1500));
        await __t.ac.suspend();const a=__t.toSong();await new Promise(r=>setTimeout(r,800));
        const stuck=__t.playing,b=__t.toSong();if(__t.playing)__t.pause();
        await __t.toggle();await new Promise(r=>setTimeout(r,500));
        return {中断后仍显示播放中:stuck,冻结:b===a,可恢复:__t.playing&&__t.toSong()>a};
      })),
      each('失焦时按住键',p=>p.run(async()=>{
        document.getElementById('practice').checked=true;__t.reset();await __t.toggle();
        window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyD'}));
        window.dispatchEvent(new Event('blur'));const paused=!__t.playing,held=__t.g.keys.size;
        await __t.toggle();return {paused,残留按键:held,续播:__t.playing};
      })),
      each('重复导入内存',async p=>{
        const heap=async()=>{await p.cmd('HeapProfiler.collectGarbage');return (await p.cmd('Runtime.getHeapUsage')).usedSize;};
        const a=await heap();await p.run(async()=>{for(let i=0;i<25;i++)await __t.load(null);});const c=await heap();
        return {增长KB:Math.round((c-a)/1024)};
      }),
      each('音频时钟步进',p=>p.run(async()=>{
        await __t.toggle();await new Promise(r=>setTimeout(r,300));
        const steps=[];let last=__t.ac.currentTime,end=performance.now()+2500,raw=[],prev=0,prevT=0;
        await new Promise(done=>{function f(now){const s=__t.toSong();if(prevT)raw.push((s-prev)*1000-(now-prevT));prev=s;prevT=now;performance.now()<end?requestAnimationFrame(f):done();}requestAnimationFrame(f);});
        while(steps.length<60){const v=__t.ac.currentTime;if(v!==last){steps.push(v-last);last=v;}if(performance.now()>end+2000)break;if(Math.random()<.001)await 0;await new Promise(r=>setTimeout(r));}
        const rms=Math.sqrt(raw.reduce((a,b)=>a+b*b,0)/raw.length);
        return {每步ms:(1000*Math.max(...steps)).toFixed(1),歌曲时钟逐帧抖动RMSms:rms.toFixed(2),最大ms:Math.max(...raw.map(Math.abs)).toFixed(1)};
      }))
    ]);
  }finally{await b.close();}
})().catch(e=>{console.error(e);process.exit(1);});
