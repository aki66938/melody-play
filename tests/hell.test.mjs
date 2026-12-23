// 地狱难度：节奏和挑战档一样，方向逐个随机，每首歌的固定谱不变，自动演奏能拿满分。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {chartFor,chartActions} from '../src/chart/patterns.js';
import {starChart} from '../src/chart/stars.js';
import {createScore} from '../src/play/score.js';
import {createJudge,keysFor} from '../src/play/input.js';
import {readChart} from '../src/songs/chart-file.js';

const root=new URL('../songs/',import.meta.url);
const songs=fs.readdirSync(root).filter(id=>fs.existsSync(new URL(id+'/chart.json',root)))
  .map(id=>({id,...readChart(JSON.parse(fs.readFileSync(new URL(id+'/chart.json',root))))}));

test('Hell keeps the rhythm of the hardest chart and draws each direction on its own',()=>{
  const opening=new Set();
  for(const {id,analysis} of songs){
    const base=analysis.charts.hard,before=structuredClone(base),notes=chartFor(analysis,'hell');
    assert.deepEqual(base,before);assert.deepEqual(chartFor(analysis,'hell'),notes);
    assert.deepEqual(notes.map(n=>[n.t,n.end,n.type,n.carryUntil]),base.map(n=>[n.t,n.end,n.type,n.carryUntil]));
    const count=[0,0,0,0],after=[0,0,0,0];
    notes.forEach((n,i)=>{count[n.k]++;if(i)after[(n.k-notes[i-1].k+4)%4]++;assert(!n.roll&&n.other!==n.k);
      if(n.carryUntil)for(let j=i+1;j<notes.length&&notes[j].t<=n.carryUntil;j++)assert.notEqual(notes[j].k,n.k);});
    for(const v of [...count,...after])assert(Math.abs(v/notes.length-.25)<.1,id+' '+count+' / '+after);
    opening.add(notes.slice(0,12).map(n=>n.k).join(''));
    assert.notDeepEqual(chartFor(analysis,'hell',7).map(n=>n.k),notes.map(n=>n.k));
  }
  assert.equal(opening.size,songs.length);
});
test('A perfect run of every hell chart scores 1,000,000',()=>{
  for(const {id,duration,analysis} of songs)for(const seed of [0,1,99999])for(const stars of [false,true]){
    const raw=chartFor(analysis,'hell',seed),notes=stars?starChart(raw,'hell',analysis.bpm):raw,book=createScore(notes,'hell');
    const g=createJudge(notes,e=>book.finish(g.at-1,e),e=>book.head(g.at,e),e=>book.creditCarry(e));
    for(const a of chartActions(notes,keysFor)){if(a.up)g.up(a.key,a.t);else g.down(a.key,a.t);}
    g.advance(duration+1);assert.equal(book.summary().score,1e6,id+' '+seed);
  }
});
