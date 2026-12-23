// Run with node --test tests/score.test.mjs. Synthetic timings only, no audio or browser.
import assert from 'node:assert/strict';
import { createScore, makeScorePlan, rankFor, gradeIndex } from '../src/play/score.js';
import { createJudge } from '../src/play/input.js';

let passed = 0;
function check(name, fn) {
  try { fn(); passed++; }
  catch (error) { error.message = name + ' — ' + error.message; throw error; }
}
function chart(count) {
  return Array.from({length:count}, (_,i) => ({type:'tap',t:i+1,end:i+1,k:0,phrase:Math.floor(i/4)}));
}
function scoreOnly(notes, level='normal', practice=false) {
  return createScore(notes, level, practice, {...makeScorePlan(notes),chance:null,weight:makeScorePlan(notes).total});
}
const event = (time, ms=0, ok=true) => ({ok,err:ms/1000,t:time+ms/1000});
function consistent(s) {
  assert.equal(s.score,s.hitScore+s.comboScore+s.skillScore);
  assert.equal(s.judged,s.counts.reduce((a,b)=>a+b,0));
  assert.equal(s.good,s.counts[0]+s.counts[1]);
  assert.ok(0<=s.energy && s.energy<=100 && s.combo<=s.best && s.judged<=s.total && s.score<=1e6);
}

check('Timing windows and weights', () => {
  for(const [ms,idx] of [[0,0],[36,0],[36.01,1],[78,1],[78.01,2],[100,2],[100.01,3],[116,3],[116.01,4]]) {
    for(const sign of [1,-1]) assert.equal(gradeIndex(true,sign*ms/1000),idx);
  }
  assert.equal(gradeIndex(false,0),4);
  const s=createScore(chart(5)),seen=[];
  for(const [i,e] of [event(1),event(2,-55),event(3,88),event(4,111),event(5,0,false)].entries()){
    const before=s.state.hitScore;
    seen.push([s.finish(i,e).grade,s.state.hitScore-before]);
  }
  assert.deepEqual(seen,[['PERFECT',180000],['GREAT',144000],['GOOD',72000],['BAD',18000],['MISS',0]]);
  const report=s.summary();
  assert.deepEqual(report.counts,[1,1,1,1,1]);
  assert.deepEqual([report.good,report.combo,report.best,report.comboScore,report.early,report.late],[2,0,2,40000,1,2]);
  assert.ok(Math.abs(report.rate-46)<1e-9);
  report.counts[0]=100;
  assert.equal(s.summary().counts[0],1);
  consistent(s.summary());
});

check('Rank boundaries', () => {
  for(const [score,rank] of [[0,'D'],[599999,'D'],[600000,'C'],[700000,'B'],[800000,'A'],[899999,'A'],
    [900000,'S'],[950000,'SS'],[989999,'SS'],[990000,'SSS'],[1000000,'SSS']])assert.equal(rankFor(score,false),rank);
  assert.equal(rankFor(999999,true),'F');
});

check('Full marks are exactly 1,000,000 for any length; an all-GREAT run is an A', () => {
  for(const n of [1,3,7,19,57,99,333,1021])for(const [ms,want] of [[0,1e6],[50,820000]]){
    const s=createScore(chart(n));let last=0;
    for(let i=0;i<n;i++){s.finish(i,event(i+1,ms));assert.ok(s.state.score>=last);last=s.state.score;}
    const r=s.summary();
    assert.equal(r.score,want);assert.ok(r.full);assert.equal(r.flawless,!ms);
    assert.equal(r.rank,ms?'A':'SSS');assert.equal(r.next?.name,ms?'S':undefined);consistent(r);
  }
});

check('GOOD resets the combo and the best combo pays its share', () => {
  const s=scoreOnly(chart(10));
  for(let i=0;i<10;i++)s.finish(i,event(i+1,i===6?90:0));
  assert.deepEqual([s.state.best,s.state.combo,s.state.comboScore],[6,3,60000]);
  assert.equal(s.state.hitScore,846000);consistent(s.summary());
});

check('Highlight section stays inside whole phrases, counts both hold ends and doubles their weight', () => {
  assert.equal(makeScorePlan(chart(19)).chance,null);
  const notes=chart(72);
  for(let i=0;i<notes.length;i+=4){
    notes[i].type='pair';
    Object.assign(notes[i+3],{type:'hold',end:notes[i+3].t+.6});
  }
  const plan=makeScorePlan(notes), c=plan.chance;
  assert.equal(plan.total,90);
  assert.ok(c && c.l>0 && c.r<notes.length);
  assert.equal(c.l%4,0);assert.equal(c.r%4,3);
  assert.deepEqual([c.start,c.end,c.count],[notes[c.l].t,notes[c.r].end,(c.r-c.l+1)*5/4]);
  assert.equal(plan.weight,90+c.count);
  const run=miss=>{
    const s=createScore(notes);
    notes.forEach((note,i)=>{
      if(note.type==='hold') s.head(i,event(note.t));
      const out=s.finish(i,event(note.end,0,i!==miss));
      assert.equal(out.inChance,i>=c.l && i<=c.r);
    });
    assert.equal(s.finish(71,event(73)),null);
    consistent(s.summary());return s.summary();
  };
  assert.deepEqual([run(-1).score,run(-1).rank],[1e6,'SSS']);
  const lost=i=>900000-run(i).hitScore;
  assert.ok(Math.abs(lost(c.l)-2*lost(0))<=2);
});

