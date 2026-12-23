// 旧内核、沙箱和被禁能力。每种情况打开打包页，跑一段演示，记录是否还能正常玩。
import {launch,testPage} from './cdp.mjs';
const cases={
  '基准':'',
  '无 roundRect（Safari 15、Chrome 98 及更早）':'delete CanvasRenderingContext2D.prototype.roundRect;',
  '无 findLast（Chrome 96 及更早）':'delete Array.prototype.findLast;delete Array.prototype.findLastIndex;',
  '无 Array.at（Chrome 91 及更早）':'delete Array.prototype.at;delete Float32Array.prototype.at;',
  '无 outputLatency（iOS）':'delete AudioContext.prototype.outputLatency;',
  '禁用 localStorage':'Object.defineProperty(window,"localStorage",{get(){throw new DOMException("x","SecurityError")}});',
  '禁用 Worker':'window.Worker=function(){throw Error("blocked")};',
  '无 IndexedDB':'Object.defineProperty(window,"indexedDB",{value:undefined});',
    '无 ResizeObserver':'delete window.ResizeObserver;',
  '无 showModal':'delete HTMLDialogElement.prototype.showModal;',
  'AudioContext.resume 永不返回':'AudioContext.prototype.resume=()=>new Promise(()=>{});'
};
(async()=>{
  const b=await launch();let bad=0;
  try{
    await Promise.all(Object.entries(cases).map(async([name,before],i)=>{
      const url=testPage({before});
      const p=await b.page({w:390,h:844,dpr:2,mobile:true});await p.goto(url);
      let r;
      try{
        await p.ready();
        r=await p.run(async()=>{
          document.querySelector('[data-level=hard]').click();
          document.getElementById('auto').checked=true;__t.reset();__t.position=3;
          const box={};
          try{document.getElementById('starOpen').click();document.getElementById('starLab').close?.();}catch(e){box.dialog=e.message;}
          document.getElementById('play').click();
          await new Promise(r=>setTimeout(r,4000));
          const s=__t.book.state;
          return {...box,playing:__t.playing,judged:s.judged,combo:s.combo,notice:document.getElementById('notice').textContent};
        });
      }catch(e){r={fatal:e.message.split('\n')[0]};}
      const ok=name.includes('永不返回')?/再点一次/.test(r.notice||''):r.playing&&r.judged>3&&r.judged===r.combo&&!p.errors.length;if(!ok)bad++;
      console.log((ok?'通过 ':'失败 ')+name,JSON.stringify(r),[...new Set(p.errors.map(e=>e.split('\n')[0]))].slice(0,3).join(' | '));
      await p.close();
    }));
  }finally{await b.close();}
  if(process.argv.includes('--strict')&&bad)process.exitCode=1;
})().catch(e=>{console.error(e);process.exit(1);});
