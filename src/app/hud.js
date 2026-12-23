// Text, meters and key lights around the stage. Reads the round, never changes it.
import {keysFor,LEFT,RIGHT} from '../play/input.js';
import {RANKS,PASS} from '../play/score.js';
import {$,timeText} from './dom.js';
import {st,views} from './state.js';
import {toSong} from './audio.js';

export const pads=new Map();
const LEVELS={easy:'入门',normal:'标准',hard:'挑战',hell:'地狱'};

function badges(label,count,current,start,first,flip){
  const guide=$('guide');let key=first;
  guide.replaceChildren(document.createTextNode(label));
  for(let j=0;j<count;j++){
    key=st.played[start+j]||key;
    const badge=document.createElement('span');
    badge.className=j===current?'now':j<current?'past':'';
    badge.textContent=key;guide.append(badge);key=flip(key);
  }
}
// Fingering is only a suggestion. Follow the hand actually used for the
// latest hit, with both physical buttons still accepted by the judge.
function suggest(n,auto){
  const start=st.judge.at-n.step,right=RIGHT[n.k],left=LEFT[n.k];
  badges(n.roll+' 连打建议 ',n.roll,n.step,start,auto&&start%2?left:right,key=>key===right?left:right);
}
function holdMeter(t){
  const g=st.judge,carry=g.carry,held=carry||g.held,rail=$('holdRail');
  rail.hidden=!held;
  if(!held)return;
  const n=carry?carry.n:g.n,stop=carry?n.carryUntil:n.end,left=Math.max(0,stop-t);
  rail.classList.toggle('gold',!!carry);
  $('holdLabel').textContent=carry?'留住 '+held.key:(left<=.072?'松开 ':'按住 ')+held.key;
  $('holdFill').style.width=Math.max(0,100*(1-left/(stop-n.t)))+'%';
  $('holdTime').textContent=left.toFixed(2)+'s';
}
function guidance(n,auto){
  const g=st.judge;
  if(n.star){
    const double=n.star==='double',link=n.star==='link',first=g.part?.key;
    $('next').textContent=double?(first?'再拨'+(LEFT.includes(first)?'右手':'左手'):'双星　D + ←'):
      link?'连星　'+(n.chainPos+1)+' / '+n.chainLength:'单星　D 或 ←';
    if(link)badges('逐颗点 ',n.chainLength,n.chainPos,g.at-n.chainPos,'D',key=>LEFT.includes(key)?'←':'D');
    else $('guide').textContent=double?'两侧各点一键，或双指同时滑':'任意键点一次，或在画面短滑';
    return;
  }
  const [L,R]=keysFor(n),pair=n.type==='pair',dual=n.other!=null;
  const free=g.carry?(LEFT.includes(g.carry.key)?R:L):null;
  $('next').textContent=g.held?'按住 '+g.held.key:g.part?'再按 '+(g.part.key===L?R:L):
    free?'按 '+free:'按 '+L+(pair?' + ':' 或 ')+R;
  if(n.roll)suggest(n,auto);
  else $('guide').textContent=g.held?'尾圈重合时松开原键':g.carry?'留住 '+g.carry.key+'，另一手继续打':
    n.carryUntil?'留键，按住可额外加分':dual?'左箭头用左手，右箭头用右手，同时按':pair?'两个箭头，两手同时按':
    n.type==='hold'?(n.pickup?'这一下按住，尾圈到时松开':'长按，尾圈到时松开'):
    st.notes[g.at+1]?.pickup?'先点一下，下一拍按住':'箭头重合时按下，左右手可交替';
}
export function showHit(e,head,hit){
  const {grade,col,quality,phase,link}=hit;
  const ms=Math.sign(e.err)*Math.round(Math.abs(e.err)*1000),ok=quality<4;
  const timing=ms===0?'正中':(ms<0?'早 ':'晚 ')+Math.abs(ms)+' ms';
  const detail=!ok?e.why:link?'连星 +'+link:quality!==0?timing:e.n.star?e.why:phase==='tail'?'松手':phase==='pair'?'双押':'';
  st.feedback.push({...e,ok,grade,col,detail,head,quality});
  if(st.feedback.length>5)st.feedback.shift();
  $('rank').textContent=grade;
  $('accuracy').textContent=ok?(head&&quality===0?'按住':timing):e.why;
  $('readout').dataset.short=ok?(head?'按住':timing):e.why;
  $('readout').style.color=col;
}
// The highlight section is on while its notes are being judged.
function isHot(t){
  const c=st.plan.chance,g=st.judge;
  return !!c&&g.at>=c.l&&g.at<=c.r&&t>=c.start-.116;
}
function scoreboard(t,at,n,auto,hot){
  const g=st.judge,s=st.book.state,board=$('live').querySelector('.board');
  const banner=st.payout&&t<st.paidUntil?st.payout:hot?'高潮段 ×2':auto?'自动演示':$('practice').checked?'练习模式':'';
  const tag=[g.at,!!g.held,g.part?.key,g.carry?.key,banner,s.judged,s.score,st.playing,st.pre].join('/');
  if(st.lastRead===tag)return;
  st.lastRead=tag;
  $('mode').textContent=banner;
  $('mode').classList.toggle('hot',hot);board.classList.toggle('hot',hot);document.body.classList.toggle('hot',hot);board.classList.toggle('cover',st.pre);
  const goal=RANKS.find(o=>o.score>s.score)||RANKS.at(-1);
  $('goalText').textContent=goal.score===PASS?'通关':goal.name;
  $('hits').textContent=Math.floor(s.score/1000)/10+' / '+goal.score/10000+' 万';
  $('hits').parentElement.title='当前得分 / '+goal.name+' 级所需得分';
  $('combo').textContent=s.combo;
  $('score').textContent=String(s.score).padStart(7,'0');
  $('energy').style.width=s.energy+'%';
  $('energy').classList.toggle('low',s.energy<=24);
  board.classList.toggle('danger',s.energy<=24&&!hot&&!$('practice').checked);
  $('hits').parentElement.classList.toggle('met',s.score>=PASS);
  $('guide').classList.toggle('roll',!!n?.roll||n?.star==='link');
  $('next').classList.toggle('starText',!!n?.star);
  if(n)guidance(n,auto);
  else{$('next').textContent='尾奏';$('guide').textContent='最高连击 '+s.best;}
}
function lightPads(t,n){
  const g=st.judge,target=n&&keysFor(n);
  const starKey=n?.star==='link'?$('guide').querySelector('.now')?.textContent:null;
  for(const [key,p] of pads){
    p.classList.toggle('kept',key===g.carry?.key);
    p.classList.toggle('on',g.keys.has(key)||(st.lights[key]||-20)>t);
    if(n?.star){
      const active=!g.part||LEFT.includes(key)!==LEFT.includes(g.part.key);
      p.classList.remove('next');
      p.classList.toggle('starReady',active&&(starKey?starKey===key:target.includes(key)));
      continue;
    }
    p.classList.remove('starReady');
    p.classList.toggle('next',!!n&&(g.held?key===g.held.key:g.part?key!==g.part.key&&target.includes(key):target.includes(key)));
  }
}
export function repaint(){
  if(st.empty){$('live').querySelector('.board').classList.add('cover');views.stage.draw({pre:true,level:'',meta:'选一首歌，马上开打'});return;}
  if(st.done||!st.judge||!st.clip)return;
  const at=toSong(),t=at-st.shift,n=st.judge.n,auto=$('auto').checked,hot=isHot(t);
  $('elapsed').style.width=Math.min(100,Math.max(0,100*at/st.clip.duration))+'%';
  const now=timeText(at);if($('now').textContent!==now)$('now').textContent=now;
  holdMeter(t);scoreboard(t,at,n,auto,hot);lightPads(t,n);
  const latest=st.feedback[st.feedback.length-1],hide=!latest||t-latest.t>.72;
  if($('readout').hidden!==hide)$('readout').hidden=hide;
  if(st.analysis?.tempoMap?.length){
    const part=st.analysis.tempoMap.findLast(x=>x.t<=t);
    const label=!st.pre&&part?Math.round(part.bpm*10)/10+' BPM · '+st.notes.length+' 个音符':st.tempoOverview;
    if($('meta').textContent!==label)$('meta').textContent=label;
  }
  views.stage.draw({g:st.judge,t,notes:st.notes,feedback:st.feedback,pre:st.pre,lead:st.lead,limit:st.limit,
    hot,combo:st.book.state.combo,level:LEVELS[st.level],
    meta:st.tempoOverview+(st.seed?' · 随机谱':'')});
}
export function playText(){
  const word=st.busy?'请稍等…':st.done?'再来一次':st.playing?'暂停':st.pre?($('auto').checked?'播放演示':$('practice').checked?'开始练习':'开始演奏'):'继续';
  $('field').classList.toggle('touchPlaying',st.playing);
  if(st.empty&&!st.busy){$('play').innerHTML='<svg><use href="#i-folder"/></svg>导入一首歌';return;}
  $('play').innerHTML='<svg><use href="#i-'+(st.playing?'pause':'play')+'"/></svg>'+word+' <span>空格</span>';
}
const NEEDS_SONG=['play','auto','practice','back','offset','rulesOpen','starOpen','retry','toMenu','tryManual','fixed','random','reroll','seed','another'];
export function lock(on){
  st.busy=on;
  for(const b of document.querySelectorAll('button[data-level]'))b.disabled=on||!st.analysis;
  $('library').disabled=on;
  for(const id of NEEDS_SONG)$(id).disabled=on||!(st.notes.length||st.empty&&(id==='play'||id==='rulesOpen'));
  playText();
}
