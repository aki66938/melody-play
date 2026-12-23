// 演示的打击音是否准点、整体偏晚能否校准、音色面板能否切换并记住。
import assert from 'node:assert/strict';
import {launch,testPage} from './cdp.mjs';
const HOOK="window.__s=[];{const o=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(w,...a){__s.push({w,d:this.buffer.duration,now:this.context.currentTime});return o.call(this,w,...a)};}";
(async()=>{
  const shot=process.argv[2];
  const url=testPage({before:HOOK});
  const b=await launch();
  try{
    const p=await b.page({w:390,h:844,dpr:2,mobile:true});await p.goto(url);await p.ready();
    const demo=await p.run(async()=>{
      document.getElementById('auto').checked=true;__t.reset();await __t.toggle();
      while(__t.toSong()<7.3)await new Promise(r=>setTimeout(r,50));
      const m=__s.find(x=>x.d>5),zero=m.w-Math.min(0,__t.position)||0;__t.pause();
      const hits=__s.filter(x=>x.d<.2).map(x=>x.w),notes=__t.notes.filter(n=>n.t<7);
      const base=hits[0]-notes[0].t;
      return {未命中:notes.filter(n=>!hits.some(h=>Math.abs(h-base-n.t)<.002)).length,目标:notes.length,起始对齐ms:1000*(base-m.w-(m.w-m.w)),迟发:__s.filter(x=>x.d<.2&&x.w<=x.now).length};
    });
    console.log('演示音效',JSON.stringify(demo));assert.equal(demo.未命中,0);
    const late=()=>p.run(async()=>{
      document.getElementById('auto').checked=false;document.getElementById('practice').checked=true;
      document.querySelector('[data-level=easy]').getAttribute('aria-pressed')!=='true'&&document.querySelector('[data-level=easy]').click();
      __t.reset();await __t.toggle();
      const fire=(t,k)=>window.dispatchEvent(new KeyboardEvent(t,{code:({'↑':'ArrowUp','→':'ArrowRight','↓':'ArrowDown','←':'ArrowLeft'})[k]||'Key'+k}));let i=0;
      await new Promise(done=>{const id=setInterval(()=>{
        if(__t.done){clearInterval(id);return done();}
        const n=__t.notes[i];if(n&&__t.toSong()>=n.t+.04){const k='WDSA'[n.k];fire('keydown',k);setTimeout(()=>fire('keyup',k),30);i++;}},1);});
      const b=document.getElementById('syncFix'),r={显示:!b.hidden,文字:b.textContent,判定:__t.book.state.counts};
      if(!b.hidden)b.click();r.偏移=document.getElementById('offset').value;r.已存=localStorage.getItem('rhythm-play:offset');return r;
    });
    const a=await late(),c=await late();console.log('统一晚按 40ms',JSON.stringify(a));console.log('校准后同样按法',JSON.stringify(c));
    assert(a.显示&&!c.显示&&c.判定[0]>a.判定[0]);
    const kit=await p.run(async()=>{document.getElementById('toMenu').click();document.getElementById('soundOpen').click();document.querySelector('[data-kit=band]').click();await new Promise(r=>setTimeout(r,300));return [localStorage.getItem('rhythm-play:kit'),__t.bank.kit];});
    assert.deepEqual(kit,['band','band']);if(shot)await p.shot(shot);
    assert.equal(p.errors.length,0,p.errors[0]);console.log('音色切换与记忆通过');
  }finally{await b.close();}
})().catch(e=>{console.error(e);process.exit(1);});
