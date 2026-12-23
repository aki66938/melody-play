// 内置曲上榜、导入的歌不上榜。平台接口用假的，另外真实加载一次平台 SDK，确认安全策略放行。
// node tests/browser/rank.mjs [截图目录]
import path from 'node:path';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {launch,testPage,wav,TMP} from './cdp.mjs';
const MOCK="window.__calls=[];window.toy={submitScore:async x=>{__calls.push(x);},getMyRank:async()=>({ranked:true,rank:1286,score:1}),getRankList:async()=>[{rank:1,score:98760,nickname:'<b>测试玩家</b>'},{rank:2,score:90360,nickname:'第二名'}]};";
(async()=>{
  const song=wav('导入.wav',{shift:.2}),shots=process.argv[2];
  const page=(tag,before)=>testPage({edition:'toy',before});
  const plain=page('b',''),b=await launch();
  try{
    const p=await b.page({w:390,h:844,dpr:2,mobile:true});await p.goto(page('a',MOCK));await p.ready();
    // 直接用满分演奏结算，不等整首播完。
    const finish=()=>p.run(async()=>{
      __t.reset();await __t.toggle();__t.pause();__t.reset();const all=__t.chartActions(__t.notes,__t.keysFor);for(const a of all){if(a.up)__t.g.up(a.key,a.t);else __t.g.down(a.key,a.t);}
      __t.g.advance(__t.clip.duration+1);__t.finish();await new Promise(r=>setTimeout(r,120));
      const v=id=>document.getElementById(id);
      return {提交:__calls.splice(0),提示:v('rankNote').textContent,可看榜:!v('rankOpen').hidden,谱:v('resultPattern').textContent,标记:!v('origin').hidden,榜单入口:!v('rankMain').hidden,纪录:v('record').textContent};
    });
    const built=await finish();console.log('内置曲',JSON.stringify(built));if(shots)await p.shot(path.join(shots,'rank-built.png'));
    assert.equal(built.提交.length,1);assert.equal(built.提交[0].board,2);assert(built.可看榜&&!built.标记&&built.榜单入口);
    const list=await p.run(async()=>{document.getElementById('rankOpen').click();await new Promise(r=>setTimeout(r,100));const l=document.getElementById('rankList');return [l.children.length,l.querySelectorAll('b').length];});
    assert.deepEqual(list,[2,0]);if(shots)await p.shot(path.join(shots,'rank-list.png'));
    for(const id of ['auto','practice']){const r=await p.run(async id=>{for(const d of document.querySelectorAll('dialog[open]'))d.close();document.getElementById(id).checked=true;},id);const m=await finish();assert.equal(m.提交.length,0,id);await p.run(id=>{document.getElementById(id).checked=false;},id);}
    await p.pick([song]);
    if(shots)await p.shot(path.join(shots,'rank-local-live.png'));
    const mine=await finish();console.log('导入的歌',JSON.stringify(mine));if(shots)await p.shot(path.join(shots,'rank-local.png'));
    assert.equal(mine.提交.length,0);assert(mine.标记&&!mine.榜单入口&&!mine.可看榜&&/个人/.test(mine.提示)&&mine.谱.startsWith('本机生成谱')&&/新纪录|个人最高/.test(mine.纪录));
    await p.run(async()=>{document.getElementById('toMenu').click();document.getElementById('library').click();await new Promise(r=>setTimeout(r,100));document.querySelector('#builtinList button').click();await new Promise(r=>setTimeout(r,100));while(__t.busy)await new Promise(r=>setTimeout(r,20));});
    const back=await finish();assert.equal(back.提交.length,1);assert(!back.标记);
    assert.equal(p.errors.length,0,p.errors[0]);await p.close();
    const q=await b.page({w:390,h:844,dpr:2,mobile:true});
    // 页面内容由测试直接给出，不会访问这个网址。只有平台 SDK 真的从网上取。
    await q.cmd('Fetch.enable',{patterns:[{urlPattern:'https://rank-test.bilibilitoy.com/*'}]});
    q.on.set('Fetch.requestPaused',[e=>{
      const at=new URL(e.request.url).pathname,js=at.endsWith('.js'),file=js?path.join(TMP,at):fileURLToPath(plain);
      q.cmd('Fetch.fulfillRequest',{requestId:e.requestId,responseCode:200,responseHeaders:[{name:'content-type',value:js?'text/javascript':'text/html; charset=utf-8'}],body:fs.readFileSync(file).toString('base64')});
    }]);
    await q.goto('https://rank-test.bilibilitoy.com/');await q.ready();
    const real=await q.run(async()=>{document.getElementById('rankMain').click();const s=document.getElementById('rankState');for(let i=0;i<150&&s.textContent==='正在读取…';i++)await new Promise(r=>setTimeout(r,100));return {SDK已加载:typeof window.toy?.submitScore,列表:s.textContent};});
    console.log('真实 SDK（不在B站容器里）',JSON.stringify(real));assert.equal(real.SDK已加载,'function');
  }finally{await b.close();}
})().catch(e=>{console.error(e);process.exit(1);});
