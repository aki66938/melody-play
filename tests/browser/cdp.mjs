// 用本机 Chrome 无头静音打开打包页。只依赖 Node 自带的 WebSocket，不联网。
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {buildEdition} from '../../tools/build.mjs';
import {demo} from '../fixtures/demo-synth.js';
import {songScript} from '../../tools/songs.mjs';
import {packChart} from '../../src/songs/chart-file.js';
import {createPrint} from '../../src/songs/align.js';
import {pathToFileURL} from 'node:url';
const CHROME=process.env.CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe';
// Only the test copy exposes the round. The bundle keeps one constant per module.
const EXPOSE=`<script>window.__t={finish:_app_round.endRound,stage:_app_state.views.stage,load:()=>_app_library.openSong('turning-point'),
  add:_app_library.addFiles,open:_app_library.openSong,list:_songs_store.listSongs,toggle:_app_round.toggle,reset:_app_round.reset,pause:_app_round.pause,
  useLevel:_app_chart_panel.useLevel,toSong:_app_audio.toSong,chartActions:_chart_patterns.chartActions,keysFor:_play_input.keysFor,
  get g(){return _app_state.st.judge},get ac(){return _app_audio.audio.ac},get bank(){return _app_audio.audio.bank},
  set position(v){_app_state.st.position=v},get position(){return _app_state.st.position}};
for(const k of ['notes','book','playing','done','clip','busy','lead','limit','level','analysis','song'])Object.defineProperty(__t,k,{get:()=>_app_state.st[k]});</script>`;
export const TMP=fs.mkdtempSync(path.join(os.tmpdir(),'melody-play-'));
process.on('exit',()=>{try{fs.rmSync(TMP,{recursive:true,force:true});}catch{}});
let made=0;
let own=null;
function testSong(){
  if(own)return own;
  const d=demo(),meter=createPrint(d.sr);meter.add(d.pcm,0,d.pcm.length);
  const analysis=JSON.parse(fs.readFileSync(new URL('../fixtures/turning-point.json',import.meta.url),'utf8'));
  own={id:'turning-point',title:'折返点',artist:'测试曲',duration:25.6,license:{name:'CC BY-NC-SA 4.0'},source:'测试',boards:{easy:1,normal:2,hard:3},audio:wav('turning-point.wav',{gain:1}),
    chart:JSON.parse(JSON.stringify(packChart({title:'折返点',duration:analysis.duration,analysis,print:meter.finish()})))};
  fs.mkdirSync(path.join(TMP,'songs'),{recursive:true});fs.writeFileSync(path.join(TMP,'songs/turning-point.js'),songScript(own));
  return own;
}
export function testPage({edition='open',before='',songs=[testSong()],html=''}={}){
  html=html||buildEdition(edition,songs).html;
  html=html.replace('</body>',()=>EXPOSE+'</body>');
  if(before)html=html.replace('<script>',()=>'<script>'+before+'</script><script>');
  const out=path.join(TMP,'page'+(++made)+'.html');fs.writeFileSync(out,html);
  return pathToFileURL(out).href;
}
// A copy of the demo as a WAV file: seconds of silence in front (or cut away), level, speed.
export function wav(name,{shift=0,gain=.8,speed=1}={}){
  const d=demo(),n=Math.round(shift*d.sr),pcm=new Int16Array(Math.floor(d.pcm.length/speed)+n);
  for(let i=0;i<pcm.length;i++)pcm[i]=Math.max(-32767,Math.min(32767,32767*gain*(d.pcm[Math.floor((i-n)*speed)]||0)));
  const head=Buffer.alloc(44);head.write('RIFF');head.writeUInt32LE(36+pcm.byteLength,4);head.write('WAVEfmt ',8);head.writeUInt32LE(16,16);
  head.writeUInt16LE(1,20);head.writeUInt16LE(1,22);head.writeUInt32LE(d.sr,24);head.writeUInt32LE(d.sr*2,28);head.writeUInt16LE(2,32);head.writeUInt16LE(16,34);
  head.write('data',36);head.writeUInt32LE(pcm.byteLength,40);
  const out=path.join(TMP,name);fs.writeFileSync(out,Buffer.concat([head,Buffer.from(pcm.buffer)]));return out;
}
export async function launch({gpu=true,flags=[]}={}){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rhythm-cdp-'));
  const proc=spawn(CHROME,['--headless=new','--remote-debugging-port=0','--user-data-dir='+dir,'--mute-audio','--no-first-run',
    '--no-default-browser-check','--disable-extensions','--disable-renderer-backgrounding','--disable-background-timer-throttling','--disable-backgrounding-occluded-windows','--autoplay-policy=no-user-gesture-required',...(gpu?[]:['--disable-gpu']),...flags,'about:blank'],{stdio:['ignore','ignore','pipe']});
  const ws=await new Promise((ok,no)=>{
    let s='';const t=setTimeout(()=>no(Error('Chrome 未启动 '+s)),20000);
    proc.stderr.on('data',d=>{s+=d;const m=s.match(/listening on (ws:\S+)/);if(m){clearTimeout(t);ok(m[1]);}});
  });
  const sock=new WebSocket(ws);await new Promise((a,b)=>{sock.onopen=a;sock.onerror=b;});
  let id=0;const wait=new Map(),pages=new Map();
  sock.onmessage=m=>{
    const d=JSON.parse(m.data);
    if(d.id){const w=wait.get(d.id);wait.delete(d.id);d.error?w.no(Error(w.method+' '+d.error.message)):w.ok(d.result);return;}
    const p=pages.get(d.sessionId);if(!p)return;
    if(d.method==='Runtime.exceptionThrown')p.errors.push(d.params.exceptionDetails.exception?.description||d.params.exceptionDetails.text);
    for(const f of p.on.get(d.method)||[])f(d.params);
  };
  const send=(method,params={},sessionId)=>new Promise((ok,no)=>{wait.set(++id,{ok,no,method});sock.send(JSON.stringify({id,method,params,sessionId}));});
  async function page({w=1280,h=800,dpr=1,mobile=false,cpu=1}={}){
    const {targetId}=await send('Target.createTarget',{url:'about:blank',newWindow:true});
    const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
    const p={errors:[],on:new Map(),cmd:(m,a)=>send(m,a,sessionId)};pages.set(sessionId,p);
    await p.cmd('Page.enable');await p.cmd('Runtime.enable');await p.cmd('Emulation.setFocusEmulationEnabled',{enabled:true});
    p.size=async o=>{await p.cmd('Emulation.setDeviceMetricsOverride',{width:o.w,height:o.h,deviceScaleFactor:o.dpr||1,mobile:!!o.mobile});
      await p.cmd('Emulation.setTouchEmulationEnabled',{enabled:!!o.mobile,maxTouchPoints:5});};
    p.cpu=rate=>p.cmd('Emulation.setCPUThrottlingRate',{rate});
    await p.size({w,h,dpr,mobile});await p.cpu(cpu);
    p.run=async(fn,...args)=>{
      const r=await p.cmd('Runtime.evaluate',{expression:'('+fn+')(...'+JSON.stringify(args)+')',awaitPromise:true,returnByValue:true,userGesture:true});
      if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);
      return r.result.value;
    };
    p.goto=async url=>{
      const done=new Promise(ok=>p.on.set('Page.loadEventFired',[ok]));
      await p.cmd('Page.navigate',{url});await done;
    };
    p.ready=()=>p.run(async()=>{const t=performance.now();while(!window.__t||__t.busy){if(performance.now()-t>45000)throw Error('载入超时');await new Promise(r=>setTimeout(r,20));}return performance.now()-t;});
    p.pick=async(files)=>{const {root}=await p.cmd('DOM.getDocument');const {nodeId}=await p.cmd('DOM.querySelector',{nodeId:root.nodeId,selector:'#song'});
      await p.cmd('DOM.setFileInputFiles',{nodeId,files});await p.run(async()=>{await new Promise(r=>setTimeout(r,120));while(__t.busy)await new Promise(r=>setTimeout(r,20));});};
    p.shot=async file=>fs.writeFileSync(file,Buffer.from((await p.cmd('Page.captureScreenshot',{format:'png'})).data,'base64'));
    p.close=()=>send('Target.closeTarget',{targetId});
    return p;
  }
  async function close(){
    try{await send('Browser.close');}catch{}
    await new Promise(r=>{if(proc.exitCode!==null)r();else{proc.on('exit',r);setTimeout(r,4000);}});
    try{fs.rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:200});}catch{}
  }
  return {page,close};
}
