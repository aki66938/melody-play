import assert from 'node:assert/strict';
import path from 'node:path';
import {readFileSync} from 'node:fs';
import {arrange} from '../src/analysis/arrange.js';
import {designChart,layoutChart,chartActions} from '../src/chart/patterns.js';
import {starChart} from '../src/chart/stars.js';
import {makeScorePlan,createScore} from '../src/play/score.js';
import {LEFT,RIGHT,keysFor,createJudge} from '../src/play/input.js';
const read=file=>JSON.parse(readFileSync(new URL(file,import.meta.url),'utf8'));
const levels=['easy','normal','hard'],seeds=32,rows=[];
let chartsChecked=0,starRuns=0,brokenRuns=0,doubleChoices=0;

function cached(tag){
  const data=read('../验证/进阶特征-'+tag+'.json'),bpm=data.beat.bpm,charts={};
  for(const level of levels)charts[level]=designChart(arrange(data,level),level,bpm);
  return {charts,bpm};
}

// Compare every original field, including timing, hands, hold tails and carry windows.
function inspect(original,notes,level){
  const stats={single:0,double:0,link:0,chains:0};
  assert.equal(notes.length,original.length);
  let carryEnd=-Infinity;
  for(const [i,n] of notes.entries()){
    const {star,chainPos,chainLength,...rest}=n;
    assert.deepEqual(rest,original[i]);
    if(n.carryUntil)carryEnd=n.carryUntil;
    if(!star){
      assert.equal(chainPos,undefined);assert.equal(chainLength,undefined);
      continue;
    }
    assert.notEqual(level,'easy');
    assert.ok(['single','double','link'].includes(star));
    assert.ok(i>0&&i<notes.length-1);
    assert.ok(n.type==='tap'&&!n.roll&&!n.pickup&&!notes[i+1].pickup&&!n.carryUntil);
    assert.ok(n.t>carryEnd+.16,'star touches an active carry');
    assert.deepEqual(keysFor(n),['D','←']);
    stats[star]++;
    if(star!=='link'){
      assert.equal(chainPos,undefined);assert.equal(chainLength,undefined);
      continue;
    }
    assert.ok([3,4].includes(chainLength)&&Number.isInteger(chainPos)&&chainPos>=0&&chainPos<chainLength);
    if(chainPos===0)stats.chains++;
    for(let j=0;j<chainLength;j++){
      const p=notes[i-chainPos+j];
      assert.ok(p&&p.star==='link'&&p.phrase===n.phrase&&p.chainPos===j&&p.chainLength===chainLength);
    }
  }
  return stats;
}

// Replay real input and scoring. Mirror both hands, including carry support and chord order.
function play(notes,level,delay=0,mirror=false,broken=-1,offset=null){
  const book=createScore(notes,level),payouts=[];
  const g=createJudge(notes,e=>{
    const i=g.at-1,r=book.finish(i,e);
    if(r.link)payouts.push(i);
  },e=>book.head(g.at,e),e=>{assert.ok(e.full);book.creditCarry(e);});
  const active=[null,null],downs=new Uint8Array(notes.length);
  const actions=chartActions(notes,mirror?n=>keysFor(n).reverse():keysFor);
  for(const a of actions){
    if(a.index===broken&&offset===null)continue;
    const t=a.t+(a.index===broken?offset:delay);
    const side=LEFT.includes(a.key)?0:1;
    if(a.up){
      assert.equal(active[side],a.key);
      g.up(a.key,t);active[side]=null;
    }else{
      assert.equal(active[side],null,'occupied hand at '+a.t);
      active[side]=a.key;downs[a.index]++;
      g.down(a.key,t);
    }
  }
  g.advance(actions.at(-1).t+2);
  const s=book.summary();
  assert.ok(!g.keys.size&&!g.carry&&!g.held&&!g.part&&g.at===notes.length);
  assert.equal(g.miss,broken>=0&&offset===null?1:0);
  assert.equal(s.judged,s.total);
  assert.equal(s.score,s.hitScore+s.comboScore+s.skillScore);
  const awards=[];
  for(const [i,n] of notes.entries()){
    const omitted=i===broken&&offset===null;
    const both=n.star?n.star==='double':n.type==='pair';
    assert.equal(downs[i],omitted?0:both?2:1);
    if(n.star==='link'&&n.chainPos===n.chainLength-1&&
        !(broken>=i-n.chainPos&&broken<=i))awards.push(i);
  }
  assert.deepEqual(payouts,awards,'chain paid before the last star or after a miss');
  return s;
}

