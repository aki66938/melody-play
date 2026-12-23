// Pick a hit sound and its loudness relative to the song.
import {$,setting} from './dom.js';
import {audio,blip,audition} from './audio.js';
import {pause} from './round.js';

let samples=[];
function sample(){
  for(const id of samples)clearTimeout(id);samples=[];
  if(!$('sfx').checked)$('sfx').checked=true;
  const {scale}=audio,info={tune:scale.tune},third=scale.mode==='minor'?3:4;
  blip(bank=>{
    for(const [at,kind,k,step] of [[0,'tap',0,0],[200,'tap',1,0],[400,'tap',2,0],[600,'tap',3,0],[850,'double',2,0],[1150,'link',0,0],[1320,'link',1,third],[1490,'linkEnd',0,7]])
      samples.push(setTimeout(()=>{if($('soundBox').open)bank.play(kind,k,0,{...info,tone:(scale.tonic+step)%12});},at));
  });
}
function show(){
  for(const b of document.querySelectorAll('[data-kit]'))b.setAttribute('aria-pressed',String(b.dataset.kit===audio.kit));
  $('loud').value=Math.round(audio.loud*100);$('loudText').textContent=Math.round(audio.loud*100)+'%';
}
export function setupSoundPanel(){
  for(const b of document.querySelectorAll('[data-kit]'))b.onclick=()=>{
    audio.kit=b.dataset.kit;setting('kit',audio.kit);audio.bank?.setKit(audio.kit);show();sample();
  };
  $('loud').oninput=()=>{audio.loud=$('loud').value/100;audio.bank?.setVolume(audio.loud);setting('match',audio.loud);show();};
  $('loud').onchange=sample;
  $('soundOpen').onclick=()=>{pause();show();$('soundBox').showModal();};
  $('sfx').onchange=()=>{audio.bank?.enable($('sfx').checked);audition();};
}
