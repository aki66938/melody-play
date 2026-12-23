// The chart stores timing separately from each hand's route through the phrase.
import {keysFor} from '../play/input.js';

export function groupsOf(notes){
  const rows=[];
  for(const n of notes){
    if(!rows.length||rows.at(-1)[0].phrase!==n.phrase)rows.push([]);
    rows.at(-1).push(n);
  }
  return rows;
}
export function designChart(source,level,bpm){
  const notes=source.map(n=>({...n}));
  const rows=groupsOf(notes),beat=60/(bpm||120);
  if(level==='hard'){
    // A different shape on the right is always explicit. Keep alternating runs intact.
    const pairs=notes.filter(n=>n.type==='pair');
    pairs.forEach((n,i)=>{
      if(i%2===1||pairs.length===1)n.other=(n.k+((i>>1)%2?3:1))%4;
    });
    // Only ordinary taps can follow a bonus hold. No need for more than two thumbs.
    let nextFree=1.15;
    for(const row of rows){
      for(let i=0;i<row.length-1;i++){
        const n=row[i],start=notes.indexOf(n),prev=notes[start-1];
        if(n.t<nextFree||n.roll||n.type!=='tap'||prev&&n.t-prev.end<.34)continue;
        const inner=[];
        for(let j=i+1;j<Math.min(i+3,row.length);j++){
          const p=row[j],gap=p.t-row[j-1].t;
          if(p.type!=='tap'||p.roll||gap<.34||gap>Math.max(.7,(p.period||beat)*1.55)||p.t-n.t>1.38)break;
          const after=notes[start+j-i+1];
          if(!after||after.t-p.t<.445)break;
          inner.push(p);
        }
        if(!inner.length)continue;
        const used=new Set(inner.map(p=>p.k));
        if(used.has(n.k))n.k=[(n.k+1)%4,(n.k+3)%4,(n.k+2)%4].find(k=>!used.has(k));
        n.carryUntil=+(inner.at(-1).t+.20).toFixed(4);
        nextFree=n.carryUntil+Math.max(4.65,(n.period||beat)*11);
        break;
      }
    }
  }
  return layoutChart(notes,bpm,0);
}
// Seed zero is the fixed arrangement. Use one bijection per phrase, including
// every inner note of a carry, and the same one for both halves of a chord.
export function layoutChart(base,bpm,seed){
  const notes=base.map(n=>({...n})),rows=groupsOf(notes),beat=60/(bpm||120);
  let state=(seed^0x79ad35bf)>>>0;
  function random(){
    state=(Math.imul(1664525,state)+1013904223)>>>0;
    return (state^(state>>>16))>>>0;
  }
  const flip=seed&&random()%2?-1:1;
  let prev=.5;
  for(let i=0;i<rows.length;i++){
    const row=rows[i],first=row[0],count=row.length;
    const dir=first.dir*flip,roll=!!first.roll,turn=seed?1+random()%3:0;
    const sign=seed&&random()%2?-1:1,remap=k=>(4+turn+sign*k)%4;
    // Gaps give a preview of the rhythm. Subdivisions of a roll stay regular.
    const grid=[0];
    for(let j=1;j<count;j++){
      const gap=(row[j].t-row[j-1].t)/(row[j].period||beat);
      grid.push(grid.at(-1)+(roll?1:Math.min(1.45,Math.max(.75,Math.sqrt(gap)))));
    }
    const width=Math.min(.715,Math.max(.18*(count-1),grid.at(-1)*(seed?.198+(random()%30)/1000:.212)));
    const left=.5-width/2;
    const start=dir===1?left:1-left;
    const shift=count===1?Math.max(-.16,Math.min(.16,prev-.5)):
      Math.max(.135-left,Math.min(left-.135,(prev-start)*.65));
    const style=seed?random()%4:i%4,arc=seed?random()%3:Math.floor(i/2)%3;
    const bend=roll?0:[0,.083,-.059,.028][style];
    for(let j=0;j<count;j++){
      const n=row[j],u=grid[j]/(grid.at(-1)||1);
      n.k=remap(n.k);
      if(n.other!=null)n.other=remap(n.other);
      n.x=+(start+shift+dir*width*u).toFixed(5);
      const slope=roll?0:(style===3?.10:0)*(u-.5);
      n.y=+((dir===1?.269:.731)+dir*(slope+bend*Math.sin(Math.PI*u))).toFixed(5);
      n.dir=dir;n.arc=arc;
    }
    prev=row.at(-1).x;
  }
  return notes;
}
// Hell keeps the rhythm of the hardest chart and draws every direction on its own.
// Each song has one fixed draw, taken from its own timing, so scores can be compared.
export function hellChart(base,seed=0){
  let state=(0x9e3779b9^seed)>>>0;
  for(const n of base)state=Math.imul(state^Math.round(n.t*1000),16777619)>>>0;
  const draw=size=>{
    state=(state+0x6d2b79f5)>>>0;
    let v=Math.imul(state^(state>>>15),state|1);
    v^=v+Math.imul(v^(v>>>7),v|61);
    return ((v^(v>>>14))>>>0)%size;
  };
  let until=-1,busy=-1;
  return base.map(({roll,step,other,...n})=>{
    // A key that is still held down cannot be asked for again.
    const ways=[0,1,2,3].filter(k=>n.t>until||k!==busy);
    n.k=ways[draw(ways.length)];
    if(n.type==='pair'){const right=draw(4);if(right!==n.k)n.other=right;}
    if(n.carryUntil){until=n.carryUntil;busy=n.k;}
    return n;
  });
}
export function chartFor({charts,bpm},level,seed=0){
  const base=level==='hell'?charts.hard:charts[level],layout=seed?layoutChart(base,bpm,seed):base;
  return level==='hell'?hellChart(layout,seed):layout;
}
export function chartActions(notes,buttons=keysFor){
  const out=[];
  let occupied=-1,until=-1;
  notes.forEach((n,index)=>{
    const both=n.star?n.star==='double':n.type==='pair';
    const sides=both?[0,1]:[n.star==='link'?n.chainPos%2:n.t<until?1-occupied:index%2?0:1];
    if(n.carryUntil){occupied=sides[0];until=n.carryUntil;}
    for(const side of sides){
      const key=buttons(n)[side];
      out.push({t:n.t,key,index},{t:n.carryUntil??(n.type==='hold'?n.end:n.t+.06),key,index,up:true});
    }
  });
  return out.sort((a,b)=>a.t-b.t);
}
export function finishCharts(source){
  const charts={};
  for(const [level,base] of Object.entries(source.charts))charts[level]=designChart(base,level,source.bpm);
  return {bpm:source.bpm,charts,...(source.tempoMap?{tempoMap:source.tempoMap}:{})};
}
