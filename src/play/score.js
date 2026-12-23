// All score events use the same audio-time offsets as input.js.
// Every chart tops out at exactly 1,000,000:
//   judgements 900,000 (850,000 when the chart has links or carries), highlight section counts double
//   best combo 100,000
//   skill 50,000, shared equally by complete links and carries held to the end
export const HIT_NAMES=['PERFECT','GREAT','GOOD','BAD','MISS'];
export const HIT_WEIGHTS=[1,.8,.4,.1,0];
export const HIT_COLORS=['#ffdf74','#76f6e1','#9cc8ff','#dcacff','#ff92a1'];
export const RANKS=[['C',600000],['B',700000],['A',800000],['S',900000],['SS',950000],['SSS',990000]]
  .map(([name,score])=>({name,score}));
export const PASS=RANKS[0].score;
const COMBO=100000,SKILL=50000;
export function gradeIndex(ok,err){
  const ms=Math.abs(err)*1000;
  return !ok?4:ms<=36.000001?0:ms<=78.000001?1:ms<=100.000001?2:ms<=116.000001?3:4;
}
export function rankFor(score,failed){
  return failed?'F':RANKS.findLast(row=>score>=row.score)?.name||'D';
}
export function makeScorePlan(notes){
  const total=notes.reduce((s,n)=>s+(n.type==='hold'?2:1),0);
  // Search complete phrases, without cutting a roll, a chord or a hold.
  let chance=null,best=-Infinity;
  const want=Math.max(13,Math.min(52,Math.round(total*.21)));
  for(let l=0;l<notes.length&&total>=20;l++){
    if(l<notes.length*.30||notes[l].step>0||notes[l].phrase!=null&&notes[l].phrase===notes[l-1]?.phrase)continue;
    let count=0,accents=0;
    for(let r=l;r<notes.length;r++){
      const n=notes[r];
      count+=n.type==='hold'?2:1;
      accents+=n.type==='pair'?1:n.roll?.25:0;
      if(count>want+6)break;
      if(count<Math.max(13,want-4)||n.step+1<n.roll||n.phrase!=null&&notes[r+1]?.phrase===n.phrase)continue;
      const length=Math.max(.5,n.end-notes[l].t);
      const weight=Math.min(4,count/length)*.55+accents*.07-Math.abs(want-count)*.16
        -4*Math.abs((l+r+1)/2/notes.length-.73);
      if(weight>best){
        best=weight;
        chance={l,r,count,start:notes[l].t,end:n.end};
      }
    }
  }
  const weight=total+(chance?.count||0);
  const skills=notes.filter(n=>n.star==='link'?n.chainPos===n.chainLength-1:n.carryUntil>n.t).length;
  return {total,chance,weight,skills};
}
export function createScore(notes,level='normal',practice=false,plan=makeScorePlan(notes)){
  const {chance,total,weight,skills}=plan,judgePool=1e6-COMBO-(skills?SKILL:0);
  const loss=({easy:4,normal:6,hard:8,hell:8})[level];
  const initial=()=>({score:0,hitScore:0,comboScore:0,skillScore:0,gained:0,skill:0,
    combo:0,best:0,judged:0,good:0,counts:[0,0,0,0,0],energy:60,failed:false,
    starGood:0,links:0,chainHits:0,
    early:0,late:0});
  let state=initial(),pending=null;
  const carryStarts=new Map();
  // Returns how much the total rose.
  function tally(){
    const s=state,before=s.score;
    s.hitScore=Math.round(judgePool*s.gained/weight);
    s.comboScore=Math.round(COMBO*s.best/total);
    s.skillScore=skills?Math.round(SKILL*s.skill/skills):0;
    s.score=s.hitScore+s.comboScore+s.skillScore;
    return s.score-before;
  }
  function post(i,e,phase,quality){
    const s=state;
    if(s.failed||s.judged>=total)return null;
    const success=quality<2;
    const inChance=!!chance&&i>=chance.l&&i<=chance.r;
    s.counts[quality]++;s.judged++;
    if(success){s.good++;s.combo++;s.best=Math.max(s.best,s.combo);}else s.combo=0;
    if(quality>0&&quality<4) e.err<0?s.early++:s.late++;
    // Tenths keep the sum exact, so a full run lands on 1,000,000.
    s.gained=Math.round(10*(s.gained+HIT_WEIGHTS[quality]*(inChance?2:1)))/10;
    tally();
    if(!inChance)s.energy=Math.max(0,Math.min(100,s.energy+[2,1,0,-loss/2,-loss][quality]));
    if(!practice&&!s.energy)s.failed=true;
    // Linked targets remain individual judgements. Only an intact string earns this award.
    const n=notes[i];
    let link=0;
    if(n.star&&success)s.starGood++;
    if(n.star==='link'){
      if(n.chainPos===0)s.chainHits=0;
      s.chainHits=success&&s.chainHits===n.chainPos?s.chainHits+1:0;
      if(n.chainPos===n.chainLength-1&&s.chainHits===n.chainLength){
        s.links++;s.skill++;link=tally();
      }
    }else s.chainHits=0;
    return {phase,quality,grade:HIT_NAMES[quality],col:HIT_COLORS[quality],link,inChance};
  }
  function head(i,e){
    if(pending||state.failed)return null;
    const grade=gradeIndex(e.ok,e.err);
    pending={i,grade,at:e.t,before:{...state,counts:[...state.counts]}};
    return post(i,e,'head',grade);
  }
  function finish(i,e){
    if(state.failed)return null;
    const n=notes[i],grade=gradeIndex(e.ok,e.err);
    if(n.type!=='hold'){
      const award=post(i,e,n.type,grade);
      if(award&&n.type==='tap'&&grade<=1&&n.carryUntil>Math.max(n.t,e.t)){
        carryStarts.set(i,Math.max(n.t,e.t));
      }
      return award;
    }
    // A missed head leaves no valid release. Both slots still belong to the chart.
    if(!pending){
      const miss=post(i,e,'head',4);
      return post(i,e,'tail',4)||miss;
    }
    pending=null;
    return post(i,e,'tail',grade);
  }
  // The tap already counted toward the grade, combo, energy and chance section.
  function creditCarry(e){
    const start=carryStarts.get(e.index);
    if(start==null||state.failed||notes[e.index]!==e.n||
        !Number.isFinite(e.t)||!Number.isFinite(e.seconds)||e.seconds<0)return 0;
    carryStarts.delete(e.index);
    const until=e.n.carryUntil;
    const elapsed=Math.max(0,Math.min(e.seconds,Math.min(until,e.t)-start));
    const full=e.full&&elapsed>=until-start-1e-9;
    state.skill+=full?1:Math.min(1,elapsed/(until-e.n.t));
    return tally();
  }
  function undoHead(){
    if(pending){state=pending.before;pending=null;}
  }
  function summary(){
    const s=state,rank=rankFor(s.score,s.failed);
    const next=RANKS.find(row=>row.score>s.score);
    return {...s,counts:[...s.counts],total,rank,next,rate:100*s.gained/weight,full:s.good===total,flawless:s.counts[0]===total,
      clear:!s.failed&&s.score>=PASS};
  }
  return {head,finish,creditCarry,undoHead,summary,plan,get state(){return state;}};
}
