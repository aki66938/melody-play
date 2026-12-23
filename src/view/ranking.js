// Site-wide ranking for songs that ship with a saved chart. Imported songs are
// analysed on each device, so their charts differ and never reach a board.
// Toy offers five boards in total. A song names its own boards in song.json.
// Returns the board number, or the reason this round stays off the boards.
export function rankEntry({boards,local,level,seed,stars,mode,failed}){
  const board=(!local&&boards&&boards[level])||0;
  if(local)return {board:0,why:'本机生成谱只记个人成绩，不进排行榜'};
  if(!board)return {board:0,why:''};
  if(mode)return {board:0,why:mode+'不进排行榜'};
  if(seed)return {board:0,why:'随机谱不进排行榜，用固定谱可以上榜'};
  if(!stars&&level!=='easy')return {board:0,why:'关闭星键后不进排行榜'};
  if(failed)return {board:0,why:'打完整首才能上榜'};
  return {board,why:''};
}
export function rankPanel($,levelName,sdkUrl='',host=location.hostname){
  const hosted=!!sdkUrl&&/(^|\.)bilibili(toy)?\.com$/.test(host),format=v=>Number(v).toLocaleString('zh-CN');
  let sdk=null,turn=0,current=null;const cache=new Map();
  function toy(){
    if(window.toy)return Promise.resolve(window.toy);
    if(!hosted)return Promise.reject(Error('offline'));
    return sdk=sdk||new Promise((resolve,reject)=>{
      const s=document.createElement('script');s.src=sdkUrl;
      s.onload=()=>window.toy?resolve(window.toy):reject(Error('sdk'));
      s.onerror=()=>{sdk=null;s.remove();reject(Error('sdk'));};
      document.head.appendChild(s);
    });
  }
  function explain(e){
    if(e&&e.type==='not_logged_in')return '登录B站后成绩才能上榜';
    // Preview pages refuse writes, and so do old versions of the app.
    if(e&&e.type==='unsupported')return '当前页面不能提交成绩，个人成绩已保存';
    if(e&&e.code===307044)return '排行榜繁忙，请稍后再试';
    return '排行榜暂时连不上，个人成绩已保存';
  }
  const limited=e=>!!e&&e.code===307044;
  async function send(board,score){
    const api=await toy();
    for(let wait=1500;;wait*=2){
      try{await api.submitScore({board,score});break;}
      catch(e){if(!limited(e)||wait>6000)throw e;await new Promise(r=>setTimeout(r,wait));}
    }
    cache.delete(board);
    return api.getMyRank({board});
  }
  function line(text,button=''){
    $('rankNote').textContent=text;$('rankBox').hidden=!text&&!button;
    $('rankOpen').hidden=!button;$('rankOpen').textContent=button;
  }
  // One request per finished round.
  async function settle(entry,score){
    const id=++turn;current=entry.board||null;
    if(!entry.board||!available()){line(entry.why);return;}
    line('正在提交成绩…');
    try{
      const mine=await send(entry.board,score);
      if(id===turn)line(mine&&mine.ranked?'全站第 '+format(mine.rank)+' 名':'成绩已提交','看排行榜');
    }catch(e){if(id===turn)line(explain(e),'看排行榜');}
  }
  const available=()=>hosted||!!window.toy;
  async function open(board,level){
    const box=$('rankList');$('rankTitle').textContent='排行榜 · '+levelName[level];
    box.replaceChildren();$('rankState').textContent='正在读取…';$('rankDialog').showModal();
    try{
      if(!cache.has(board))cache.set(board,await (await toy()).getRankList({board,limit:20}));
      const rows=cache.get(board)||[];
      $('rankState').textContent=rows.length?'只收录固定谱的完整演奏，显示前 '+rows.length+' 名。':'还没有人上榜，打完一轮就是第一名。';
      box.replaceChildren(...rows.map((r,i)=>{
        const li=document.createElement('li');
        for(const text of [r.rank||i+1,r.nickname||'玩家',format(r.score||0)]){const c=document.createElement('span');c.textContent=text;li.append(c);}
        return li;
      }));
    }catch(e){$('rankState').textContent=limited(e)?explain(e):'排行榜暂时连不上，请稍后再试。';}
  }
  return {settle,open,available,get board(){return current;}};
}
