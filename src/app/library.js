// The song list: built-in songs, imported songs and chart files.
import {EDITION} from '../edition.js';
import {SONGS,openBuiltin} from '../songs/catalog.js';
import {decodeSong,chartSong} from '../songs/decode.js';
import {listSongs,saveSong,songAudio,removeSong,songId,isLasting} from '../songs/store.js';
import {packChart,readChart,shiftChart} from '../songs/chart-file.js';
import {matchPrint} from '../songs/align.js';
import {$,timeText,hint,isChinese,openDialog,setting} from './dom.js';
import {st,views} from './state.js';
import {listenTo} from './audio.js';
import {lock,repaint} from './hud.js';
import {pause,reset} from './round.js';
import {useLevel} from './chart-panel.js';

const cleanTitle=name=>name.replace(/\.[^.]+$/,'').slice(0,120)||'未命名';
const explain=e=>isChinese(e?.message)?e.message:'浏览器无法读取这首歌，请用 MP3 或 WAV 重试。';
let stopImport=false;

function put(song,clip,analysis){
  Object.assign(st,{song,clip,analysis,seed:0,empty:false});
  listenTo(clip);
  views.stage.dress(song);
  $('title').textContent=song.title;
  $('duration').textContent=timeText(clip.duration);
  useLevel(st.level);
  setting('last',song.id);
}
const showMine=(rec,clip)=>put({id:rec.id,title:rec.title,kind:'mine',chartName:rec.own?'共享谱':'本机生成谱'},clip,rec.analysis);

// One loader at a time, with the controls locked and failures shown in place.
async function busy(message,work){
  if(st.busy&&st.song)return;
  pause();if(st.done)reset();
  lock(true);hint(message);
  try{return await work();}
  catch(e){
    hint(explain(e),true);
    if(!st.clip){$('meta').textContent='等待选歌';$('next').textContent='请选一首歌';}
  }finally{lock(false);}
}
export const openSong=id=>busy('正在读取歌曲…',async()=>{
  if(SONGS.some(s=>s.id===id)){
    const {song,clip,analysis}=await openBuiltin(id);
    put({...song,kind:'builtin',chartName:'固定谱'},clip,analysis);return;
  }
  const rec=(await listSongs()).find(s=>s.id===id),blob=rec&&await songAudio(id);
  if(!blob)throw Error('这首歌已不在曲库里，请重新导入。');
  showMine(rec,await decodeSong(blob));
});

