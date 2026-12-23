// node sfx.test.cjs  用内存中的 AudioContext 替身检查缓冲区、增益和播放时序。
import assert from 'node:assert/strict';
import {feedbackBank} from '../src/audio/sfx.js';
function context(sr) {
  return {
    sampleRate:sr, currentTime:0, destination:{}, started:[], buffers:0,
    createBuffer(channels,n,rate){
      assert.equal(channels,1);assert.equal(rate,sr);
      const samples=new Float32Array(n);this.buffers++;
      return {duration:n/sr,getChannelData:()=>samples};
    },
    createGain(){
      return {
        gain:{value:1,setValueAtTime(v){this.value=v;},
          linearRampToValueAtTime(v,t){this.ramp={value:v,t};}},
        connect(dest){this.dest=dest;},disconnect(){this.dest=null;}
      };
    },
    createBufferSource(){
      const ac=this;
      return {
        playbackRate:{value:1},
        connect(g){this.g=g;},disconnect(){this.disconnected=true;},
        start(t){assert.equal(t,ac.currentTime);assert.equal(this.g.dest,ac.destination);ac.started.push(this);},
        stop(t){assert.equal(this.stopped,undefined);this.stopped=t;}
      };
    }
  };
}
// Check the note in the rendered audio, including upward movement at the end.
function strongestNote(data,sr){
  const tones=[1175,1319,1480,1760,1976,2349];
  let strongest=0,best=0;
  for(const hz of tones){
    const step=2*Math.PI*hz/sr;
    let x=0,y=0;
    for(let i=0;i<Math.round(sr*.025);i++){
      x+=data[i]*Math.cos(step*i);y+=data[i]*Math.sin(step*i);
    }
    const power=x*x+y*y;
    if(power>best){best=power;strongest=hz;}
  }
  return strongest;
}
const stars=['star','link','twinStar','linkEnd'];
const checked=[];
for(const sr of [22050,44100,48000,96000]){
  const ac=context(sr), start=performance.now(),bank=feedbackBank(ac);
  const built=+(performance.now()-start).toFixed(2);
  assert.equal(ac.buffers,29,'首次按键前合成所有音效');
  const peak={}, rms={}, cache=[], byKind={};
  for(const kind of ['tap','double','start','finish','key','wrong','select','clear','perfect','fail',...stars]){
    const variants=['tap','double','start','finish','link'].includes(kind)?4:1;
    byKind[kind]=[];
    for(let k=0;k<variants;k++){
      ac.currentTime+=1.5;
      const before=ac.started.length;
      bank.play(kind,k);
      assert.equal(ac.started.length,before+1,kind+' 只播放一次');
      const voice=ac.started.at(-1),b=voice.buffer,data=b.getChannelData(0);
      assert.equal(voice.g.gain.value,1);
      assert.ok(b.duration>0 && b.duration<=1);
      assert.ok(data[0]===0 && data.at(-1)===0);
      let p=0,sum=0;
      const attack=Math.round(sr*.02);
      for(let i=0;i<data.length;i++){
        p=Math.max(p,Math.abs(data[i]));
        if(i<attack)sum+=data[i]**2;
      }
      assert.ok(p>.04 && p+.66<1,kind+' 单声部峰值');
      const first20=Math.sqrt(sum/attack);
      assert.ok(first20>.004 && first20<.22,kind+' 起音响度');
      if(stars.includes(kind)){
        assert.ok(b.duration<=.13 && p<peak.tap && first20<rms.tap,kind+' 短音且轻于普通单打');
        if(kind==='link')assert.equal(strongestNote(data,sr),[1175,1319,1480,1760][k]);
        if(kind==='linkEnd')assert.equal(strongestNote(data,sr),2349);
      }
      if(!k){peak[kind]=+p.toFixed(3);rms[kind]=+first20.toFixed(4);}
      cache.push(b);
      byKind[kind].push(b);
      voice.onended();
      assert.ok(voice.disconnected && !voice.g.dest);
    }
  }
  assert.equal(new Set(cache).size,29);
  assert.ok(peak.double>peak.tap && peak.wrong<peak.tap*.55 && peak.key<peak.wrong);
  assert.ok(peak.link<peak.star && peak.star<peak.twinStar && peak.link<peak.linkEnd);
  for(const [grade,rate,gain] of [[1,1,1],[2,.86,.78],[3,.73,.61]]){
    for(const kind of ['tap',...stars]){
      ac.currentTime+=.3;bank.play(kind,2,grade);
      const key=ac.started.at(-1);assert.equal(key.buffer,byKind[kind][2]||byKind[kind][0]);
      assert.equal(key.playbackRate.value,rate);assert.equal(key.g.gain.value,gain);key.onended();
    }
  }
  const silent=()=>{
    const n=ac.started.length;bank.enable(false);bank.play('clear');bank.play('tap');
    for(const kind of stars)bank.play(kind);
    assert.equal(ac.started.length,n);bank.enable(true);
  };
  silent();
  const cut=v=>{
    assert.ok(v.stopped>=ac.currentTime && v.stopped<=ac.currentTime+.00401);
    assert.deepEqual(v.g.gain.ramp,{value:0,t:v.stopped});
    v.onended();
  };
  bank.play('perfect');const jingle=ac.started.at(-1);
  ac.currentTime+=.021;bank.play('fail');cut(jingle);
  const fail=ac.started.at(-1);ac.currentTime+=.043;bank.play('tap');cut(fail);
  const tap=ac.started.at(-1);bank.stop();bank.stop();cut(tap);
  bank.play('clear');const clear=ac.started.at(-1);silent();cut(clear);
  const chainStart=ac.started.length;
  for(let k=0;k<5;k++){
    ac.currentTime+=.08;
    if(k===4)bank.play('linkEnd');else bank.play('link',k);
    assert.equal(ac.started.at(-1).buffer,k===4?byKind.linkEnd[0]:byKind.link[k]);
  }
  assert.equal(ac.started.length-chainStart,5);
  bank.stop();
  for(const v of ac.started.slice(chainStart))cut(v);
  bank.play('twinStar');const twin=ac.started.at(-1);silent();cut(twin);
  const prior=ac.started.length;
  for(let i=0;i<96;i++){
    ac.currentTime+=.15;bank.play('tap',i%4);
    const v=ac.started.at(-1);
    assert.equal(v.buffer,cache[i%4]);assert.equal(v.g.gain.value,1);v.onended();
  }
  assert.equal(ac.started.length-prior,96);
  for(let i=0;i<24;i++)bank.play('key');
  assert.equal(ac.started.length-prior,96); // 同帧空打不盖住有效打击。
  ac.currentTime+=.10;
  bank.play('key');const key=ac.started.at(-1);
  bank.play('double');const pair=ac.started.at(-1);
  assert.ok(pair.buffer===cache[4] && peak.key+pair.g.gain.value*peak.double+.66<1);
  bank.stop();cut(key);cut(pair);
  assert.equal(ac.buffers,cache.length);
  checked.push({sr,built_ms:built,buffers:ac.buffers,peak,first20msRms:rms});
}
console.log(JSON.stringify({ok:true,checked}));
