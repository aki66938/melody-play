// Each contact owns one side. A new stroke (or a reversal) creates one pulse.
// A single long drag cannot sweep an entire chain, even when it crosses the midline.
import {createJudge,LEFT} from '../play/input.js';

export function starSwipes(area,enabled,pulse){
  const contacts=new Map();
  area.addEventListener('pointerdown',e=>{
    if(!enabled()||e.button!==0)return;
    const box=area.getBoundingClientRect();
    const side=e.clientX-box.left<box.width*.5?0:1;
    area.setPointerCapture(e.pointerId);e.preventDefault();
    contacts.set(e.pointerId,{side,x:e.clientX,y:e.clientY,dx:0,dy:0,at:e.timeStamp,armed:true});
  });
  area.addEventListener('pointermove',e=>{
    const p=contacts.get(e.pointerId);if(!p)return;
    if(!enabled()){contacts.delete(e.pointerId);return;}
    const x=e.clientX,y=e.clientY;
    if(!p.armed){
      // Follow the furthest point in the stroke; movement back from it is the next flick.
      const along=(x-p.x)*p.dx+(y-p.y)*p.dy;
      if(along>=0){p.x=x;p.y=y;return;}
      if(along> -13)return;
    }
    const a=x-p.x,b=y-p.y,distance=Math.hypot(a,b);
    if(distance<15)return;
    if(p.armed&&e.timeStamp-p.at>350){p.x=x;p.y=y;p.at=e.timeStamp;return;}
    Object.assign(p,{x,y,dx:a/distance,dy:b/distance,armed:false,at:e.timeStamp});
    pulse(p.side,e);
  });
  for(const type of ['pointerup','pointercancel','lostpointercapture'])
    area.addEventListener(type,e=>contacts.delete(e.pointerId));
  return ()=>contacts.clear();
}
export function setupStarLab($,sound){
  const dialog=$('starLab'),keys=new Map(),modes=[...dialog.querySelectorAll('[data-kind]')];
  const result=$('labResult'),lane=$('labLane');
  let kind='single',step=0,judge=null,first=0,timeout=0;
  const clearSwipe=starSwipes(lane,()=>dialog.open,(side,e)=>trigger(side?'←':'D',e.timeStamp));
  function show(value,count,hand=-1){
    result.textContent=value;
    [...$('labStars').children].forEach((s,i)=>s.classList.toggle('lit',i<count||i===hand));
  }
  function select(next){
    clearTimeout(timeout);clearSwipe();judge=null;step=0;kind=next;
    for(const button of modes)button.setAttribute('aria-pressed',String(button.dataset.kind===kind));
    lane.dataset.kind=kind;
    $('labStars').innerHTML='<i>★</i>'.repeat(kind==='link'?3:kind==='double'?2:1);
    const [short,detail]={
      single:['轻点 D 或 ←','单星像拨一下摇杆。左右手都可以，八个键任选一个。'],
      link:['依次试试 D　←　D','每颗星都要新按一下。可左右交替，也可以用 A、S、D 顺着一排键逐颗点。按住不会连发。'],
      double:['两手一起点 D + ←','左手 WASD 任选一键，右手方向键 任选一键。两次按下相隔最多 76 毫秒，松手先后不限。']
    }[kind];
    $('labExplain').textContent=detail;show(short,0);
  }
  function trigger(key,stamp){
    if(!dialog.open||!keys.has(key))return;
    const pad=keys.get(key);pad.classList.add('lit');clearTimeout(pad.timer);
    pad.timer=setTimeout(()=>pad.classList.remove('lit'),145);
    if(kind==='single'){
      show(key+'　单星命中',1);sound('star');return;
    }
    if(kind==='link'){
      if(step===3)step=0;
      step++;show(key+'　'+(step===3?'连星完成':step+' / 3'),step);
      sound(step===3?'linkEnd':'link',step-1);return;
    }
    const side=LEFT.includes(key)?0:1;
    if(!judge){
      first=stamp;
      judge=createJudge([{t:0,end:0,type:'tap',star:'double',k:0}],e=>{
        const delta=(e.ok?Math.round(stampDelta):Math.ceil(stampDelta))+' ms';
        show(e.ok?'双星命中　相差 '+delta:'相差 '+delta+'，再靠近一点',e.ok?2:0);
        sound(e.ok?'twinStar':'wrong');
      });
      judge.down(key,0);judge.up(key,0);
      show(key+'　再拨'+(side?'左':'右')+'边',0,side);
      sound('key');
      timeout=setTimeout(()=>{judge=null;show('左右各一下，同时拨动',0);},630);return;
    }
    const firstSide=LEFT.includes(judge.part.key)?0:1;
    if(firstSide===side){show('同一只手，换另一边',0,side);return;}
    clearTimeout(timeout);stampDelta=Math.max(0,stamp-first);
    judge.down(key,stampDelta/1000);judge=null;
  }
  let stampDelta=0;
  for(const name of ['WASD','↑←↓→']){
    const group=document.createElement('div');
    for(const key of name){
      const b=document.createElement('button');b.textContent=key;b.setAttribute('aria-label',key);
      b.onpointerdown=e=>{e.preventDefault();trigger(key,e.timeStamp);};
      b.onclick=e=>{if(!e.detail)trigger(key,e.timeStamp);};
      group.append(b);keys.set(key,b);
    }
    $('labKeys').append(group);
  }
  for(const b of modes)b.onclick=()=>select(b.dataset.kind);
  dialog.addEventListener('close',()=>{clearTimeout(timeout);clearSwipe();judge=null;});
  return {open(){select('single');dialog.showModal();},trigger};
}
