// node star-input.test.cjs  Test key edges and timestamps without audio or a browser.
import assert from 'node:assert/strict';
import {LEFT,RIGHT,createJudge,keysFor} from '../src/play/input.js';
const star=(star,t=1,type='tap')=>({star,type,t,end:t,k:0,other:type==='pair'?2:undefined});
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8);
const pulse=(g,key,t)=>{g.down(key,t);g.up(key,t+.001);};
function setup(...notes){
  const results=[];
  return {g:createJudge(notes,e=>results.push(e)),results};
}
let passed=0;
function check(label,test){
  try{test();passed++;}
  catch(err){err.message=label+' — '+err.message;throw err;}
}

for(const type of ['tap','pair']){
  for(const kind of ['single','link']){
    for(const key of LEFT+RIGHT)check(type+' '+kind+' '+key,()=>{
      const n=star(kind,1,type);
      assert.deepEqual(keysFor(n),['D','←']);
      const {g,results}=setup(n);
      pulse(g,key,.962);
      assert.deepEqual([g.hit,g.at,g.miss,g.part,g.carry,results.length],[1,1,0,null,null,1]);
      near(results[0].err,-.038);
    });
  }
  for(const left of LEFT)for(const right of RIGHT)for(const [a,b] of [[left,right],[right,left]]){
    check(type+' double '+a+' then '+b,()=>{
      const n=star('double',1,type);
      assert.deepEqual(keysFor(n),['D','←']);
      const {g,results}=setup(n);
      pulse(g,a,.95);
      assert.deepEqual(g.part,{key:a,t:.95});
      assert.equal(g.keys.size,0);
      pulse(g,b,1.026); // 76 ms. The first, early press has the greater error.
      g.advance(2);
      assert.deepEqual([g.hit,g.at,g.combo,g.miss,g.part,results.length],[1,1,1,0,null,1]);
      near(results[0].err,-.05);
      const later=setup(n);
      later.g.down(a,.99);later.g.down(b,1.06);
      assert.equal(later.g.hit,1);near(later.results[0].err,.06);
    });
  }
}

check('A held key does not start a star or cause repeats across the link',()=>{
  const {g}=setup(star('single'),star('link',1.16),star('link',1.32));
  g.down('W',.75);g.down('W',1);g.down('W',1.001);
  assert.equal(g.at,0);
  g.up('W',1.005);g.down('W',1.01);g.down('W',1.15);
  assert.equal(g.at,1);
  g.up('W',1.16);pulse(g,'W',1.17);pulse(g,'W',1.32);
  assert.deepEqual([g.hit,g.combo,g.miss],[3,3,0]);
});
check('One press never consumes two linked stars in overlapping timing windows',()=>{
  const {g}=setup(star('link'),star('link',1.15),star('link',1.3));
  pulse(g,'A',1.075);
  assert.equal(g.at,1);
  pulse(g,'→',1.15);pulse(g,'S',1.3);
  assert.equal(g.combo,3);
});
check('Interrupted link has no lockout after a missed star',()=>{
  const {g}=setup(star('link'),star('link',1.2),star('link',1.4));
  pulse(g,'S',1);pulse(g,'←',1.4);
  assert.deepEqual([g.at,g.hit,g.miss,g.combo],[3,2,1,1]);
});
check('Only fresh keys from opposite hands count, without extending the first deadline',()=>{
  for(const [a,b,c] of [['W','S','↓'],['→','↑','D']]){
    const {g}=setup(star('double'));
    pulse(g,a,1);pulse(g,a,1.01);pulse(g,b,1.06);
    assert.deepEqual(g.part,{key:a,t:1});
    g.down(c,1.076001);
    assert.deepEqual([g.hit,g.miss,g.part],[0,1,null]);
    const retry=setup(star('double')).g;
    pulse(retry,a,1);pulse(retry,b,1.02);pulse(retry,c,1.055);
    assert.equal(retry.hit,1);
  }
});
check('Unreleased opposite key from the preceding target cannot satisfy the double',()=>{
  const {g}=setup(star('single'),star('double',1.2));
  g.down('←',1);pulse(g,'S',1.2);g.down('←',1.21);
  assert.equal(g.hit,1);assert.equal(g.part.key,'S');
  g.up('←',1.22);pulse(g,'←',1.23);assert.equal(g.hit,2);
});
check('Both timestamps must be inside the target window, even when close to each other',()=>{
  for(const [t1,t2] of [[.884,.91],[1.085,1.116],[1,1]]){
    const {g}=setup(star('double'));
    g.down('D',t1);g.down('←',t2);
    assert.equal(g.hit,1);
  }
  for(const [t1,t2] of [[.883999,.91],[1.085,1.116001],[.96,1.036001]]){
    const {g}=setup(star('double'));
    g.down('D',t1);g.down('←',t2);g.advance(2);
    assert.deepEqual([g.hit,g.miss],[0,1]);
  }
});
check('A timeout delivers that same new press to the following star',()=>{
  for(const kind of ['single','link','double']){
    const {g,results}=setup(star('double',1,'pair'),star(kind,1.16));
    pulse(g,'W',1);pulse(g,'↓',1.16);
    if(kind==='double')pulse(g,'A',1.17);
    assert.deepEqual(results.map(e=>e.ok),[false,true]);
    assert.deepEqual([g.at,g.hit,g.miss,g.part],[2,1,1,null]);
  }
});
check('Pause rewinds a partial double even if the first side has already released',()=>{
  for(const release of [true,false]){
    const {g,results}=setup(star('double',6));
    g.down('A',6);if(release)g.up('A',6.001);
    assert.equal(g.rewindHeld(6.01),6);
    assert.deepEqual([g.part,g.at,g.keys.size,results.length],[null,0,0,0]);
    pulse(g,'↓',6);assert.equal(g.at,0);pulse(g,'A',6.02);
    assert.deepEqual([g.hit,results.length],[1,1]);
  }
});
check('Non-game keys are ignored. An ordinary pair still requires overlap.',()=>{
  const {g}=setup(star('single'),{type:'pair',t:1.5,end:1.5,k:0,other:2});
  for(const key of ['Q','WD','',null]){pulse(g,key,1);assert.equal(g.at,0);}
  pulse(g,'→',1.03);pulse(g,'W',1.5);pulse(g,'↓',1.52);
  assert.deepEqual([g.hit,g.miss],[1,1]);
});
console.log(passed+' star input regression groups passed');
