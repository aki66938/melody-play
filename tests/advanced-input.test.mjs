// node advanced-input.test.cjs  Synthetic events in absolute chart seconds.
import assert from 'node:assert/strict';
import {createJudge,keysFor,LEFT,RIGHT} from '../src/play/input.js';
import {createScore,makeScorePlan} from '../src/play/score.js';
const tap=(t,k=0)=>({type:'tap',k,t,end:t});
const carry=(t,d=1,k=0)=>({...tap(t,k),carryUntil:t+d});
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,actual+' != '+expected);
let tests=0;
function check(label,run){
  try{run();tests++;}
  catch(e){e.message=label+' — '+e.message;throw e;}
}
function setup(notes,chance=null){
  const book=createScore(notes,'hard',false,{...makeScorePlan(notes),chance,weight:makeScorePlan(notes).total+(chance?.count||0)});
  const credits=[];
  const g=createJudge(notes,e=>book.finish(g.at-1,e),e=>book.head(g.at,e),
    e=>credits.push({event:e,points:book.creditCarry(e)}));
  return {book,credits,g};
}

for(let k=0;k<4;k++)for(let other=0;other<4;other++){
  const n={...tap(5,k),type:'pair',other},L=LEFT[k],R=RIGHT[other];
  check('Pair '+L+R,()=>{
    assert.deepEqual(keysFor(n),[L,R]);
    assert.deepEqual(keysFor({...n,other:null}),[L,RIGHT[k]]);
    assert.deepEqual(keysFor({...n,type:'tap'}),[L,RIGHT[k]]);
    for(const [a,b] of [[L,R],[R,L]]){
      const {book,g}=setup([n]);
      g.down(a,4.965);g.down(b,5.041); // Exactly 76 ms, worse offset is GREAT.
      assert.deepEqual([g.hit,g.miss,book.state.score,book.state.judged],[1,0,820000,1]);
      const late=setup([n]).g;
      late.down(a,4.965);late.down(b,5.0411);
      assert.equal(late.miss,1);
      const dropped=setup([n]).g;
      dropped.down(a,5);dropped.up(a,5.01);dropped.down(b,5.02);
      assert.equal(dropped.miss,1);
      const paused=setup([n]).g;
      paused.down(a,5);assert.equal(paused.rewindHeld(5.01),5);
      paused.down(b,5);paused.down(a,5.01);assert.equal(paused.hit,1);
      for(const wrong of LEFT+RIGHT){
        if(wrong===a||wrong===b)continue;
        const test=setup([n]);
        test.g.down(a,5);test.g.down(wrong,5.01);
        assert.deepEqual([test.g.hit,test.g.miss,test.book.state.judged],[0,1,1]);
      }
    }
  });
}