// Audio files are added one by one. Chart files wait until the audio is in.
export const addFiles=files=>busy('正在导入…',async()=>{
  const list=[...files],isChart=f=>/\.json$/i.test(f.name),songs=list.filter(f=>!isChart(f)),failed=[];
  let opened=0,known=0,kept=true,said='';
  stopImport=false;$('stopImport').hidden=songs.length<2;
  const saved=new Map((await listSongs()).map(s=>[s.id,s]));
  for(const [i,file] of songs.entries()){
    if(stopImport)break;
    const say=text=>hint((songs.length>1?'第 '+(i+1)+' / '+songs.length+' 首　':'')+text);
    say('正在本机分析旋律和节奏…');
    try{
      if(file.size>100*1024*1024)throw Error('请选小于 100 MB 的音频。');
      const id=await songId(file);let rec=saved.get(id),clip;
      if(rec){known++;if(i===songs.length-1||!opened)clip=await decodeSong(file);}
      else{
        clip=await decodeSong(file);
        rec={id,title:cleanTitle(file.name),duration:clip.duration,bytes:file.size,added:Date.now()+i,...await chartSong(clip)};
        kept=await saveSong(rec,file)&&kept;saved.set(id,rec);
      }
      if(!opened++)showMine(rec,clip);
      lock(true);
    }catch(e){failed.push(file.name+'：'+explain(e));}
  }
  $('stopImport').hidden=true;
  for(const file of list.filter(isChart)){
    try{said=await addChart(file);}catch(e){failed.push(file.name+'：'+explain(e));}
  }
  await showList();
  if(failed.length)hint((opened?'已导入 '+opened+' 首。':'')+failed.slice(0,2).join('　')+(failed.length>2?'　等 '+failed.length+' 个':''),true);
  else if(said)hint(said);
  else if(!kept)hint('已导入。这个浏览器不允许保存文件，关闭页面后需要重新导入。');
  else if(opened>1)hint('已导入 '+opened+' 首，都在「选歌」里。');
  else if(opened)hint(known?'这首歌已经在曲库里，直接打开了。':'已存进「选歌」，下次不用再选文件。');
});
async function addChart(file){
  if(file.size>8*1024*1024)throw Error('这不是有效的谱面文件。');
  let raw;try{raw=JSON.parse(await file.text());}catch{throw Error('这不是有效的谱面文件。');}
  const chart=readChart(raw),all=await listSongs();
  all.sort((a,b)=>(b.id===st.song?.id)-(a.id===st.song?.id));
  for(const rec of all){
    if(Math.abs(rec.duration-chart.duration)>12)continue;
    const by=matchPrint(chart.print,rec.print);
    if(by===null)continue;
    const next={...rec,own:rec.own||rec.analysis,analysis:shiftChart(chart.analysis,by)};
    if(Object.values(next.analysis.charts).some(list=>list.length<3))continue;
    const clip=rec.id===st.song?.id?st.clip:await decodeSong(await songAudio(rec.id));
    await saveSong(next);showMine(next,clip);lock(true);
    return '已把谱面用到《'+rec.title+'》'+(by?'，并对齐了 '+Math.abs(Math.round(by*1000))+' 毫秒':'')+'。';
  }
  throw Error('曲库里没有对得上的歌。先导入同一首歌，再导入这张谱面。');
}
function download(name,text){
  const url=URL.createObjectURL(new Blob([text],{type:'application/json'})),a=document.createElement('a');
  a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),20000);
}
function exportChart(rec){
  download(rec.title.replace(/[\\/:*?"<>|]/g,'_')+'.谱面.json',JSON.stringify(packChart(rec)));
  hint('谱面文件已保存。对方先导入同一首歌，再导入这个文件，就能打同一张谱。');
}
const restoreOwn=rec=>busy('正在恢复…',async()=>{
  const next={...rec,analysis:rec.own};delete next.own;
  await saveSong(next);
  if(st.song.id===rec.id)showMine(next,st.clip);
  await showList();
});
async function forget(rec,button){
  // The second press confirms. A song in use gives way to another one.
  if(!button.dataset.sure){button.dataset.sure='1';button.textContent='确定删除？';setTimeout(()=>{delete button.dataset.sure;button.textContent='删除';},3000);return;}
  await removeSong(rec.id);
  if(st.song?.id===rec.id){
    const next=SONGS[0]||(await listSongs())[0];
    if(!next){location.reload();return;}
    await openSong(next.id);
  }
  await showList();
}
function row(title,detail,current,buttons){
  const li=document.createElement('li'),name=document.createElement('div'),b=document.createElement('b'),small=document.createElement('small'),tools=document.createElement('div');
  b.textContent=title;small.textContent=detail;name.append(b,small);
  li.classList.toggle('current',current);
  for(const [text,act,main] of buttons){
    const button=document.createElement('button');button.textContent=text;button.className=main?'':'text';
    button.onclick=()=>act(button);tools.append(button);
  }
  li.append(name,tools);return li;
}
async function showList(){
  if(!$('songBox').open)return;
  const play=id=>['打这首',()=>{$('songBox').close();openSong(id);},true];
  $('builtinList').replaceChildren(...SONGS.map(s=>row(s.title,[s.tag,timeText(s.duration),s.artist].filter(Boolean).join(' · '),st.song?.id===s.id,[play(s.id)])));
  const credited=SONGS.filter(s=>s.license);
  $('builtinBox').hidden=!SONGS.length;
  $('credits').hidden=!credited.length;
  // One line per song. The names link to the source and to the licence, as CC BY asks.
  const link=(text,url)=>{
    if(!/^https?:/.test(url||''))return document.createTextNode(text);
    const a=document.createElement('a');a.textContent=text;a.href=url;a.target='_blank';a.rel='noopener';return a;
  };
  $('creditList').replaceChildren(...credited.map(s=>{
    const p=document.createElement('p');
    p.append(link(s.title,s.source),' · '+(s.artist||'')+' · ',link(s.license.name,s.license.url));
    if(s.changes&&/^CC BY/.test(s.license.name))p.append(' · '+s.changes);
    return p;
  }),Object.assign(document.createElement('p'),{textContent:'歌曲仅供在本游戏内游玩，请勿提取音频另用。'}));
  const mine=await listSongs();
  $('mineList').replaceChildren(...mine.map(s=>row(s.title,timeText(s.duration)+' · '+(s.own?'共享谱':'本机生成谱')+' · '+Object.values(s.analysis.charts).map(c=>c.length).join(' / ')+' 个音符',st.song?.id===s.id,[
    ['删除',b=>forget(s,b)],...(s.own?[['换回本机谱',()=>restoreOwn(s)]]:[]),['导出谱面',()=>exportChart(s)],play(s.id)])));
  $('mineNote').textContent=!isLasting()?'关闭页面后需要重新导入。':!mine.length?'还没有歌曲':
    mine.length+' 首 · '+Math.max(1,Math.round(mine.reduce((n,s)=>n+s.bytes,0)/1048576))+' MB · 只存在本机';
}
export function setupLibrary(){
  $('library').onclick=()=>{pause();$('songBox').showModal();showList();};
  $('stopImport').onclick=()=>{stopImport=true;$('stopImport').hidden=true;};
  for(const id of ['addMore','mineTitle','mineNote'])$(id).hidden=!EDITION.imports;
  if(!EDITION.imports)return;
  const choose=()=>{pause();$('song').click();};
  $('addMore').onclick=()=>{$('songBox').close();choose();};
  $('song').onchange=e=>{const files=[...e.target.files];e.target.value='';if(files.length)addFiles(files);};
  let depth=0;const hasFiles=e=>[...(e.dataTransfer?.types||[])].includes('Files');
  const cover=on=>{if(!on)depth=0;$('dropCover').hidden=!on;};
  addEventListener('dragenter',e=>{if(hasFiles(e)&&!st.busy){depth++;cover(true);}});
  addEventListener('dragleave',e=>{if(hasFiles(e)&&--depth<=0)cover(false);});
  addEventListener('dragover',e=>{if(hasFiles(e))e.preventDefault();});
  addEventListener('drop',e=>{
    if(!hasFiles(e))return;
    e.preventDefault();cover(false);while(openDialog())openDialog().close();
    if(!st.busy&&e.dataTransfer.files.length)addFiles(e.dataTransfer.files);
  });
}
// Return to the last song when it is still here.
export async function openFirst(){
  const last=setting('last'),all=[...SONGS,...await listSongs()],first=all.find(s=>s.id===last)||all[0];
  if(first)await openSong(first.id);
  if(st.clip)return;
  if(SONGS[0]&&first!==SONGS[0])await openSong(SONGS[0].id);
  if(st.clip||first)return;
  st.empty=EDITION.imports;views.stage.dress({id:'empty',title:'万曲召来'});
  lock(false);$('title').textContent='还没有歌曲';$('meta').textContent='';repaint();
}