function reference(notes,level,delay){
  const s=play(notes,level,delay);
  assert.equal(s.links,0);
  assert.equal(s.starGood,0);
  return s;
}

function check(name,{charts,bpm}){
  for(const level of levels){
    const base=charts[level],original=structuredClone(base),plan=makeScorePlan(base);
    const cool=reference(base,level,0),fine=reference(base,level,.055);
    let fixed,stats;
    for(let seed=0;seed<=seeds;seed++){
      try{
        const raw=seed?layoutChart(base,bpm,seed):base;
        const snapshot=structuredClone(raw);
        const stars=starChart(raw,level,bpm);
        assert.deepEqual(raw,snapshot,'star mode changed the normal chart');
        const details=inspect(snapshot,stars,level);
        assert.deepEqual(makeScorePlan(stars),{...plan,skills:plan.skills+details.chains},'highlight section moved');
        // A mode change or a new route must never move an attack, sustain or star.
        const stamp=stars.map(n=>[n.t,n.end,n.carryUntil,n.star,n.chainPos,n.chainLength]);
        if(!seed){fixed=stamp;stats=details;}
        else assert.deepEqual(stamp,fixed);
        chartsChecked++;
        const count=stats.single+stats.double+stats.link;
        for(const mirror of [false,true])for(const delay of [0,.055]){
          const s=play(stars,level,delay,mirror),plain=delay?fine:cool;
          starRuns++;
          assert.equal(s.counts[delay?1:0],s.total);
          assert.ok(s.full);assert.equal(s.score,delay?s.score:1e6);
          assert.equal(s.starGood,count);
          assert.equal(s.links,stats.chains);
          for(const k of ['gained','comboScore','combo','good','energy']){
            assert.equal(s[k],plain[k],k);
          }
        }
        if(seed===0){
          // Miss each real star once, then try GOOD and BAD in each position of a chain.
          for(const [i,n] of stars.entries()){
            if(!n.star)continue;
            for(const offset of n.star==='link'?[null,.09,.108]:[null]){
              const s=play(stars,level,0,false,i,offset);
              brokenRuns++;
              assert.equal(s.counts[0],plan.total-1,'a miss affected another target');
              assert.equal(s.counts[offset===null?4:offset===.09?2:3],1);
              assert.equal(s.starGood,count-1);
              assert.equal(s.links,stats.chains-Number(n.star==='link'));
            }
          }
        }
      }catch(error){
        error.message=name+' / '+level+' / seed '+seed+' — '+error.message;
        throw error;
      }
    }
    assert.deepEqual(base,original);
    rows.push({name,level,...stats,score:cool.score});
  }
}

// Every physical combination, in both orders, including a release between presses.
for(const type of ['tap','pair'])for(const l of LEFT)for(const r of RIGHT)for(const [a,b] of [[l,r],[r,l]]){
  const notes=[{type,k:2,t:1,end:1,star:'double'}];
  const book=createScore(notes,'hard');
  const g=createJudge(notes,e=>book.finish(0,e));
  g.down(a,.95);g.up(a,.951);g.down(b,1.025);g.up(b,1.026);
  const s=book.summary();
  assert.deepEqual([s.counts[1],s.judged,s.score,s.starGood,s.links],[1,1,820000,1,0]);
  doubleChoices++;
}
check('固定·折返点',read('../src/songs/charts/turning-point.json'));
assert.ok(rows.some(r=>r.single)&&rows.some(r=>r.double)&&rows.some(r=>r.chains));
console.log(JSON.stringify({ok:true,seeds,chartsChecked,starRuns,brokenRuns,doubleChoices,rows}));
