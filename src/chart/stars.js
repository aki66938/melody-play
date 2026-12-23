// Keep the locked chart intact: stars replace isolated attacks, never add a beat.
export function starChart(source,level,bpm){
  const notes=source.map(n=>({...n}));
  if(level==='easy'||notes.length<5)return notes;
  const hard=level==='hard'||level==='hell',beat=60/(bpm||120);
  const first=notes[0].t,end=notes.at(-1).end;
  let inside=-1;
  const free=notes.map((n,i)=>{
    if(n.carryUntil)inside=n.carryUntil;
    return i>0&&i+1<notes.length&&n.t>inside+.16&&n.type==='tap'&&!n.roll&&!notes[i+1]?.pickup;
  });
  const candidates={link:[],single:[],double:[]};
  for(let i=1;i<notes.length-1;i++){
    if(!free[i]||notes[i].t<first+1.55)continue;
    const a=notes[i],prev=notes[i-1],next=notes[i+1];
    const before=a.t-prev.end,after=next.t-a.t;
    if(before<.316)continue;
    const quiet=Math.min(before,after);
    const weight=Math.min(1.2,quiet)+.19*(a.source==='rhythm')+.09*(a.slot===0);
    if(after>=.316)candidates.single.push({i,j:i,weight});
    if(quiet>=(hard?.342:.36))candidates.double.push({i,j:i,weight:weight+.1*(a.phrase!==next.phrase)});
    for(let j=i+1;j<Math.min(notes.length-1,i+4);j++){
      const b=notes[j],gap=b.t-notes[j-1].t;
      if(!free[j]||a.phrase!==b.phrase||gap<(hard?.245:.3)||gap>Math.max(.69,(a.period||beat)*1.48))break;
      if(notes[j+1].t-b.t<.316||j===i+1)continue;
      const gaps=notes.slice(i+1,j+1).map((n,k)=>n.t-notes[i+k].t);
      const jitter=Math.max(...gaps)-Math.min(...gaps);
      if(jitter>.26)continue;
      candidates.link.push({i,j,weight:.40*(j-i)-2*jitter+.12*(a.slot===0)});
    }
  }
  const blocks=Math.max(1,Math.round((end-first)/(hard?21:30)));
  const length=(end-first)/blocks,used=[];
  const fits=({i,j})=>!used.some(o=>notes[j].t+1.45>notes[o.i].t&&notes[i].t<notes[o.j].t+1.45);
  const pick=(kind,start,goal,stop)=>{
    const list=candidates[kind].filter(o=>notes[o.i].t>=start&&notes[o.j].t<=stop&&fits(o));
    const cost=o=>Math.abs((notes[o.i].t+notes[o.j].t)*.5-goal)-1.7*o.weight;
    const group=list.sort((a,b)=>cost(a)-cost(b))[0];
    if(!group)return;
    used.push(group);
    const {i,j}=group;
    for(let k=i;k<=j;k++){
      notes[k].star=kind;
      if(kind==='link')Object.assign(notes[k],{chainPos:k-i,chainLength:j-i+1});
    }
  };
  for(let segment=0;segment<blocks;segment++){
    const start=first+segment*length,stop=start+length;
    // Reserve a whole line first. A chart with no viable run simply uses isolated stars.
    pick('link',start,start+.46*length,stop);
    pick('single',start,start+.15*length,stop);
    pick('double',start,start+.78*length,stop);
    if(hard&&length>17)pick('single',start,start+.92*length,stop);
  }
  return notes;
}
