// The demo is synthesized in memory. The other three songs use local analysis caches.
import assert from 'node:assert/strict';
import {demo} from '../src/songs/demo-synth.js';
import {fromMono} from '../src/analysis/arrange.js';
import {designChart,finishCharts,layoutChart,chartActions} from '../src/chart/patterns.js';
import {LEFT,RIGHT,keysFor,createJudge} from '../src/play/input.js';
import {createScore,makeScorePlan} from '../src/play/score.js';
const levels=['easy','normal','hard'],seeds=32;

function demoCharts(){
  const d=demo();
  assert.equal(d.sr,22050);
  const mono=Float32Array.from({length:d.pcm.length>>1},(_,i)=>(d.pcm[2*i]+d.pcm[2*i+1])*.5);
  const raw=fromMono(mono,11025), designed=finishCharts(raw);
  for(const level of levels)assert.deepEqual(designed.charts[level],designChart(raw.charts[level],level,raw.bpm));
  return designed;
}

// A seeded route can move and relabel targets, without changing any musical event.
function structural(notes,base){
  assert.equal(notes.length,base.length);
  const permutations=new Map();
  let extended=0;
  for(const [i,n] of notes.entries()){
    const anchor=base[i],prev=notes[i-1];
    for(const field of ['type','t','end','carryUntil','pitch','source','roll','step','pickup','slot','phrase']){
      assert.equal(n[field],anchor[field],'changed '+field+' at '+i);
    }
    assert.ok(n.x>=0&&n.x<=1&&n.y>=0&&n.y<=1);
    assert.ok(!prev||n.t>prev.t);
    if(!permutations.has(n.phrase))permutations.set(n.phrase,new Map());
    const remap=permutations.get(n.phrase);
    for(const prop of ['k','other']){
      const a=anchor[prop],b=n[prop];
      assert.equal(a==null,b==null);
      if(a==null)continue;
      assert.ok(Number.isInteger(b)&&b>=0&&b<4);
      if(remap.has(a))assert.equal(remap.get(a),b);
      else {
        assert.ok(![...remap.values()].includes(b),'two logical directions collapsed');
        remap.set(a,b);
      }
    }
    if(n.other!=null){
      assert.equal(n.type,'pair');assert.notEqual(n.other,n.k);
      assert.deepEqual(keysFor(n),[LEFT[n.k],RIGHT[n.other]]);
    }
    if(n.roll){
      assert.ok(n.roll>=3&&n.step>=0&&n.step<n.roll);
      const start=i-n.step;
      for(let j=0;j<n.roll;j++){
        const p=notes[start+j];
        assert.ok(p&&p.type==='tap'&&p.step===j&&p.roll===n.roll&&!p.carryUntil);
        assert.ok(p.k===n.k && p.phrase===n.phrase,'split alternating run');
      }
    }
    if(n.pickup){
      assert.ok(n.type==='hold'&&prev?.type==='tap'&&!prev.roll&&!prev.carryUntil);
      assert.ok(n.k===prev.k&&n.phrase===prev.phrase,'split tap and hold');
    }
    if(n.type==='hold'){
      assert.ok(n.end>n.t && (!notes[i+1]||notes[i+1].t>n.end));
      extended+=Math.floor((n.end-n.t)*10+1e-7)*10;
    }
    if(n.carryUntil!=null){
      assert.ok(n.type==='tap'&&!n.roll&&n.carryUntil>n.t);
      let inner=0;
      for(let j=i+1;j<notes.length&&notes[j].t<n.carryUntil;j++){
        const p=notes[j];
        assert.ok(p.type==='tap'&&!p.roll&&!p.carryUntil&&p.phrase===n.phrase);
        assert.notEqual(p.k,n.k);
        inner++;
      }
      assert.ok(inner>=1,'carry has no playable second-hand tap');
      extended+=Math.floor((n.carryUntil-n.t)*10+1e-7)*10+200;
    }
  }
  return extended;
}

// Run every chart with both starting hands, including reversed order on mixed chords.
function replay(notes,level,plan,mirror,extended){
  const book=createScore(notes,level,false,plan);
  const active=[null,null],credited=new Set();
  const g=createJudge(notes,e=>book.finish(g.at-1,e),e=>book.head(g.at,e),e=>{
    assert.ok(e.full&&!credited.has(e.index));
    credited.add(e.index);
    assert.ok(book.creditCarry(e)>=200);
  });
  const actions=chartActions(notes,mirror?n=>keysFor(n).reverse():keysFor);
  for(const a of actions){
    const side=LEFT.includes(a.key)?0:1;
    if(a.up){
      assert.equal(active[side],a.key);
      g.up(a.key,a.t);active[side]=null;
    }else{
      assert.equal(active[side],null,'a hand is still occupied at '+a.t);
      assert.ok(keysFor(notes[a.index]).includes(a.key));
      active[side]=a.key;g.down(a.key,a.t);
    }
  }
  g.advance(actions.at(-1).t+1);
  assert.deepEqual(active,[null,null]);
  assert.ok(!g.part&&!g.held&&!g.carry&&!g.keys.size&&!g.miss&&g.hit===notes.length);
  assert.equal(credited.size,notes.filter(n=>n.carryUntil).length);
  const s=book.summary();
  assert.deepEqual(s.counts,[plan.total,0,0,0,0]);
  assert.equal(s.rank,'SSS');
  assert.equal(s.score,1e6);
  assert.equal(s.skill,notes.filter(n=>n.carryUntil).length);
  return s.score;
}

function cases(song,{charts,bpm}){
  const rows=[];
  for(const [level,base] of Object.entries(charts)){
    const plan=makeScorePlan(base),before=structuredClone(base),unique=new Set();
    let score;
    for(let seed=0;seed<=seeds;seed++){
      try{
        const notes=seed?layoutChart(base,bpm,seed):base;
        assert.deepEqual(layoutChart(base,bpm,seed),notes,'seed is not reproducible');
        unique.add(JSON.stringify(notes.map(n=>[n.k,n.other,n.x,n.y])));
        const extended=structural(notes,before);
        assert.deepEqual(makeScorePlan(notes),plan,'chance or rank target changed');
        for(const mirror of [false,true]){
          const value=replay(notes,level,plan,mirror,extended);
          if(score==null)score=value;
          assert.equal(value,score,'full score changed');
        }
      }catch(error){
        error.message=song+' / '+level+' / seed '+seed+' — '+error.message;
        throw error;
      }
    }
    assert.deepEqual(base,before,'fixed chart was mutated');
    assert.equal(unique.size,seeds+1,'repeated layout on '+song+' '+level);
    const count=predicate=>base.filter(predicate).length;
    rows.push({song,level,targets:base.length,judgments:plan.total,score,
      holds:count(n=>n.type==='hold'),pickups:count(n=>n.pickup),
      runs:count(n=>n.roll&&n.step===0),carries:count(n=>n.carryUntil),mixedPairs:count(n=>n.other!=null)});
  }
  return rows;
}

const rows=cases('折返点',demoCharts());
assert.ok(rows.some(r=>r.mixedPairs)&&rows.some(r=>r.carries)&&rows.some(r=>r.runs));
if(rows.length===12)assert.ok(rows.some(r=>r.pickups));
const charts=rows.length*(seeds+1);
console.log(JSON.stringify({allCool:true,seeds,charts,replays:charts*2,rows}));
