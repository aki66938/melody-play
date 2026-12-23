// 曲库：一次导入多首、坏文件、重开页面、谱面文件在两份音频之间搬运、删除、拖放、内置曲文件。
// node tests/browser/library.mjs [截图目录]
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {launch,testPage,wav,TMP} from './cdp.mjs';
import {readSongs,songScript} from '../../tools/songs.mjs';
import {packChart} from '../../src/songs/chart-file.js';
import {createPrint} from '../../src/songs/align.js';
import {demo} from '../../src/songs/demo-synth.js';

const shots=process.argv[2],log=(name,v)=>console.log(name,JSON.stringify(v));
const HOOK="const c=URL.createObjectURL;URL.createObjectURL=b=>{if(b.type==='application/json')window.__saved=b;return c.call(URL,b)};window.__workers=0;const W=window.Worker;window.Worker=function(...a){__workers++;return new W(...a)};";
const note=()=>document.getElementById('notice').textContent,wait=`while(__t.busy)await new Promise(r=>setTimeout(r,20));`;
const b=await launch();
try{
  const a=wav('甲.wav'),late=wav('乙 晚半秒.wav',{shift:.5,gain:.5}),fast=wav('丙 快一点.wav',{speed:1.04}),broken=path.join(TMP,'坏.mp3');
  fs.writeFileSync(broken,'not audio');
  const url=testPage({before:HOOK}),p=await b.page({w:390,h:844,dpr:2,mobile:true});await p.goto(url);await p.ready();

  await p.pick([a,broken,fast]);
  let r=await p.run(async note=>({歌:(await __t.list()).map(s=>s.title),当前:__t.song.title,提示:document.getElementById('notice').textContent}));
  log('一次导入三个文件',r);
  assert.deepEqual(r.歌.sort(),['丙 快一点','甲']);assert.equal(r.当前,'甲');assert.match(r.提示,/已导入 2 首.*坏\.mp3/);

  await p.goto(url);await p.ready();
  r=await p.run(()=>({当前:__t.song.title,分析次数:__workers,标记:document.getElementById('origin').textContent}));
  log('重开页面',r);assert.deepEqual([r.当前,r.分析次数,r.标记],['甲',0,'本机生成谱']);

  await p.run(async()=>{document.getElementById('library').click();await new Promise(r=>setTimeout(r,250));});
  if(shots)await p.shot(path.join(shots,'library-phone.png'));
  const chart=await p.run(async()=>{[...document.querySelectorAll('#mineList li')].find(x=>x.querySelector('b').textContent==='甲').querySelectorAll('button')[1].click();return __saved.text();});
  const file=path.join(TMP,'甲.谱面.json');fs.writeFileSync(file,chart);log('谱面文件 KB',Math.round(chart.length/1024));
  const before=await p.run(()=>__t.analysis.charts.hard.map(n=>n.t));

  await p.pick([late]);const own=await p.run(()=>__t.analysis.charts.hard.length);
  await p.pick([file]);
  // 当前打开的是「乙」，应优先用到它。
  r=await p.run(()=>({当前:__t.song.title,谱:document.getElementById('origin').textContent,提示:document.getElementById('notice').textContent,音符:__t.analysis.charts.hard.map(n=>n.t)}));
  const drift=Math.max(...r.音符.map((t,i)=>Math.abs(t-before[i]-.5)));
  log('把甲的谱面用到晚半秒的乙',{...r,音符:r.音符.length,本机原谱:own,最大误差ms:+(drift*1000).toFixed(1)});
  assert.equal(r.当前,'乙 晚半秒');assert.equal(r.谱,'共享谱');assert.equal(r.音符.length,before.length);assert(drift<.005);

  r=await p.run(async()=>{
    document.getElementById('library').click();await new Promise(r=>setTimeout(r,200));
    [...document.querySelectorAll('#mineList button')].find(x=>x.textContent==='换回本机谱').click();
    await new Promise(r=>setTimeout(r,300));while(__t.busy)await new Promise(r=>setTimeout(r,20));
    return document.getElementById('origin').textContent;
  });assert.equal(r,'本机生成谱');

  // 删掉其他歌，只剩速度不同的版本：谱面必须拒绝套用。
  r=await p.run(async()=>{
    for(const title of ['甲','乙 晚半秒']){
      const li=[...document.querySelectorAll('#mineList li')].find(x=>x.querySelector('b').textContent===title),del=li.querySelector('button');
      del.click();del.click();await new Promise(r=>setTimeout(r,300));while(__t.busy)await new Promise(r=>setTimeout(r,20));
    }
    const left=(await __t.list()).map(s=>s.title);document.getElementById('songBox').close();return {剩下:left,当前:__t.song.title};
  });log('删除两首',r);assert.deepEqual(r,{剩下:['丙 快一点'],当前:'折返点'});
  await p.pick([file]);r=await p.run(()=>document.getElementById('notice').textContent);log('没有对得上的歌',r);assert.match(r,/没有对得上/);
  const evil=path.join(TMP,'坏谱.json');fs.writeFileSync(evil,'{"format":"rhythm-play-chart","version":1}');
  await p.pick([evil]);assert.match(await p.run(()=>document.getElementById('notice').textContent),/不是有效的谱面/);

  const data=fs.readFileSync(a).toString('base64');
  r=await p.run(async text=>{
    const box=new DataTransfer();box.items.add(new File([Uint8Array.from(atob(text),c=>c.charCodeAt(0))],'拖进来.wav',{type:'audio/wav'}));
    const fire=t=>dispatchEvent(new DragEvent(t,{dataTransfer:box,bubbles:true,cancelable:true}));
    fire('dragenter');const cover=!document.getElementById('dropCover').hidden;fire('drop');
    await new Promise(r=>setTimeout(r,100));while(__t.busy)await new Promise(r=>setTimeout(r,20));
    return {遮罩:cover,收起:document.getElementById('dropCover').hidden,当前:__t.song.title};
  },data);log('拖放',r);assert.deepEqual(r,{遮罩:true,收起:true,当前:'拖进来'});
  // 有弹窗时空格不能在背后开始播放。
  r=await p.run(async()=>{document.getElementById('library').click();window.dispatchEvent(new KeyboardEvent('keydown',{code:'Space'}));await new Promise(r=>setTimeout(r,300));const v=__t.playing;document.getElementById('songBox').close();return v;});assert.equal(r,false);
  assert.equal(p.errors.length,0,p.errors[0]);await p.close();

  // 内置曲：歌曲文件放在页面旁边，直接双击打开也要能读到，谱面按音频开头对齐。
  const d=demo(),meter=createPrint(d.sr);meter.add(d.pcm,0,d.pcm.length);
  const analysis=JSON.parse(fs.readFileSync(new URL('../../src/songs/charts/turning-point.json',import.meta.url),'utf8'));
  const song={id:'test-song',title:'内置测试',artist:'测试作者',duration:25.6,license:{name:'CC BY 4.0',url:'https://creativecommons.org/licenses/by/4.0/'},source:'测试来源',boards:{normal:4},editions:['toy','open'],
    audio:late,chart:JSON.parse(JSON.stringify(packChart({title:'内置测试',duration:analysis.duration,analysis,print:meter.finish()})))};
  fs.mkdirSync(path.join(TMP,'songs'),{recursive:true});fs.writeFileSync(path.join(TMP,'songs/test-song.js'),songScript(song));
  for(const edition of ['open','toy']){
    const q=await b.page({w:1280,h:800});await q.goto(testPage({edition,songs:[song]}));await q.ready();
    r=await q.run(async()=>{
      await __t.open('test-song');const at=__t.analysis.charts.hard[0].t;
      document.getElementById('library').click();await new Promise(r=>setTimeout(r,200));
      document.getElementById('credits').open=true;
      return {当前:__t.song.title,标记隐藏:document.getElementById('origin').hidden,首音:at,署名:document.getElementById('creditList').textContent,提示:document.getElementById('notice').textContent};
    });
    log('内置曲文件 '+edition,r);assert(r.当前==='内置测试'&&r.标记隐藏&&/CC BY 4\.0/.test(r.署名));
    assert(Math.abs(r.首音-analysis.charts.hard[0].t-.5)<.005);
    if(shots)await q.shot(path.join(shots,'library-'+edition+'.png'));
    r=await q.run(async()=>{document.getElementById('songBox').close();await __t.open('missing');return document.getElementById('notice').textContent;});assert.match(r,/不在曲库/);
    assert.equal(q.errors.length,0,q.errors[0]);await q.close();
  }
  assert(Array.isArray(readSongs(path.resolve(import.meta.dirname,'../..'),'toy')));
  console.log('曲库测试通过');
}finally{await b.close();}
