import assert from 'node:assert/strict';
import {rankEntry,rankPanel} from '../src/view/ranking.js';
import {DEMO} from '../src/songs/catalog.js';
const ok={boards:DEMO.boards,local:false,level:'normal',seed:0,stars:true,mode:'',failed:false};
assert.deepEqual(['easy','normal','hard'].map(level=>rankEntry({...ok,level}).board),[1,2,3]);
for(const change of [{local:true},{boards:undefined},{boards:{}},{seed:7},{stars:false},{mode:'练习模式'},{mode:'自动演示'},{failed:true}])assert.equal(rankEntry({...ok,...change}).board,0,JSON.stringify(change));
// 导入的歌即使带着榜位，也不能上榜。
assert(rankEntry({...ok,local:true}).why.includes('本机生成谱'));
assert.equal(rankEntry({...ok,level:'easy',stars:false}).board,1);
const SDK='https://example.test/sdk.js';
(async()=>{
  const nodes={},$=id=>nodes[id]||(nodes[id]={hidden:true,textContent:'',replaceChildren(){},showModal(){}});
  const calls=[];let fail=null;
  global.window={toy:{submitScore:async x=>{calls.push(x);if(fail)throw fail;},getMyRank:async()=>({ranked:true,rank:12}),getRankList:async()=>[]}};
  const p=rankPanel($,{normal:'标准'},SDK,'localhost');
  await p.settle(rankEntry(ok),90360);assert.deepEqual(calls,[{board:2,score:90360}]);assert.equal(nodes.rankNote.textContent,'全站第 12 名');
  await p.settle(rankEntry({...ok,local:true}),1);assert.equal(calls.length,1);assert(nodes.rankOpen.hidden);
  fail={type:'not_logged_in'};await p.settle(rankEntry(ok),1);assert(nodes.rankNote.textContent.includes('登录'));
  fail={type:'unsupported'};await p.settle(rankEntry(ok),1);assert(nodes.rankNote.textContent.includes('不能提交'));
  fail={type:'http_error',code:1};await p.settle(rankEntry(ok),1);assert(nodes.rankNote.textContent.includes('个人成绩已保存'));
  global.window={};const off=rankPanel($,{},SDK,'localhost');assert(!off.available());await off.settle(rankEntry(ok),1);assert(nodes.rankBox.hidden);
  for(const [h,v] of [['www.bilibilitoy.com',true],['www.bilibili.com',true],['evilbilibili.com',false],['bilibili.com.cn',false]])assert.equal(rankPanel($,{},SDK,h).available(),v,h);
  // 本地版没有平台 SDK，在任何网址都不出现排行榜。
  assert(!rankPanel($,{},'','www.bilibili.com').available());
  console.log('rank ok');
})().catch(e=>{console.error(e);process.exit(1);});
