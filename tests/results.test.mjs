// node --test results.test.cjs   Synthetic performances, no browser or real storage.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createScore, makeScorePlan} from '../src/play/score.js';

import {resultPanel} from '../src/view/results.js';

const page = fs.readFileSync(new URL('../src/page.html', import.meta.url), 'utf8');
const ids = [...page.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
function storage() {
  return {
    data:new Map(), writes:0, blocked:false, full:false,
    getItem(key) {
      if (this.blocked) throw new DOMException('Access denied', 'SecurityError');
      return this.data.get(key) ?? null;
    },
    setItem(key, value) {
      this.writes++;
      if (this.blocked || this.full) throw new DOMException('No space', 'QuotaExceededError');
      this.data.set(key, String(value));
    }
  };
}
function screen(store = storage()) {
  const dom = new Map(ids.map(id => [id, {
    textContent:'', innerHTML:'', checked:false, hidden:false,
    style:{setProperty(name, value) { this[name] = value; }},
    classList:{
      values:new Set(),
      contains(name) { return this.values.has(name); },
      toggle(name,flag) { if (flag) this.values.add(name); else this.values.delete(name); }
    },
    focus() { this.focused = true; }
  }]));
  const $ = id => {
    assert.ok(dom.has(id), 'Result panel refers to missing element #' + id);
    return dom.get(id);
  };
  $('title').textContent = 'private-file-11.mp3';
  $('results').hidden = true;
  Object.defineProperty(globalThis, 'localStorage', {value:store, configurable:true});
  const panel = resultPanel($, t => t + 's');
  const text = id => String($(id).textContent).replace(/\s+/g,' ').trim();
  return {store, $, text, ...panel};
}
function chart(n = 100) {
  return Array.from({length:n}, (_,i) => ({k:i%4, type:'tap', t:i+1, end:i+1}));
}
// Each entry in offsets represents one judgment, including both ends of a hold.
function play(notes, offsets = [], level = 'normal', practice = false) {
  const score = createScore(notes, level, practice);
  let index = 0;
  function event(t) {
    const err = (offsets[index++] ?? 0) / 1000;
    return {t:t+err, err, ok:Math.abs(err)<120};
  }
  for (const [i,n] of notes.entries()) {
    if (n.type==='hold') score.head(i,event(n.t));
    score.finish(i,event(n.end));
    if (score.state.failed) break;
  }
  return score.summary();
}
const num = s => Number(s.replaceAll(',',''));
const fmt = n => n.toLocaleString('zh-CN');
function checkDetails(ui,s) {
  const rows = [...ui.$('scoreDetails').innerHTML.matchAll(/<span>([^<]+)<b>([\d,]+)<\/b><\/span>/g)];
  const parts = Object.fromEntries(rows.map(([,k,v]) => [k,num(v)]));
  assert.deepEqual(parts, {'判定分':s.hitScore, '连击分':s.comboScore, '技巧分':s.skillScore});
  assert.equal(Object.values(parts).reduce((a,b)=>a+b,0), num(ui.text('totalScore')));
  assert.equal(num(ui.text('totalScore')), s.score);
  const counts = [...ui.$('counts').innerHTML.matchAll(/<strong>(\w+)<\/strong>.*?<b>(\d+)<\/b>/g)];
  assert.deepEqual(counts.map(m=>m[1]), ['PERFECT','GREAT','GOOD','BAD','MISS']);
  assert.deepEqual(counts.map(m=>+m[2]),s.counts);
  assert.equal(counts.reduce((a,m)=>a+Number(m[2]),0),s.judged);
  assert.equal(+ui.text('highCombo'),s.best);
  assert.equal(+ui.text('early'),s.early);
  assert.equal(+ui.text('late'),s.late);
}

test('Fresh, tied, lower and higher personal bests survive reopening without a file name', () => {
  const notes = chart(), ui = screen(), {store} = ui;
  const mid = play(notes,[-55]), low = play(notes,[-55,55]), high = play(notes);
  ui.show(mid,notes,'normal');
  assert.equal(ui.text('record'),'新纪录 '+fmt(mid.score));
  assert.ok(ui.$('record').classList.contains('new'));
  assert.equal(ui.text('songTitle'),ui.text('title'));
  assert.doesNotMatch(JSON.stringify([...store.data]), /private-file/);
  const reopened = screen(store);
  reopened.$('title').textContent = 'renamed.wav';
  for (const s of [mid,low]) {
    reopened.show(s,structuredClone(notes),'normal');
    assert.equal(reopened.text('record'),'个人最高 '+fmt(mid.score));
  }
  assert.equal(store.writes,1);
  reopened.show(high,notes,'normal');
  assert.deepEqual([...store.data.values()],[String(high.score)]);
  assert.equal(store.writes,2);
  ui.show(low,notes,'normal');
  assert.equal(ui.text('record'),'个人最高 '+fmt(high.score));
  assert.ok(!ui.$('record').classList.contains('new'));
});

test('Same length, changed key, pairing, timing, hold ending or difficulty are independent', () => {
  const ui = screen(), original = chart(14);
  Object.assign(original[1],{type:'hold',end:2.5});
  for (const level of ['easy','normal','hard']) {
    ui.show(play(original,[],level),original,level);
    assert.match(ui.text('record'),/^新纪录/);
  }
  for (const [index,change] of [[0,{k:3}],[0,{type:'pair'}],[0,{t:1.1,end:1.1}],[1,{end:2.8}]]) {
    const other = structuredClone(original);
    Object.assign(other[index],change);
    ui.show(play(other,[55]),other,'normal');
    assert.match(ui.text('record'),/^新纪录/);
  }
  assert.equal(ui.store.data.size,7);
});

test('Stars separate records and report each link once, including when a player breaks a chain', () => {
  const ui=screen(), base=chart(20), stars=structuredClone(base);
  stars[1].star='single';
  for(let i=3;i<6;i++) Object.assign(stars[i],{star:'link',chainPos:i-3,chainLength:3});
  stars[8].star='double';
  ui.show(play(base),base,'normal');
  ui.show(play(stars),stars,'normal');
  assert.equal(ui.store.data.size,2);
  assert.equal(ui.text('starSummary'),'星键命中 5/5 · 完整连星 1/1');
  assert.match(ui.$('scoreDetails').innerHTML,/技巧分<b>50,000/);
  assert.equal(ui.$('starSummary').hidden,false);
  ui.show(play(stars,[0,0,0,0,90]),stars,'normal');
  assert.equal(ui.text('starSummary'),'星键命中 4/5 · 完整连星 0/1');
  assert.match(ui.$('scoreDetails').innerHTML,/技巧分<b>0/);
  const solo=structuredClone(base);solo[2].star='single';
  ui.show(play(solo),solo,'normal',257);
  assert.equal(ui.text('starSummary'),'星键命中 1/1');
  ui.show(play(base),base,'normal');
  assert.equal(ui.$('starSummary').hidden,true);
  assert.equal(ui.text('record'),'个人最高 '+fmt(play(base).score));
});

test('Practice and autoplay never replace a manual finish, including a D finish', () => {
  const ui = screen(), notes = chart();
  const cheap = play(notes,Array(100).fill(90));
  assert.equal(cheap.rank,'D');
  ui.show(cheap,notes,'normal');
  assert.match(ui.text('record'),/^新纪录/);
  for (const [mode,name] of [['practice','练习模式'],['auto','自动演示']]) {
    ui.$(mode).checked = true;
    ui.show(play(notes,[],'normal',mode==='practice'),notes,'normal');
    assert.equal(ui.text('record'),name+' · 不计入纪录');
    assert.ok(!ui.$('record').classList.contains('new'));
    assert.equal(ui.text('resultMode'),'标准 · '+name);
    assert.equal(ui.$('tryManual').hidden,false);
    assert.equal(ui.text('tryManual'),'手动试打');
    ui.$(mode).checked = false;
  }
  ui.show(cheap,notes,'normal');
  assert.equal(ui.text('record'),'个人最高 '+fmt(cheap.score));
  assert.equal(ui.store.writes,1);
  assert.deepEqual([...ui.store.data.values()],[String(cheap.score)]);
});

test('Energy failure neither creates nor replaces a personal best, even with a high score', () => {
  const notes = chart(), ui = screen();
  const failed = play(notes,[...Array(60).fill(0),...Array(40).fill(150)],'hard');
  assert.ok(failed.failed && failed.judged < failed.total);
  ui.show(failed,notes,'hard');
  assert.equal(ui.store.writes,0);
  assert.equal(ui.text('rating'),'F');
  assert.equal(ui.text('stamp'),'能量耗尽');
  assert.ok(ui.text('resultLength').includes('已判 '+failed.judged+' / '+failed.total));
  assert.equal(ui.text('tryManual'),'切到练习');
  assert.equal(ui.$('tryManual').hidden,false);
  checkDetails(ui,failed);
  const completed = play(notes,Array(100).fill(90),'hard');
  assert.ok(failed.score > completed.score);
  ui.show(completed,notes,'hard');
  ui.show(failed,notes,'hard');
  assert.equal(ui.text('record'),'个人最高 '+fmt(completed.score));
  assert.equal(ui.store.writes,1);
  assert.deepEqual([...ui.store.data.values()],[String(completed.score)]);
});

for (const problem of ['blocked','full']) {
  test('Session-only best is retained and labeled when storage is '+problem, () => {
    const ui = screen(), notes = chart(12), store = ui.store;
    const low = play(notes,[55]), high = play(notes);
    if (problem==='full') ui.show(low,notes,'normal');
    const saved = [...store.data];
    store[problem] = true;
    ui.show(high,notes,'normal');
    assert.equal(ui.text('record'),'新纪录 '+fmt(high.score)+' · 本次会话');
    ui.show(low,notes,'normal');
    assert.equal(ui.text('record'),'个人最高 '+fmt(high.score)+' · 本次会话');
    ui.show(low,notes,'hard');
    assert.match(ui.text('record'),/^新纪录/);
    assert.deepEqual([...store.data],saved);
    store[problem] = false;
    const reopened = screen(store);
    reopened.show(low,notes,'normal');
    assert.equal(reopened.text('record'),(saved.length?'个人最高 ':'新纪录 ')+fmt(low.score));
  });
}

test('Displayed ranks, next target, accuracy and the three subtotals', () => {
  const ui = screen(), notes = chart(99);
  Object.assign(notes[0],{type:'hold',end:1.6});
  notes[1].type = 'pair';
  const plan = makeScorePlan(notes);
  ui.rules(plan,notes,100);
  assert.equal(plan.total,100);
  assert.match(ui.text('currentGoal'),/99 个音符，共 100 次判定/);
  assert.equal(ui.$('chanceRange').hidden,false);
  assert.ok(ui.text('chanceHelp').includes(plan.chance.count+' 次判定'));
  const displayed = [...ui.$('thresholds').innerHTML.matchAll(/<b>(\w+)<\/b>(\d+)/g)];
  assert.deepEqual(displayed.map(m=>[m[1],+m[2]]),[['C',60],['B',70],['A',80],['S',90],['SS',95],['SSS',99]]);
  for (const bad of [0,1,8,30,60]) {
    const summary = play(notes,Array.from({length:100},(_,i)=>i>=100-bad?90:0));
    ui.show(summary,notes,'normal');
    assert.equal(ui.text('rating'),summary.rank);
    assert.equal(ui.text('rate'),summary.rate.toFixed(2)+'%');
    assert.equal(ui.$('goodBar').style.width,summary.score/10000+'%');
    if(summary.next)assert.equal(ui.text('nextRank'),'再得 '+fmt(summary.next.score-summary.score)+' 分可达 '+summary.next.name);
    checkDetails(ui,summary);
  }
  ui.show(play(notes,Array(100).fill(50)),notes,'normal');assert.equal(ui.text('stamp'),'全连达成');
  assert.equal(ui.$('live').hidden,true);
  assert.equal(ui.$('results').hidden,false);
  assert.equal(ui.$('rating').focused,true);
  assert.equal(ui.$('tryManual').hidden,true);
  const short = chart(4);
  ui.rules(makeScorePlan(short),short,5);
  assert.equal(ui.$('chanceRange').hidden,true);
  assert.match(ui.text('chanceHelp'),/不设高潮段/);
  ui.show(play(short),short,'easy');
  assert.equal(ui.text('nextRank'),'满分 1,000,000');assert.equal(ui.text('stamp'),'全 PERFECT');
  assert.equal(ui.text('resultMode'),'入门 · 正式演奏');
});

test('Fixed, seeded, alternative right button and carry charts keep distinct records',()=>{
  const ui=screen(), notes=chart(24);
  const report=play(notes);
  ui.show(report,notes,'normal',0);
  assert.equal(ui.text('resultPattern'),'固定谱');
  assert.equal(ui.$('another').hidden,true);
  ui.show(report,notes,'normal',0,'共享谱');
  assert.equal(ui.text('resultPattern'),'共享谱');
  for(const id of [4260,4610,4260]){
    ui.show(report,notes,'normal',id);
    assert.equal(ui.$('another').hidden,false);
    assert.equal(ui.text('resultPattern'),'随机谱 #0'+id);
  }
  for(const change of [{type:'pair'}, {type:'pair',other:1}, {carryUntil:2.2}]){
    const updated=structuredClone(notes);Object.assign(updated[0],change);
    ui.show(play(updated),updated,'normal',0);
  }
  assert.equal(ui.store.data.size,6);
  assert.equal(ui.store.writes,6);
});
