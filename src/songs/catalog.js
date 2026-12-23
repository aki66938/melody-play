// Songs that ship with the game. The build fills SONGS from songs/*/song.json.
import {decodeSong,mixDown} from './decode.js';
import {matchPrint} from './align.js';
import {readChart,shiftChart} from './chart-file.js';

export const SONGS=[];
// Song files are small scripts, because a page opened by double-click may load
// a script beside it but may not read any other file.
function songFile(id){
  return new Promise((resolve,reject)=>{
    const s=document.createElement('script');
    window.songFile=(name,type,chart,text)=>{if(name===id)resolve({chart,blob:new Blob([Uint8Array.from(atob(text),c=>c.charCodeAt(0))],{type})});};
    s.onload=()=>{s.remove();reject(Error('这首歌的文件不完整，请重新下载。'));};
    s.onerror=()=>{s.remove();reject(Error('找不到这首歌的文件。请保持 songs 文件夹和游戏页面在一起。'));};
    s.src='songs/'+id+'.js';document.head.append(s);
  });
}
export async function openBuiltin(id){
  const song=SONGS.find(s=>s.id===id);
  const file=await songFile(id),clip=await decodeSong(file.blob),chart=readChart(file.chart);
  // Browsers may trim an MP3 differently. The stored print puts the chart back in place.
  const by=matchPrint(chart.print,(await mixDown(clip)).print);
  return {song,clip,analysis:shiftChart(chart.analysis,by||0)};
}
