// Start, pause, judge and finish one round.
import {createJudge} from '../play/input.js';
import {createScore} from '../play/score.js';
import {rankEntry} from '../view/ranking.js';
import {$,hint,setting,isChinese,openDialog} from './dom.js';
import {st,views} from './state.js';
import {audio,toSong,trackDelay,outputLag,songStart,prepareSound,startMusic,stopMusic,soundInfo} from './audio.js';
import {pads,repaint,playText,showHit} from './hud.js';

let raf=0,clearTouches=()=>{};
export function onStop(fn){clearTouches=fn;}

// A demo knows its hits in advance, so they can reach the speaker with the music.
const planned=()=>$('auto').checked&&audio.bank.scheduled;
function cue(a){
  const n=st.notes[a.index],both=n.star==='double'||n.type==='pair';
  let kind=null;
  if(a.up)kind=n.type==='hold'||n.carryUntil?'finish':null;
  else if(both)kind=st.actions[st.actions.indexOf(a)-1]?.index===a.index?(n.star?'twinStar':'double'):null;
  else kind=n.star==='link'?(n.chainPos===n.chainLength-1?'linkEnd':'link'):n.star?'star':n.type==='hold'?'start':'tap';
  if(kind)audio.bank.play(kind,n.k,0,soundInfo(a.index,songStart()+st.shift+a.t));
}
function onNote(e,head){
  const g=st.judge,at=head?g.at:g.at-1,hit=head?st.book.head(at,e):st.book.finish(at,e);
  if(!hit)return;
  const {quality,phase,link}=hit,ok=quality<4;
  showHit(e,head,hit);
  if(ok&&phase!=='tail'&&!$('auto').checked)st.errors.push(e.err);
  if(link){st.payout='连星完成 +'+link;st.paidUntil=e.t+.90;}
  if(planned())return;
  if(ok&&e.n.star)audio.bank.play(link?'linkEnd':e.n.star==='link'?'link':e.n.star==='double'?'twinStar':'star',link?0:e.n.chainPos||0,quality,soundInfo(at));
  else if(ok)audio.bank.play(({head:'start',tail:'finish',pair:'double'})[phase]||'tap',e.n.k,quality,soundInfo(at));
  else if(['错键','松早了','松晚了','双按缺一键'].includes(e.why))audio.bank.play('wrong',0,0,soundInfo(at));
}
function credit(e){
  const points=st.book.creditCarry(e);
  if(!points)return;
  st.payout=(e.full?'留键完成 +':'留键 +')+points;
  st.paidUntil=e.t+.68;
  if(e.full&&st.playing&&!planned())audio.bank.play('finish',e.n.k,0,soundInfo(e.index));
}
export function down(key,t){
  const g=st.judge;
  if(st.book.state.failed||!pads.has(key)||g.keys.has(key))return;
  const hold=g.held,part=g.part,hits=g.hit,miss=g.miss;
  st.lights[key]=t+.115;g.down(key,t);
  const hitNote=st.notes[g.at-1];
  if(g.hit>hits&&(hitNote?.roll||hitNote?.star))st.played[g.at-1]=key;
  if(!g.held&&!hold&&g.hit===hits&&g.miss===miss&&!part&&!g.part)audio.bank.play('key');
  else if(g.part&&!part&&!$('auto').checked)audio.bank.play('key');
}
export function endRound(){
  if(st.done)return;
  st.position=Math.min(st.clip.duration,toSong());st.playing=false;st.done=true;
  stopSound();playText();
  const s=st.book.summary(),song=st.song;
  const mode=$('auto').checked?'自动演示':$('practice').checked?'练习模式':'';
  views.results.show(s,st.notes,st.level,st.seed,song.kind==='mine'&&song.chartName);
  views.ranks.settle(rankEntry({boards:song.boards,local:song.kind==='mine',level:st.level,seed:st.seed,stars:$('starsOn').checked,mode,failed:s.failed}),s.score);
  adviseOffset();
  audio.bank.play(s.full?'perfect':s.clear?'clear':'fail',0,0,{key:audio.scale.tonic});
  hint(s.failed?'能量耗尽。切到练习模式，可以打到曲终。':'偏早、偏晚只统计PERFECT 以外的有效按键。');
}
// The median of a whole round separates a device delay from ordinary scatter.
let advice=0;
function adviseOffset(){
  const sorted=st.errors.slice().sort((a,b)=>a-b),mid=1000*(sorted[sorted.length>>1]||0);
  advice=Math.max(-250,Math.min(250,+$('offset').value+Math.round(mid/5)*5));
  const show=sorted.length>=12&&Math.abs(mid)>=15&&advice!==+$('offset').value;
  $('syncFix').hidden=!show;
  if(show)$('syncFix').textContent='你整体'+(mid>0?'偏晚 ':'偏早 ')+Math.abs(Math.round(mid))+' ms，点此校准';
}
export function setOffset(ms){
  $('offset').value=ms;st.shift=ms/1000;$('delay').textContent=(ms>0?'+':'')+ms+' ms';
  setting('offset',ms);
}
export function takeAdvice(){
  setOffset(advice);$('syncFix').hidden=true;hint('已把谱面偏移调到 '+$('delay').textContent+'，下一轮生效。');
}
export function frame(){
  if(!st.playing)return;
  trackDelay();
  const sec=toSong(),t=sec-st.shift,g=st.judge,acts=st.actions;
  if($('auto').checked){
    while(planned()&&st.si<acts.length&&acts[st.si].t<=t+outputLag()+.06)cue(acts[st.si++]);
    while(st.ai<acts.length&&acts[st.ai].t<=t){
      const a=acts[st.ai++];if(a.up)g.up(a.key,a.t);else down(a.key,a.t);
    }
  }
  g.advance(t);
  if(st.book.state.failed||(sec>st.clip.duration+.06&&t>st.notes[st.notes.length-1].end+.15)){endRound();return;}
  repaint();raf=requestAnimationFrame(frame);
}
function stopSound(){
  stopMusic();clearTouches();cancelAnimationFrame(raf);st.lights={};
}
export function pause(){
  if(!st.playing)return;
  if(st.book.state.failed){endRound();return;}
  const g=st.judge;
  st.position=toSong();st.playing=false;stopSound();
  if(g.held)st.book.undoHead();
  const retry=g.rewindHeld(st.position-st.shift);
  if(retry!==null)st.position=retry+st.shift-.82;
  const next=st.actions.findIndex(a=>a.index>=g.at);
  st.ai=st.si=next<0?st.actions.length:next;
  st.feedback=[];playText();repaint();
}
const HELP={
  easy:'看箭头方向，重合时按。WASD 和方向键都可以。',
  normal:'一个箭头按任一侧，两个箭头两手一起按，长按到尾端松手。',
  hard:'两个箭头左右手各按一个。金色留键可按住加分，另一手继续打。'
};
export function reset(){
  if(!st.notes.length)return;
  st.playing=false;stopSound();
  Object.assign(st,{pre:true,done:false,position:-Math.max(.05,1.55-st.notes[0].t),ai:0,si:0,feedback:[],lastRead:'',
    paidUntil:-1,payout:'',played:[],errors:[]});
  $('results').hidden=true;$('live').hidden=false;
  st.book=createScore(st.notes,st.level,$('practice').checked,st.plan);
  st.judge=createJudge(st.notes,e=>onNote(e,false),e=>onNote(e,true),credit);
  playText();repaint();
  hint(st.seed?'随机谱 #'+$('seed').value+'　输入谱号可复现，换谱会重新开始。':HELP[st.level]);
}
export async function toggle(){
  if(st.busy||st.starting||!st.clip||!st.notes.length)return;
  if(st.playing){pause();return;}
  if(st.done)reset();
  st.starting=true;
  try{
    await prepareSound();
    if(document.hidden||st.busy||openDialog())return;
    startMusic();
    st.pre=false;st.playing=true;playText();frame();
  }catch(e){
    if(audio.bank)stopSound();
    st.playing=false;playText();hint(isChinese(e.message)?e.message:'无法启动声音，请在新版浏览器中打开。',true);
  }finally{st.starting=false;}
}
export function restart(){const go=st.playing;reset();if(go)toggle();}
