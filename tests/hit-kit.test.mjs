// node hit-kit.test.cjs  检查新音色的波形、跟调、跟响度、预约播放和声部上限。
import assert from 'node:assert/strict';
import {renderHit,renderMallet,songScale,noteTone,loudnessCurve,hitLevel,hitBank,KIT_LEVELS,hitLayers,PARTS,MUSIC_GAIN} from '../src/audio/hit-kit.js';
const rms=(a,n)=>Math.sqrt(a.slice(0,n).reduce((s,x)=>s+x*x,0)/n);
for(const sr of [22050,44100,48000]){
  for(const kit of ['wood','shaker'])for(const kind of ['tap','double','wrong'])for(let v=0;v<4;v++){
    const a=renderHit(kit,kind,v,sr),peak=a.reduce((m,x)=>Math.max(m,Math.abs(x)),0);
    assert(a.every(Number.isFinite));assert(Math.abs(a[0])<.02&&Math.abs(a.at(-1))<1e-6);
    assert(peak>.05&&peak<=.34,kit+kind+peak);assert(rms(a,Math.round(sr*.02))>.03);
    assert.deepEqual(a,renderHit(kit,kind,v,sr));
  }
  for(const name of PARTS)for(let v=0;v<4;v++){
    const a=renderHit('part',name,v,sr),peak=a.reduce((m,x)=>Math.max(m,Math.abs(x)),0);
    assert(a.every(Number.isFinite)&&peak>.05&&peak<=.34&&Math.abs(a[0])<.02&&Math.abs(a.at(-1))<1e-6,name);
  }
  const m=renderMallet(sr);let up=0;for(let i=Math.round(sr*.01);i<sr*.06;i++)if(m[i]<=0&&m[i+1]>0)up++;
  assert(Math.abs(up/.05-1046.5)<25);
}
// 任意移调后，识别的调跟着走，音效只落在调内。
const tune=[0,4,7,5,2,4,0,9,7,11,0,0];
for(let shift=0;shift<12;shift++){
  const notes=tune.map((p,i)=>({t:i*.4,end:i*.4+(p===0?.38:.2),pitch:60+shift+p+.12}));
  const s=songScale(notes);assert.equal(s.tonic,shift);assert(Math.abs(s.tune-.12)<1e-6);
  notes.forEach((_,i)=>assert.equal(noteTone(notes,i,s),(shift+tune[i])%12));
  assert(s.set.has(noteTone([{t:0,pitch:61+shift}],0,s)));
}
assert.equal(songScale([{t:0,end:0,pitch:null}]).tune,0);
// 安静段的打击音更轻，且有上下限。
const wave=new Float32Array(44100*20);for(let i=0;i<wave.length;i++)wave[i]=(i<wave.length/2?.03:.6)*Math.sin(i*.35);
const curve=loudnessCurve({sampleRate:44100,getChannelData:()=>wave});
assert(hitLevel(curve,4).rms<hitLevel(curve,16).rms*.6);
for(const t of [-3,0,4,16,20,99]){const v=hitLevel(curve,t);assert(v.rms>=.035&&v.rms<=1&&v.peak>=.14&&v.peak<=1);}
assert(hitLevel(null,1).rms>0);assert(Math.abs(hitLevel(curve,17).rms-.6/Math.SQRT2)<.01);
function fake(){
  const param=v=>({value:v,setValueAtTime(){},linearRampToValueAtTime(){}});
  const node=o=>({connect(d){this.to=d;},disconnect(){},...o});
  const ac={currentTime:0,sampleRate:22050,destination:{},started:[],createBuffer:(c,n)=>{const d=new Float32Array(n);return {getChannelData:()=>d};},
    createGain:()=>node({gain:param(1)}),createBiquadFilter:()=>node({frequency:param(1)}),
    createBufferSource:()=>node({playbackRate:param(1),start(t){this.at=t;ac.started.push(this);},stop(t){this.stopped=t;}})};
  return ac;
}
// 分层音色：四种图形各不相同，叠加后总能量不变。
for(const kit of ['groove','band']){
  const sets=[0,1,2,3].map(k=>JSON.stringify(hitLayers(kit,'tap',{k})));assert.equal(new Set(sets).size,4);
  for(const kind of Object.keys(KIT_LEVELS))for(const hot of [false,true])for(const slot of [0,2])for(let k=0;k<4;k++){
    const rows=hitLayers(kit,kind,{k,slot,hot});if(kind==='wrong'){assert.equal(rows,null);continue;}
    assert(rows.length<=4&&Math.abs(rows.reduce((s,x)=>s+x[1]**2,0)-1)<1e-9);assert(rows.every(x=>PARTS.includes(x[0])));
  }
  assert.notDeepEqual(hitLayers(kit,'tap',{roll:4,step:0}),hitLayers(kit,'tap',{roll:4,step:1}));
}
const ac=fake(),bank=hitBank(ac);bank.setKit('wood');
for(const kind of Object.keys(KIT_LEVELS)){
  ac.currentTime+=1;const n=ac.started.length;bank.play(kind,0,0,{tone:7});
  assert.equal(ac.started.length-n,KIT_LEVELS[kind][1]?2:1,kind);
}
ac.currentTime=50;ac.started.length=0;bank.play('tap',0,0,{when:50.2});assert.equal(ac.started[0].at,50.2);
// 偏早偏晚只变闷变轻，不再变调。
for(const q of [2,3]){ac.currentTime+=1;ac.started.length=0;bank.play('star',0,q,{tone:5});assert.equal(ac.started.length,1);assert.equal(ac.started[0].playbackRate.value,1);}
for(let i=0;i<60;i++){ac.currentTime+=.05;bank.play('double',0,0,{});}
assert(ac.started.filter(v=>v.stopped===undefined).length<=22);
bank.enable(false);let n=ac.started.length;bank.play('tap');assert.equal(ac.started.length,n);bank.enable(true);
bank.setVolume(0);bank.play('tap');assert.equal(ac.started.length,n);bank.setVolume(1);
ac.currentTime+=1;bank.setKit('classic');assert(!bank.scheduled);bank.play('tap');assert.equal(ac.started.length,n+1);
for(const kit of ['groove','band']){bank.setKit(kit);ac.currentTime+=1;ac.started.length=0;bank.play('double',1,0,{tone:3});assert.equal(ac.started.length,4);ac.currentTime+=1;ac.started.length=0;bank.play('wrong');assert.equal(ac.started.length,1);}
// 单打起音的响度等于歌曲当前响度乘以设定比例，特别尖的声音不超过歌曲峰值。
for(const kit of ['groove','band','shaker','wood'])for(const ratio of [.95,.4])for(let k=0;k<4;k++){
  bank.setKit(kit);bank.setVolume(ratio);ac.currentTime+=1;ac.started.length=0;bank.play('tap',k,0,{level:{rms:.15,peak:.6},k});
  let top=0,sum=0;for(let i=0;i<9000;i++){let v=0;for(const h of ac.started)v+=(h.buffer.getChannelData(0)[i]||0)*h.to.gain.value;top=Math.max(top,Math.abs(v));if(i<882)sum+=v*v;}
  const loud=Math.sqrt(sum/882)/(.15*MUSIC_GAIN),high=top/(.6*MUSIC_GAIN);
  assert(Math.abs(loud-ratio)<.002||loud<ratio&&Math.abs(high-2.2*ratio)<.002,kit+k+' '+loud+' '+high);
}
console.log('hit-kit ok');
