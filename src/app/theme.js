// Switch the look of the page and the stage. Charts, judging and scores never change.
import {$,setting} from './dom.js';
import {views} from './state.js';
import {repaint} from './hud.js';

const NAMES=['poster','neon'];
function wear(name){
  $('posterStyle').media=name==='poster'?'all':'not all';
  document.documentElement.dataset.theme=name;
  views.stage.use(name);
  for(const b of document.querySelectorAll('[data-look]'))b.setAttribute('aria-pressed',String(b.dataset.look===name));
  repaint();
}
export function setupTheme(){
  const saved=setting('theme');
  wear(NAMES.includes(saved)?saved:NAMES[0]);
  for(const b of document.querySelectorAll('[data-look]'))b.onclick=()=>{setting('theme',b.dataset.look);wear(b.dataset.look);};
}
