// Charts that travel between players. A file from someone else is untrusted,
// so it is rebuilt field by field.
import {samplePrint} from './align.js';

export const CHART_FORMAT='rhythm-play-chart';
const LEVELS=['easy','normal','hard'];
const encode=bytes=>{let s='';for(const b of bytes)s+=String.fromCharCode(b);return btoa(s);};
const decode=text=>Uint8Array.from(atob(text),c=>c.charCodeAt(0));

export function packChart({title,duration,analysis,print}){
  return {format:CHART_FORMAT,version:1,title,duration,bpm:analysis.bpm,...(analysis.tempoMap?{tempoMap:analysis.tempoMap}:{}),
    charts:analysis.charts,print:samplePrint(print).map(p=>({at:p.at,data:encode(p.data)}))};
}
const bad=()=>{throw Error('这不是有效的谱面文件。');};
const num=(v,lo,hi)=>typeof v==='number'&&v>=lo&&v<=hi?v:bad();
const int=(v,lo,hi)=>Number.isInteger(v)?num(v,lo,hi):bad();
function readNote(n,end){
  if(!n||typeof n!=='object'||!['tap','hold','pair'].includes(n.type))bad();
  const out={t:num(n.t,0,end),type:n.type,end:num(n.end,n.t,end+1),k:int(n.k,0,3),x:num(n.x,-.2,1.2),y:num(n.y,-.2,1.2),
    phrase:int(n.phrase,0,1e5),slot:int(n.slot,0,1e3),dir:n.dir===-1?-1:1,arc:int(n.arc??0,0,8)};
  if(n.pitch!=null)out.pitch=num(n.pitch,0,140);else out.pitch=null;
  if(n.source==='rhythm'||n.source==='melody')out.source=n.source;
  if(n.period!=null)out.period=num(n.period,.05,5);
  if(n.pickup)out.pickup=true;
  if(n.roll){out.roll=int(n.roll,2,64);out.step=int(n.step,0,n.roll-1);}
  if(n.other!=null)out.other=int(n.other,0,3);
  if(n.carryUntil!=null)out.carryUntil=num(n.carryUntil,n.t,end+1);
  return out;
}
export function readChart(raw){
  if(!raw||raw.format!==CHART_FORMAT)bad();
  if(raw.version!==1)throw Error('谱面文件来自更新的版本，请先更新游戏。');
  const duration=num(raw.duration,3,601),charts={};
  for(const level of LEVELS){
    const list=raw.charts?.[level];
    if(!Array.isArray(list)||list.length<3||list.length>12000)bad();
    charts[level]=list.map(n=>readNote(n,duration+1));
    if(charts[level].some((n,i)=>i&&n.t<charts[level][i-1].t))bad();
  }
  if(!Array.isArray(raw.print)||!raw.print.length||raw.print.length>6)bad();
  const print=raw.print.map(p=>{
    if(typeof p?.data!=='string'||p.data.length>8000)bad();
    let data;try{data=decode(p.data);}catch{bad();}
    return {at:int(p.at,0,70000),data};
  });
  const analysis={bpm:num(raw.bpm??0,0,400),charts};
  if(Array.isArray(raw.tempoMap)&&raw.tempoMap.length&&raw.tempoMap.length<500)
    analysis.tempoMap=raw.tempoMap.map(v=>({t:num(v?.t,0,duration),bpm:num(v?.bpm,20,400)}));
  return {title:String(raw.title??'').slice(0,120),duration,analysis,print};
}
// Move a whole chart. Notes that would start before the audio are dropped.
export function shiftChart(analysis,by){
  if(!by)return analysis;
  const move=v=>+(v+by).toFixed(4),charts={};
  for(const [level,list] of Object.entries(analysis.charts))charts[level]=list.filter(n=>n.t+by>=0)
    .map(n=>({...n,t:move(n.t),end:move(n.end),...(n.carryUntil!=null?{carryUntil:move(n.carryUntil)}:{})}));
  return {...analysis,charts,...(analysis.tempoMap?{tempoMap:analysis.tempoMap.map(v=>({...v,t:Math.max(0,move(v.t))}))}:{})};
}
