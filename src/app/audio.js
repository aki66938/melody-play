// The audio context, the song clock and the hit sounds.
import {hitBank,safeOutput,MUSIC_GAIN,KIT_NAMES,songScale,loudnessCurve,hitInfo,prepareKit} from '../audio/hit-kit.js';
import {$,setting} from './dom.js';
import {st} from './state.js';

export const audio={ac:null,bank:null,mix:null,kit:'groove',loud:.95,scale:{tonic:2,tune:0},curve:null,onInterrupt:null};
let music=null,startAt=0,drift=null,lag=0;

export function readSoundSettings(){
  const kit=setting('kit'),loud=Number(setting('match')??.95);
  audio.kit=KIT_NAMES[kit]?kit:'groove';
  audio.loud=loud>=0&&loud<=1.5?loud:.95;
  setTimeout(()=>prepareKit(audio.kit),300);
}
// currentTime moves in hardware-sized steps and runs ahead of the speaker.
// Follow it with the page clock, then subtract the reported output delay.
function audioNow(){
  const page=performance.now()/1000,raw=audio.ac.currentTime-page;
  if(drift===null||Math.abs(raw-drift)>.12)drift=raw;
  else drift+=(raw-drift)*(raw>drift?.1:.01);
  return page+drift;
}
export function trackDelay(){
  const reported=(audio.ac.outputLatency||0)+(audio.ac.baseLatency||0);
  lag+=(Math.min(.4,Math.max(0,reported))-lag)*.06;
}
export const outputLag=()=>lag;
export const toSong=()=>st.playing?audioNow()-startAt-lag:st.position;
export const songStart=()=>startAt;

export function prepareSound(){
  if(!audio.ac){
    audio.ac=new (window.AudioContext||window.webkitAudioContext)({latencyHint:'interactive'});
    // A phone call or another app can stop the audio clock without hiding the page.
    audio.ac.addEventListener('statechange',()=>{if(st.playing&&audio.ac.state!=='running')audio.onInterrupt?.();});
  }
  const ac=audio.ac;
  if(!audio.bank){
    const output=safeOutput(ac);
    audio.bank=hitBank(ac,output);audio.bank.setKit(audio.kit);audio.bank.setVolume(audio.loud);
    audio.mix=ac.createGain();audio.mix.gain.value=MUSIC_GAIN;audio.mix.connect(output);
  }
  audio.bank.enable($('sfx').checked);
  let timer;
  return Promise.race([ac.resume(),new Promise((_,no)=>{timer=setTimeout(()=>no(Error('声音没有启动，请再点一次。')),2500);})])
    .finally(()=>clearTimeout(timer));
}
export function startMusic(){
  const ac=audio.ac;
  music=ac.createBufferSource();music.buffer=st.clip;music.connect(audio.mix);
  drift=null;startAt=ac.currentTime-st.position;
  music.start(Math.max(startAt,ac.currentTime),Math.max(0,st.position));
}
export function stopMusic(){
  if(music){music.onended=null;music.stop();music.disconnect();music=null;}
  audio.bank?.stop();
}
// Each hit borrows the melody note and the loudness at its place in the song.
export function listenTo(clip){audio.curve=loudnessCurve(clip);}
export function tuneTo(chart){audio.scale=songScale(chart);}
export const soundInfo=(i,when=0)=>hitInfo(st.notes,i,audio.scale,audio.curve,st.plan?.chance,when);
// Short sounds outside a round. They may be the first tap that unlocks audio.
export function blip(play){
  try{prepareSound().then(()=>play(audio.bank)).catch(()=>{});}catch{}
}
export function audition(){
  if($('sfx').checked)blip(bank=>bank.play('select',0,0,{tone:audio.scale.tonic,tune:audio.scale.tune}));
}
