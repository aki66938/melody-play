import fs from 'node:fs';
import path from 'node:path';
export const TYPES={'.mp3':'audio/mpeg','.m4a':'audio/mp4','.ogg':'audio/ogg','.wav':'audio/wav'};
// Read songs/<id>/ and check that each one says who made it and why it may be used.
export function readSongs(root,edition){
  const dir=path.join(root,'songs'),all=[];
  for(const id of fs.existsSync(dir)?fs.readdirSync(dir):[]){
    const file=path.join(dir,id,'song.json');if(!fs.existsSync(file))continue;
    const info=JSON.parse(fs.readFileSync(file,'utf8')),fail=text=>{throw Error('songs/'+id+': '+text);};
    if(!/^[a-z0-9-]+$/.test(id))fail('文件夹名只能用小写字母、数字和短横线');
    if(!info.title||!info.artist)fail('缺少歌名或作者');
    if(!info.license?.name||!info.source)fail('缺少许可或来源');
    if(!info.origin)fail('缺少 origin（首发出处）。为商业音游写的独占供曲不能收录');
    if(!info.editions?.every(e=>['toy','open','web'].includes(e)))fail('editions 只能是 toy、open 或 web');
    // The web page is public and serves its files to anyone, so third-party audio stays out.
    if(info.editions.includes('web')&&info.license.name!=='作者本人作品')fail('在线版只能放作者本人的歌');
    // A song on hold stays here with its reason and goes into no edition.
    if(info.held)continue;
    if(edition!=='local'&&!info.editions.includes(edition))continue;
    const audio=fs.readdirSync(path.join(dir,id)).find(f=>f.startsWith('audio.')&&TYPES[path.extname(f)]);
    // Songs whose audio may not be passed on are left out of the repository.
    if(!audio){console.warn('跳过《'+info.title+'》：没有音频。请从 '+info.source+' 下载，存为 songs/'+id+'/audio.mp3');continue;}
    all.push({id,...info,chart:JSON.parse(fs.readFileSync(path.join(dir,id,'chart.json'),'utf8')),audio:path.join(dir,id,audio)});
  }
  const used=new Map();
  for(const s of all)for(const b of Object.values(s.boards||{})){
    if(!Number.isInteger(b)||b<1||b>5||used.has(b))throw Error('songs/'+s.id+': 榜位 '+b+' 无效或已被'+(used.get(b)||'')+'占用，平台一共 5 个');
    used.set(b,s.title);
  }
  return all.sort((a,b)=>(a.order??99)-(b.order??99)||a.id.localeCompare(b.id));
}
export const songScript=s=>'songFile('+JSON.stringify(s.id)+','+JSON.stringify(TYPES[path.extname(s.audio)])+',\n'+JSON.stringify(s.chart)+',\n"'+fs.readFileSync(s.audio).toString('base64')+'");\n';
export function creditText(songs){
  return ['歌曲署名与许可','每首歌各按自己的许可使用，不适用本项目代码的许可。','',
    ...songs.flatMap(s=>['《'+s.title+'》 '+s.artist,'许可：'+s.license.name+(s.license.url?'  '+s.license.url:''),'来源：'+s.source,
      ...(s.changes?['改动：'+s.changes]:[]),...(s.note?['说明：'+s.note]:[]),'']),
    ''].join('\n');
}
