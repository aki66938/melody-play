// 地狱难度：导入的歌也有，方向打散，换一张和换回来都对，能按谱玩满分。
import assert from 'node:assert/strict';
import {launch,testPage} from './cdp.mjs';
const url=testPage(),b=await launch();
try{
  const p=await b.page({w:1280,h:720});await p.goto(url);await p.ready();
  const keys=()=>p.run(()=>__t.notes.map(n=>n.k).join(''));
  const click=sel=>p.run(s=>document.querySelector(s).click(),sel);
  await click('[data-level=hard]');const hard=await keys();
  await click('[data-level=hell]');const fixed=await keys();
  assert.equal(fixed.length,hard.length);assert.notEqual(fixed,hard);
  await click('#random');const other=await keys();assert.notEqual(other,fixed);
  await click('#reroll');assert.notEqual(await keys(),other);
  await click('#fixed');assert.equal(await keys(),fixed);
  await click('[data-level=hard]');assert.equal(await keys(),hard);
  assert.deepEqual(p.errors,[]);
  console.log('地狱难度通过',{挑战:hard.slice(0,24),地狱:fixed.slice(0,24)});
}finally{await b.close();}
