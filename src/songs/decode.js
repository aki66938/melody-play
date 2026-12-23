// Audio file in, playable buffer plus notes out. Nothing leaves the device.
import {fromMono,quarterRate,analysisSource} from '../analysis/index.js';
import {finishCharts} from '../chart/patterns.js';
import {patchOldEngine} from '../compat.js';
import {createPrint} from './align.js';

const RATE=44100,MAX_BYTES=100*1024*1024,MAX_SECONDS=600;
const rest=()=>new Promise(r=>setTimeout(r));

export async function decodeSong(blob){
  if(blob.size>MAX_BYTES)throw Error('请选小于 100 MB 的音频。');
  const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;
  let clip;
  try{clip=await new Offline(2,1,RATE).decodeAudioData(await blob.arrayBuffer());}
  catch{throw Error('浏览器无法读取这首歌，请用 MP3 或 WAV 重试。');}
  if(clip.duration>MAX_SECONDS)throw Error('请选 10 分钟以内的歌曲。');
  if(clip.duration<5)throw Error('这段音频太短，至少要 5 秒。');
  return clip;
}
// Mix in slices so a phone can keep drawing.
export async function mixDown(clip){
  const pcm=new Float32Array(clip.length),parts=clip.numberOfChannels,step=1<<20,meter=createPrint(clip.sampleRate);
  for(let from=0;from<pcm.length;from+=step){
    const to=Math.min(pcm.length,from+step);
    for(let c=0;c<parts;c++){
      const v=clip.getChannelData(c);
      for(let i=from;i<to;i++)pcm[i]+=v[i]/parts;
    }
    meter.add(pcm,from,to);
    await rest();
  }
  return {pcm,print:meter.finish()};
}
// The audio is handed over, not copied, once the worker has proved it can run.
function analyseWave(pcm){
  return new Promise((resolve,reject)=>{
    let w,url,sent=false;
    const clear=()=>{w?.terminate();if(url)URL.revokeObjectURL(url);};
    const fallback=()=>{clear();try{resolve(fromMono(quarterRate(pcm),11025));}catch(e){reject(e);}};
    try{
      const source=analysisSource();
      if(!source)throw 0;
      const js='('+patchOldEngine+')(globalThis);const kit=('+source+')();'+
        'onmessage=e=>postMessage(kit.fromMono(kit.quarterRate(e.data),11025));postMessage("ready");';
      url=URL.createObjectURL(new Blob([js],{type:'text/javascript'}));w=new Worker(url);
      w.onmessage=e=>{
        if(e.data!=='ready'){clear();resolve(e.data);return;}
        sent=true;w.postMessage(pcm,[pcm.buffer]);
      };
      w.onerror=()=>{if(sent){clear();reject(Error('这首歌分析失败，请换一首。'));}else fallback();};
    }catch{fallback();}
  });
}
export async function chartSong(clip){
  const {pcm,print}=await mixDown(clip);
  const analysis=finishCharts(await analyseWave(pcm));
  if(Object.values(analysis.charts).some(chart=>chart.length<3))throw Error('没有找到足够的音符，请换一首歌。');
  return {analysis,print};
}
