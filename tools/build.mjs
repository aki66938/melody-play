// node tools/build.mjs            builds both editions into dist/
// node tools/build.mjs web        the page for GitHub Pages, into dist/web/
// node tools/build.mjs local      a private play-test copy with every song; do not publish it
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {bundle} from './bundle.mjs';
import {readSongs,songScript,creditText} from './songs.mjs';
import {zip} from './zip.mjs';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),SRC=path.join(ROOT,'src');
const read=(...p)=>fs.readFileSync(path.join(ROOT,...p),'utf8').replace(/\r/g,'');
const safe=value=>JSON.stringify(value).replace(/</g,'\\u003c');

export function buildEdition(name,songs=readSongs(ROOT,name)){
  const config=JSON.parse(read('editions.json'))[name==='local'?'open':name];if(!config)throw Error('Unknown edition '+name);
  const {title,...rest}=config;
  const code=bundle(SRC,'main.js',{
    'edition.js':[["{id:'open',sdk:'',imports:true}",safe({id:name==='local'?'open':name,...rest})]],
    'songs/catalog.js':[['SONGS=[]','SONGS='+safe(songs.map(({audio,chart,editions,order,note,origin,...s})=>s))]]
  });
  if(code.includes('</script'))throw Error('Script would close early');
  const host=rest.sdk?' '+new URL(rest.sdk).origin:'';
  let html=read('src/page.html');
  for(const [slot,text] of [['<!-- TITLE -->',title],['<!-- SDK_HOST -->',host],['/* STYLE */',read('src/game.css')+read('src/layout.css')+read('src/themes.css')],['/* POSTER */',read('src/poster.css')],['/* GAME */','\n'+code+'\n']]){
    if(html.split(slot).length!==2)throw Error('Missing slot '+slot);
    html=html.replace(slot,()=>text);
  }
  if(!rest.sdk&&/hdslb|bilibili\.com\/bfs/.test(html))throw Error('This edition must not name the platform SDK');
  if(name==='toy'&&Buffer.byteLength(html)>1e6)throw Error('Toy 的 index.html 不能超过 1 MB');
  return {html,songs};
}
function write(name){
  const {html,songs}=buildEdition(name),out=path.join(ROOT,'dist',name);
  fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(out,{recursive:true});
  const page=name==='toy'||name==='web'?'index.html':'万曲召来.html';
  const files=[[page,Buffer.from(html)],...songs.map(s=>['songs/'+s.id+'.js',Buffer.from(songScript(s))])];
  if(name==='web')files.push(['LICENSE.md',Buffer.from(read('LICENSE.md'))],['credits.txt',Buffer.from('\ufeff'+creditText(songs))]);
  else if(name!=='toy')files.push(['使用说明.txt',Buffer.from('\ufeff'+read('docs/使用说明.txt').replace(/\n/g,'\r\n'))],
    ['歌曲署名.txt',Buffer.from('\ufeff'+creditText(songs).replace(/\n/g,'\r\n'))],
    ['LICENSE.md',Buffer.from(read('LICENSE.md'))]);
  for(const [file,data] of files){fs.mkdirSync(path.dirname(path.join(out,file)),{recursive:true});fs.writeFileSync(path.join(out,file),data);}
  if(name==='local'){console.log('local',songs.length,'首，只供自己试玩');return;}
  if(name==='web'){console.log('web  ',page,Buffer.byteLength(html),'字节，歌曲',songs.length,'首');return;}
  const pack=zip(files),target=path.join(ROOT,'dist',name==='toy'?'万曲召来-Toy.zip':'万曲召来-本地版.zip');
  fs.writeFileSync(target,pack);
  if(name==='toy'&&pack.length>50e6)throw Error('Toy 包超过 50 MB');
  console.log(name.padEnd(5),page,Buffer.byteLength(html),'字节，歌曲',songs.length,'首，压缩包',pack.length,'字节');
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))for(const name of ['local','web'].includes(process.argv[2])?[process.argv[2]]:['toy','open'])write(name);