check('The highlight section freezes energy', () => {
  const notes=chart(16),s=createScore(notes,'normal',false,{...makeScorePlan(notes),chance:{l:9,r:13,count:5},weight:21});
  for(let i=0;i<9;i++)s.finish(i,event(i+1,0,false));
  assert.equal(s.state.energy,6);
  for(const [i,ms] of [[9,140],[10,110],[11,85],[12,50],[13,0]]){
    assert.equal(s.finish(i,event(i+1,ms)).inChance,true);
    assert.equal(s.state.energy,6);
    assert.equal(s.state.failed,false);
  }
  assert.equal(s.finish(14,event(15)).inChance,false);
  assert.equal(s.state.energy,8);
  s.finish(15,event(16,0,false));
  assert.equal(s.state.energy,2);
  consistent(s.summary());
});

check('A hold is two judgements and a missed head loses both', () => {
  const s=createScore([{type:'hold',k:0,t:1,end:2}]);
  assert.equal(s.head(0,event(1)).phase,'head');assert.equal(s.head(0,event(1)),null);
  assert.equal(s.finish(0,event(2,50)).phase,'tail');
  assert.deepEqual([s.state.judged,s.state.score],[2,910000]);
  const m=createScore([{type:'hold',k:0,t:1,end:2}]);
  m.finish(0,event(1,150,false));
  assert.deepEqual([m.state.counts[4],m.state.judged,m.state.score],[2,2,0]);
});

check('Rollback restores the whole state', () => {
  const notes=chart(10);
  Object.assign(notes[9],{type:'hold',end:10.9});
  const s=createScore(notes);
  for(let i=0;i<9;i++)s.finish(i,event(i+1));
  const before=s.summary();
  s.head(9,event(10,-60));
  assert.equal(s.state.combo,10);
  s.undoHead();s.undoHead();
  assert.deepEqual(s.summary(),before);
  s.head(9,event(10));s.finish(9,event(10.9));
  const done=s.summary();
  assert.deepEqual([done.judged,done.combo,done.score],[11,11,1e6]);
  s.undoHead();
  assert.deepEqual(s.summary(),done);
  consistent(done);
});

check('Failure stops scoring; practice can recover from zero energy', () => {
  for(const [level,cost] of [['easy',4],['normal',6],['hard',8]]){
    const s=scoreOnly(chart(25),level);
    s.finish(0,event(1,105));assert.equal(s.state.energy,60-cost/2);
    s.finish(1,event(2,90));assert.equal(s.state.energy,60-cost/2);
    s.finish(2,event(3,0,false));assert.equal(s.state.energy,60-cost*1.5);
    for(let i=3;i<20;i++)s.finish(i,event(i+1,0,false));
    const failed=s.summary();
    assert.deepEqual([failed.energy,failed.rank,failed.clear],[0,'F',false]);
    assert.equal(s.finish(20,event(21)),null);
    assert.deepEqual(s.summary(),failed);
    consistent(failed);
  }
  const s=scoreOnly(chart(65),'normal',true);
  for(let i=0;i<11;i++)s.finish(i,event(i+1,0,false));
  assert.equal(s.state.energy,0);
  assert.equal(s.state.failed,false);
  s.finish(11,event(12,50));assert.equal(s.state.energy,1);
  for(let i=12;i<65;i++)s.finish(i,event(i+1));
  assert.equal(s.state.energy,100);
  consistent(s.summary());
});

check('Two physical keys make one score; partial pair and rewind do not overcount', () => {
  const notes=chart(3);
  notes[0].type=notes[1].type='pair';Object.assign(notes[2],{type:'hold',end:3.5});
  const s=createScore(notes);
  const g=createJudge(notes,e=>s.finish(g.at-1,e),e=>s.head(g.at,e));
  g.down('↑',.95);
  assert.equal(s.state.judged,0);
  g.down('W',1.02);
  assert.deepEqual([s.state.judged,s.state.score,s.state.early],[1,205000,1]);
  g.up('↑',1.04);g.up('W',1.05);
  g.down('W',2);g.advance(2.08);g.up('W',2.1);
  assert.equal(s.state.counts[4],1);
  const before=s.summary();
  g.down('↑',3);
  assert.equal(g.rewindHeld(),3);
  s.undoHead();
  assert.deepEqual(s.summary(),before);
  g.down('W',3);g.up('W',3.5);
  const r=s.summary();
  assert.deepEqual(r.counts,[2,1,0,0,1]);
  assert.deepEqual([r.total,r.judged,r.score],[4,4,680000]);
  consistent(r);
});
console.log(passed+' scoring regression groups passed');
