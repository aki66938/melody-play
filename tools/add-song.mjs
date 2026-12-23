// 加一首内置曲：检查授权信息，生成固定谱和对齐数据。需要 ffmpeg。
// node tools/add-song.mjs 音频 --id outta-my-mind --title 歌名 --artist 作者 --license "CC BY 4.0" --source 网址
import fs from 'node:fs';
import path from 'node:path';
import {parseArgs} from 'node:util';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {quarterRate} from '../src/analysis/engine.js';
import {fromMono} from '../src/analysis/arrange.js';
import {finishCharts} from '../src/chart/patterns.js';
import {createPrint} from '../src/songs/align.js';
import {packChart,readChart,shiftChart} from '../src/songs/chart-file.js';

const CC={'CC0 1.0':'https://creativecommons.org/publicdomain/zero/1.0/','CC BY 4.0':'https://creativecommons.org/licenses/by/4.0/',
  'CC BY 3.0':'https://creativecommons.org/licenses/by/3.0/','CC BY-NC 4.0':'https://creativecommons.org/licenses/by-nc/4.0/',
  'CC BY-SA 4.0':'https://creativecommons.org/licenses/by-sa/4.0/','CC BY-NC-SA 4.0':'https://creativecommons.org/licenses/by-nc-sa/4.0/'};
const {values:v,positionals:[input]}=parseArgs({allowPositionals:true,options:Object.fromEntries(
  ['id','title','artist','license','license-url','permission','source','origin','changes','editions','order','from','to','bitrate','tag','shift'].map(k=>[k,{type:'string'}]).concat([['share-alike-ok',{type:'boolean'}]]))});
const stop=text=>{console.error(text);process.exit(1);};
if(!input||!fs.existsSync(input))stop('找不到音频文件。');
for(const k of ['id','title','artist','license','source'])if(!v[k])stop('缺少 --'+k+'。署名和来源必须填。');
if(!/^[a-z0-9-]+$/.test(v.id))stop('--id 只能用小写字母、数字和短横线。');
if(!v.origin)stop('缺少 --origin。写明这首歌最早在哪里发表。为商业音游写的独占供曲不能收录，查不清首发出处的也不要加。');
if(/ND/.test(v.license))stop('带 ND（禁止演绎）的许可不适合配谱，请先取得作者书面同意，再用 --license "作者授权"。');
if(/SA/.test(v.license)&&!v['share-alike-ok'])stop('带 SA 的歌曲要求演绎作品用同样的许可。先和作者确认，再加 --share-alike-ok。');
if(!CC[v.license]&&!v.permission)stop('不认识的许可。如果是作者单独同意的，用 --permission 写明在哪里、什么时候、同意了什么。');
const editions=(v.editions||'toy,open').split(',');
if(!editions.every(e=>['toy','open'].includes(e)))stop('--editions 只能是 toy、open 或 toy,open。');

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),dir=path.join(root,'songs',v.id);
if(fs.existsSync(dir))stop('songs/'+v.id+' 已经存在。要重做，请先移走它。');
fs.mkdirSync(dir,{recursive:true});
try{
  const cut=v.from||v.to,copy=!cut&&!v.bitrate&&/\.mp3$/i.test(input)&&fs.statSync(input).size<9e6,target=path.join(dir,'audio.mp3');
  if(copy)fs.copyFileSync(input,target);
  else execFileSync('ffmpeg',['-nostdin','-v','error','-i',input,...(v.from?['-ss',v.from]:[]),...(v.to?['-to',v.to]:[]),
    '-map','0:a:0','-map_metadata','-1','-ar','44100','-c:a','libmp3lame','-b:a',v.bitrate||'160k',target],{windowsHide:true});
  const raw=execFileSync('ffmpeg',['-nostdin','-v','error','-i',target,'-ar','44100','-ac','2','-f','f32le','pipe:1'],{windowsHide:true,maxBuffer:1<<30});
  const wave=new Float32Array(raw.buffer,raw.byteOffset,raw.length>>2),mono=new Float32Array(wave.length>>1);
  for(let i=0;i<mono.length;i++)mono[i]=(wave[i*2]+wave[i*2+1])*.5;
  const meter=createPrint(44100);meter.add(mono,0,mono.length);
  const duration=+(mono.length/44100).toFixed(3),analysis=shiftChart(finishCharts(fromMono(quarterRate(mono),11025)),(Number(v.shift)||0)/1000);
  const chart=JSON.parse(JSON.stringify(packChart({title:v.title,duration,analysis,print:meter.finish()})));readChart(chart);
  const changes=[cut&&'剪辑'+(v.from?'，从 '+v.from+' 开始':'')+(v.to?'，到 '+v.to+' 结束':''),!copy&&'转为 MP3',v.changes].filter(Boolean).join('；');
  const info={title:v.title,artist:v.artist,...(v.tag?{tag:v.tag}:{}),duration,license:{name:v.license,url:v['license-url']||CC[v.license]||''},source:v.source,origin:v.origin,
    ...(changes?{changes}:{}),...(v.permission?{note:v.permission}:{}),editions,order:Number(v.order)||99,boards:{}};
  fs.writeFileSync(path.join(dir,'chart.json'),JSON.stringify(chart)+'\n');
  fs.writeFileSync(path.join(dir,'song.json'),JSON.stringify(info,null,2)+'\n');
  console.log('已加入 songs/'+v.id+'：'+duration+' 秒，音频 '+(fs.statSync(target).size/1e6).toFixed(1)+' MB，音符 '+
    Object.values(analysis.charts).map(c=>c.length).join(' / ')+'\n接着运行 npm run build，然后亲自打一遍。要上排行榜，在 song.json 的 boards 里填榜位（全部歌曲共用 1 到 5）。');
}catch(e){fs.rmSync(dir,{recursive:true,force:true});stop('没有加入：'+e.message);}