for(const [key,free] of [['W','↑'],['↑','W']]){
  check('Tap completes immediately and either hand stays free '+key,()=>{
    const notes=[carry(8,1.2),tap(8.3),tap(8.6,1),tap(9.4)];
    const {g,book,credits}=setup(notes);
    g.down(key,8);
    assert.deepEqual(g.carry,{key,index:0,n:notes[0],t:8});
    assert.deepEqual([g.at,g.held,g.hit,book.state.judged],[1,null,1,1]);
    g.down(key,8.3);assert.equal(g.at,1); // Already down. No repeat credit.
    g.down(free,8.3);g.up(free,8.37);
    const other=key==='W'?'→':'D';
    g.down(other,8.6);g.up(other,8.66);
    assert.equal(g.carry.key,key);
    g.advance(9.199);assert.equal(credits.length,0);
    g.advance(9.28);
    assert.equal(g.carry,null);assert.ok(g.keys.has(key));
    assert.equal(credits.length,1);assert.equal(credits[0].points,50000);
    const e=credits[0].event;
    assert.equal(e.full,true);near(e.seconds,1.2);near(e.t,9.2);
    assert.equal(book.creditCarry(e),0);
    g.up(key,9.31);g.down(key,9.4);g.up(key,9.45);g.advance(11);
    assert.equal(credits.length,1);
    const s=book.summary();
    assert.deepEqual([s.score,s.combo,s.total,s.judged,s.energy,s.rank],
      [1e6,4,4,4,68,'SSS']);
  });
}
check('Early press, late press, exact GREAT endpoints and release before the deadline',()=>{
  for(const [down,up,seconds,expected,full] of [
    [-.078,1,1,50000,true],[.078,1,.922,50000,true],[.05,.45,.4,20000,false],
    [-.05,.0999,.0999,4995,false],[0,.1,.1,5000,false],[0,.9999,.9999,49995,false],
    [0,1.23,1,50000,true],[-.07,-.04,0,0,false]
  ]){
    const {g,book,credits}=setup([carry(10)]);
    g.down('W',10+down);g.up('W',10+up);g.up('W',11.5);g.advance(12);
    assert.equal(credits.length,1);near(credits[0].event.seconds,seconds);
    assert.equal(credits[0].event.full,full);
    assert.deepEqual([credits[0].points,book.state.skillScore,g.miss,g.combo],[expected,expected,0,1]);
  }
});
check('No credit on GOOD, BAD, wrong key, missed onset or unplayed note',()=>{
  for(const [key,err] of [['↑',.07801],['↑',-.07801],['W',.112],['A',0],['W',.12]]){
    const n=carry(3),{g,book,credits}=setup([n]);
    const e={index:0,n,seconds:1,t:4,full:true};
    assert.equal(book.creditCarry(e),0);
    g.down(key,3+err);assert.equal(g.carry,null);
    g.up(key,4);g.advance(5);
    assert.deepEqual([credits.length,book.state.judged,book.state.skillScore,book.creditCarry(e)],[0,1,0,0]);
  }
  const {g,credits}=setup([{...tap(3),carryUntil:3}]);
  g.down('W',3);g.up('W',4);assert.equal(credits.length,0);
});
check('Pause credits only covered time and leaves the tap judged',()=>{
  const notes=[carry(92,1.5),tap(92.6,3)];
  const {book,g,credits}=setup(notes);
  g.down('↑',92.05);
  assert.equal(g.rewindHeld(92.45),null);
  assert.equal(g.carry,null);assert.equal(g.keys.size,0);
  assert.equal(g.at,1);assert.equal(book.state.skillScore,Math.round(50000*.4/1.5));
  g.rewindHeld(92.48);g.up('↑',92.5);g.down('A',92.6);g.advance(96);
  assert.deepEqual([g.hit,g.miss,book.state.combo,credits.length],[2,0,2,1]);
  const {event:e}=credits[0];
  assert.equal(e.full,false);near(e.t,92.45);near(e.seconds,.4);
  assert.equal(book.creditCarry({...e,t:93.5,seconds:1.45,full:true}),0);
});
check('Chance counts the tap once. Extension never doubles.',()=>{
  const n=carry(1,.6);
  const {g,book,credits}=setup([n],{l:0,r:0,count:1});
  g.down('↑',1);const before=book.summary();
  assert.equal(book.creditCarry({index:0,n:{...n},t:1.6,full:true,seconds:.6}),0);
  g.advance(1.6);g.up('↑',1.7);
  const after=book.summary();
  assert.deepEqual(after,{...before,skill:1,skillScore:50000,score:1e6,rank:'SSS',next:undefined});
  assert.deepEqual([after.judged,credits.length],[1,1]);
});
check('A later miss does not cancel the extension. Release does not repair the combo.',()=>{
  const {book,g,credits}=setup([carry(1),tap(1.5,2)]);
  g.down('W',1);g.advance(1.8);g.up('W',2);
  assert.deepEqual([g.miss,credits.length,book.state.score,book.state.combo,book.state.energy],[1,1,525000,0,54]);
});
check('Settlement is independent of mandatory hold rollback and the next pair',()=>{
  const notes=[carry(4,.6),{...tap(5,1),type:'hold',end:5.6},{...tap(6,1),type:'pair',other:0}];
  const {book,g,credits}=setup(notes);
  g.down('↑',4);g.up('↑',4.6);
  const prior=book.summary();
  g.down('→',5);book.undoHead();assert.equal(g.rewindHeld(5.3),5);
  assert.deepEqual(book.summary(),prior);
  g.down('D',5);g.up('D',5.6);g.down('↑',6);g.down('D',6.01);
  assert.deepEqual([book.state.judged,book.state.skillScore,book.state.score,credits.length],[4,50000,1e6,1]);
});
console.log(tests+' advanced input regression groups passed');
