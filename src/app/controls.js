// Keyboard, on-screen pads and swipes.
import {LEFT,RIGHT} from '../play/input.js';
import {starSwipes} from '../view/star-lab.js';
import {$,openDialog} from './dom.js';
import {st,views} from './state.js';
import {toSong,blip} from './audio.js';
import {pads,repaint} from './hud.js';
import {down,toggle,pause,onStop} from './round.js';

const pointers=new Map();
function timeOf(e){
  const late=performance.now()-e.timeStamp;
  return toSong()-st.shift-(late>0&&late<90?late*.001:0);
}
export function take(key,e){
  if(st.done||$('auto').checked)return;
  if(st.playing){down(key,timeOf(e));repaint();return;}
  if(st.busy||st.starting)return;
  const pad=pads.get(key);pad.classList.add('on');
  clearTimeout(pad.flash);
  pad.flash=setTimeout(()=>{if(!st.playing)pad.classList.remove('on');},115);
  blip(bank=>bank.play('tap',Math.max(LEFT.indexOf(key),RIGHT.indexOf(key)),0,{}));
}
function drop(key,e){
  if(!st.playing||$('auto').checked)return;
  st.judge.up(key,timeOf(e));repaint();
}
function buildPads(){
  for(const side of [0,1])for(let k=0;k<4;k++){
    const key=(side?RIGHT:LEFT)[k],b=document.createElement('button');
    b.style.setProperty('--color','var(--c'+k+')');
    // Left pads read as letter keys, right pads as arrow keys.
    const arrow='<svg aria-hidden="true" viewBox="0 0 24 24"><path transform="rotate('+k*90+' 12 12)" d="M12 2 21.5 12H16v9.5H8V12H2.5Z"/></svg>';
    b.innerHTML=side?arrow:'<b>'+key+'</b><kbd>'+arrow+'</kbd>';
    b.setAttribute('aria-label',(side?'方向键':key+' 键')+'，'+'上右下左'[k]);
    b.onpointerdown=e=>{
      e.preventDefault();if(pointers.has(e.pointerId))return;
      b.setPointerCapture(e.pointerId);pointers.set(e.pointerId,key);take(key,e);
    };
    b.onpointerup=b.onpointercancel=b.onlostpointercapture=e=>{
      if(pointers.has(e.pointerId)){pointers.delete(e.pointerId);drop(key,e);}
    };
    b.oncontextmenu=e=>e.preventDefault();
    $(side?'right':'left').append(b);pads.set(key,b);
  }
}
const ARROWS={ArrowUp:'↑',ArrowRight:'→',ArrowDown:'↓',ArrowLeft:'←'};
function keyOf(e){
  // A focused slider keeps its arrow keys until the song is running.
  if(ARROWS[e.code])return !st.playing&&e.target.matches?.('input[type=range]')?null:ARROWS[e.code];
  const key=e.code.startsWith('Key')?e.code.slice(3):'';
  return key&&LEFT.includes(key)?key:null;
}
export function setupControls(){
  buildPads();
  const clearSwipes=starSwipes($('stage'),()=>st.playing&&!$('auto').checked,(side,e)=>{
    const t=timeOf(e),g=st.judge;
    g.advance(t);
    if(!g.n?.star||st.book.state.failed)return;
    const key=(side?'←↑↓→':'DWAS').split('').find(k=>!g.keys.has(k));
    if(!key)return;
    down(key,t);g.up(key,t);repaint();
  });
  onStop(()=>{clearSwipes();pointers.clear();});
  window.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.altKey||e.metaKey||e.repeat||e.target.matches?.('input:not([type=checkbox]):not([type=range]),textarea'))return;
    const key=keyOf(e),box=openDialog();
    if(box){
      if(!key)return;
      if(box===$('starLab')){e.preventDefault();views.lab.trigger(key,e.timeStamp);}
      else if(box===$('soundBox')){e.preventDefault();take(key,e);}
      return;
    }
    if(e.code==='Space'){e.preventDefault();toggle();}
    else if(key){e.preventDefault();take(key,e);}
  });
  window.addEventListener('keyup',e=>{const key=keyOf(e);if(key)drop(key,e);});
  window.addEventListener('blur',pause);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
}
