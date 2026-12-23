// Choose difficulty, fixed or shuffled layout, and describe the chart.
import {layoutChart,chartActions} from '../chart/patterns.js';
import {starChart} from '../chart/stars.js';
import {makeScorePlan} from '../play/score.js';
import {$,timeText} from './dom.js';
import {st,views} from './state.js';
import {tuneTo,audition} from './audio.js';
import {reset,toggle,pause} from './round.js';

const round1=v=>Math.round(v*10)/10;
const NOTE_KINDS=[['单按',n=>n.type==='tap'&&!n.carryUntil&&!n.star],['长按',n=>n.type==='hold'],
  ['同向双押',n=>n.type==='pair'&&n.other==null],['异向双押',n=>n.other!=null],['留键',n=>n.carryUntil],
  ['单星',n=>n.star==='single'],['连星',n=>n.star==='link'],['双星',n=>n.star==='double']];
const FIXED={
  '固定谱':['固定谱 · 每次都按相同顺序演奏','固定谱保留每个落点、方向和键位。切换到随机谱可以按乐句重排，短连打仍可左右交替。'],
  '本机生成谱':['本机生成谱 · 已保存在这台设备上','这张谱由这台设备分析歌曲得出。换设备、换音频文件，谱面可能不同，所以成绩只记在本机。想和朋友打同一张谱，可以在「曲库」里导出谱面文件发给对方。'],
  '共享谱':['共享谱 · 来自别人导出的谱面文件','这张谱来自导入的谱面文件，已对齐到你的音频。成绩只记在本机。']
};
function describe(){
  const {notes,seed,analysis,song}=st,[tip,about]=FIXED[song.chartName];
  $('fixed').setAttribute('aria-pressed',String(!seed));
  $('random').setAttribute('aria-pressed',String(!!seed));
  $('seedBox').hidden=!seed;
  $('seed').value=seed?String(seed).padStart(5,'0'):'';
  $('advancedHelp').hidden=st.level!=='hard';
  $('origin').hidden=song.kind!=='mine';$('origin').textContent=song.chartName;$('origin').title=about;
  $('fixed').textContent=song.chartName==='本机生成谱'?'本机谱':song.chartName;$('fixed').title=tip;
  $('rankMain').hidden=!(views.ranks.available()&&song.boards?.[st.level]);
  $('patternHelp').textContent=seed?'随机谱 #'+$('seed').value+' 按乐句更换键位与路线，时点和长按时值不变。重打保留这张谱。输入 00001 至 99999 的谱号可复现同一首歌、同一难度的编排。':about;
  const stats=NOTE_KINDS.map(([name,fn])=>[name,notes.filter(fn).length]).filter(([,v])=>v)
    .map(([k,v])=>k+' '+v+(k==='连星'?' 颗（'+notes.filter(n=>n.star==='link'&&!n.chainPos).length+' 组）':''));
  $('inventory').replaceChildren(...stats.map(value=>{
    const tag=document.createElement('span');tag.textContent=value;return tag;
  }));
  const map=analysis.tempoMap||[],speeds=map.map(v=>round1(v.bpm));
  if(map.length)stats.push(...map.slice(0,12).map((v,i)=>timeText(v.t)+' · '+speeds[i]+' BPM'));
  $('meta').title=stats.join('　');
  const tempo=map.length?Math.round(Math.min(...speeds))+'–'+Math.round(Math.max(...speeds)):round1(analysis.bpm);
  st.tempoOverview=(analysis.bpm?tempo+' BPM · ':'')+notes.length+' 个音符';
  $('meta').textContent=st.tempoOverview;
}
export function useLevel(name){
  const {analysis,seed}=st;
  if(!analysis)return;
  st.level=name;tuneTo(analysis.charts.hard);
  const base=analysis.charts[name],layout=seed?layoutChart(base,analysis.bpm,seed):base;
  st.notes=$('starsOn').checked?starChart(layout,name,analysis.bpm):layout;
  st.plan=makeScorePlan(st.notes);st.actions=chartActions(st.notes);
  st.lead=Math.min(1.33,Math.max(.84,126/(analysis.bpm||115)));
  st.limit=name==='hard'?4:3;
  const stars=st.notes.some(n=>n.star);
  $('starHelp').hidden=!stars;$('starOpen').classList.toggle('hasStars',stars);
  views.results.rules(st.plan,st.notes,st.clip.duration);
  for(const b of document.querySelectorAll('button[data-level]')){
    b.setAttribute('aria-pressed',String(b.dataset.level===name));
    b.querySelector('span').textContent=analysis.charts[b.dataset.level].length;
  }
  describe();reset();
}
export function changeSeed(number){
  if(st.busy||!st.analysis||number===st.seed)return;
  st.seed=number;useLevel(st.level);audition();
}
function rollChart(){
  // Reveal a fresh first cue immediately, even if the first phrase is a solo.
  const first=st.analysis.charts[st.level][0];
  let id=1+Math.floor(Math.random()*99999);
  for(let i=0;i<24&&(id===st.seed||layoutChart([first],st.analysis.bpm,id)[0].k===st.notes[0].k);i++)id=id%99999+1;
  changeSeed(id);
}
export function setupChartPanel(){
  $('fixed').onclick=()=>changeSeed(0);
  $('random').onclick=()=>{if(!st.seed)rollChart();};
  $('reroll').onclick=rollChart;
  $('another').onclick=()=>{rollChart();toggle();};
  const old=()=>String(st.seed).padStart(5,'0');
  $('seed').onfocus=e=>{pause();e.target.select();};
  $('seed').oninput=e=>{e.target.value=e.target.value.replace(/\D/g,'').slice(0,5);};
  $('seed').onchange=e=>{
    const id=Number(e.target.value);
    if(id>0&&id<=99999&&id!==st.seed)changeSeed(id);else e.target.value=old();
  };
  $('seed').onkeydown=e=>{
    if(e.key==='Escape')e.target.value=old();
    if(e.key==='Enter'||e.key==='Escape'){e.preventDefault();e.target.blur();}
  };
  for(const b of document.querySelectorAll('button[data-level]'))b.onclick=()=>{
    if(!st.busy&&st.level!==b.dataset.level){useLevel(b.dataset.level);audition();}
  };
  $('starsOn').onchange=()=>{if(!st.busy)useLevel(st.level);};
}
