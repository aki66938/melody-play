// The help pages and the settings sheet, kept off the main screen.
import {$,setting} from './dom.js';
import {views} from './state.js';
import {pause} from './round.js';

export function setupMenu(){
  const tabs=[...document.querySelectorAll('[data-page]')];
  const turn=page=>{
    for(const b of tabs)b.setAttribute('aria-pressed',String(b.dataset.page===page));
    for(const s of document.querySelectorAll('[data-sheet]'))s.hidden=s.dataset.sheet!==page;
  };
  for(const b of tabs)b.onclick=()=>turn(b.dataset.page);
  // A mark on the button leads new players to the help once.
  $('rulesOpen').classList.toggle('fresh',!setting('seenRules'));
  $('rulesOpen').onclick=()=>{
    pause();setting('seenRules',1);$('rulesOpen').classList.remove('fresh');
    turn('keys');$('rules').showModal();
  };
  $('settingsOpen').onclick=()=>{pause();$('settings').showModal();};
  $('starOpen').onclick=()=>{pause();views.lab.open();};
  const cue=()=>document.body.classList.toggle('hints',$('hints').checked);
  $('hints').checked=setting('hints')==='1';cue();
  $('hints').onchange=()=>{setting('hints',$('hints').checked?1:0);cue();};
}
