// 谱面文件：来回转换、恶意内容、对齐到另一份音频。
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {demo} from '../src/songs/demo-synth.js';
import {createPrint,matchPrint,samplePrint} from '../src/songs/align.js';
import {packChart,readChart,shiftChart} from '../src/songs/chart-file.js';

const analysis=JSON.parse(readFileSync(new URL('../src/songs/charts/turning-point.json',import.meta.url),'utf8'));
const d=demo(),print=pcm=>{const m=createPrint(d.sr);m.add(pcm,0,pcm.length);return m.finish();};
const own=print(d.pcm),packed=()=>JSON.parse(JSON.stringify(packChart({title:'测试',duration:analysis.duration,analysis,print:own})));

test('A chart survives the trip unchanged',()=>{
  const back=readChart(packed());
  assert.deepEqual(JSON.parse(JSON.stringify(back.analysis.charts)),analysis.charts);
  assert.equal(back.analysis.bpm,analysis.bpm);
  assert.equal(matchPrint(back.print,own),0);
});
test('Hostile or broken files are refused',()=>{
  for(const change of [c=>{c.format='x';},c=>{c.version=2;},c=>{c.duration=1e9;},c=>{c.charts.hard=[];},c=>{c.charts.easy[0].k=9;},
    c=>{c.charts.easy[0].t='1';},c=>{c.charts.easy[1].t=null;},c=>{c.charts.normal.reverse();},c=>{c.charts.normal[0].type='<img>';},
    c=>{c.print=[];},c=>{c.print[0].data='%%%';},c=>{c.charts.hard=Array(20000).fill(c.charts.hard[0]);}]){
    const c=packed();change(c);assert.throws(()=>readChart(c),/谱面文件/);
  }
  for(const raw of [null,[],{},'x'])assert.throws(()=>readChart(raw),/谱面文件/);
  const c=packed();c.charts.easy[0].evil='<script>';c.charts.easy[0].__proto__x=1;
  assert(!('evil' in readChart(c).analysis.charts.easy[0]));
});
test('Extra silence, a trimmed start, level and noise are aligned within 5 ms',()=>{
  const pieces=samplePrint(own);
  for(const shift of [.5,-.35,1.234,3]){
    const n=Math.round(shift*d.sr),pcm=new Float32Array(d.pcm.length+n);let seed=7;
    for(let i=0;i<pcm.length;i++){seed=(seed*16807)%2147483647;pcm[i]=(d.pcm[i-n]||0)*.6+(seed/2147483647-.5)*.004;}
    const by=matchPrint(pieces,print(pcm));
    assert(by!==null&&Math.abs(by-shift)<.005,shift+' -> '+by);
    const moved=shiftChart(analysis,by);
    assert(Math.abs(moved.charts.hard.at(-1).t-analysis.charts.hard.at(-1).t-shift)<.005);
    assert(moved.charts.hard.every(x=>x.t>=0));
  }
});
test('Another tempo or another song does not match',()=>{
  const pieces=samplePrint(own);
  const fast=new Float32Array(Math.floor(d.pcm.length/1.03));for(let i=0;i<fast.length;i++)fast[i]=d.pcm[Math.floor(i*1.03)];
  const other=new Float32Array(d.pcm.length);let v=3;for(let i=0;i<other.length;i++){v=(v*16807)%2147483647;other[i]=(v/2147483647-.5)*Math.exp(-(i%9000)/900);}
  assert.equal(matchPrint(pieces,print(fast)),null);assert.equal(matchPrint(pieces,print(other)),null);
});
