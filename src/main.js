import './compat.js';
import {EDITION} from './edition.js';
import {setupStage} from './view/stage.js';
import {resultPanel} from './view/results.js';
import {rankPanel} from './view/ranking.js';
import {setupStarLab} from './view/star-lab.js';
import {$,hint,setting,timeText} from './app/dom.js';
import {st,views} from './app/state.js';
import {audio,blip,readSoundSettings} from './app/audio.js';
import {repaint} from './app/hud.js';
import {pause,reset,restart,toggle,setOffset,takeAdvice} from './app/round.js';
import {setupControls} from './app/controls.js';
import {setupChartPanel} from './app/chart-panel.js';
import {setupSoundPanel} from './app/sound-panel.js';
import {setupMenu} from './app/menu.js';
import {setupTheme} from './app/theme.js';
import {setupLibrary,openFirst} from './app/library.js';

views.stage=setupStage($('stage'),$('field'));
views.results=resultPanel($,timeText);
views.ranks=rankPanel($,{easy:'入门',normal:'标准',hard:'挑战',hell:'地狱'},EDITION.sdk);
views.lab=setupStarLab($,(kind,k=0)=>{
  if($('sfx').checked)blip(bank=>{if($('starLab').open)bank.play(kind,k,0,{tone:kind==='link'?[0,2,4,7][k]:kind==='linkEnd'?7:0});});
});
audio.onInterrupt=()=>{pause();hint('声音被系统中断，点「继续」接着打。',true);};
setupControls();setupChartPanel();setupSoundPanel();setupMenu();setupTheme();setupLibrary();
const fitStage=new ResizeObserver(()=>{views.stage.resize();repaint();});
fitStage.observe($('stage'));fitStage.observe($('field'));

for(const id of ['auto','practice'])$(id).onchange=()=>{
  if($(id).checked)$(id==='auto'?'practice':'auto').checked=false;
  restart();
};
const showRanks=()=>{pause();views.ranks.open(st.song.boards[st.level],st.level);};
$('rankMain').onclick=$('rankOpen').onclick=showRanks;
$('play').onclick=$('retry').onclick=toggle;
$('back').onclick=restart;
$('toMenu').onclick=()=>{reset();$('play').focus({preventScroll:true});};
$('tryManual').onclick=()=>{
  const training=!$('auto').checked&&!$('practice').checked;
  $('auto').checked=false;$('practice').checked=training;reset();toggle();
};
$('offset').oninput=e=>{setOffset(+e.target.value);repaint();};
$('syncFix').onclick=takeAdvice;
const saved=Number(setting('offset'));
if(saved&&Math.abs(saved)<=250)setOffset(saved);
readSoundSettings();
openFirst();
/* TEST HOOK */
