// Imported songs, kept in the browser's own database. When it is refused
// (private window, embedded page) songs last until the page is closed.
const NAME='rhythm-play',session={songs:new Map(),audio:new Map()};
let opening=null;
let lasting=true;
export const isLasting=()=>lasting;

function open(){
  return opening=opening||new Promise(resolve=>{
    const give=db=>{lasting=!!db;resolve(db);};
    try{
      const ask=indexedDB.open(NAME,1);
      ask.onupgradeneeded=()=>{ask.result.createObjectStore('songs',{keyPath:'id'});ask.result.createObjectStore('audio');};
      ask.onsuccess=()=>{ask.result.onversionchange=()=>ask.result.close();give(ask.result);};
      ask.onerror=ask.onblocked=()=>give(null);
    }catch{give(null);}
  });
}
async function run(mode,work){
  const db=await open();if(!db)throw Error('no database');
  return new Promise((resolve,reject)=>{
    const t=db.transaction(['songs','audio'],mode),ask=work(t.objectStore('songs'),t.objectStore('audio'));
    t.oncomplete=()=>resolve(ask?.result);t.onerror=t.onabort=()=>reject(t.error||Error('aborted'));
  });
}
export async function listSongs(){
  let saved=[];try{saved=await run('readonly',songs=>songs.getAll());}catch{}
  return [...saved,...session.songs.values()].sort((a,b)=>b.added-a.added);
}
// Returns false when the song could only be kept for this session.
export async function saveSong(record,blob){
  try{await run('readwrite',(songs,audio)=>{songs.put(record);if(blob)audio.put(blob,record.id);});session.songs.delete(record.id);return true;}
  catch{
    session.songs.set(record.id,record);if(blob)session.audio.set(record.id,blob);
    return false;
  }
}
export async function songAudio(id){
  if(session.audio.has(id))return session.audio.get(id);
  return run('readonly',(_,audio)=>audio.get(id));
}
export async function removeSong(id){
  session.songs.delete(id);session.audio.delete(id);
  try{await run('readwrite',(songs,audio)=>{songs.delete(id);audio.delete(id);});}catch{}
}
// Same bytes, same id. The file name does not matter.
export async function songId(blob){
  const bytes=new Uint8Array(await blob.arrayBuffer());
  let a=0xdeadbeef^bytes.length,b=0x41c6ce57^bytes.length;
  for(let i=0;i<bytes.length;i++){
    a=Math.imul(a^bytes[i],2654435761);b=Math.imul(b^bytes[i],1597334677);
    if(!(i&0x3fffff))await new Promise(r=>setTimeout(r));
  }
  a=Math.imul(a^(a>>>16),2246822507)^Math.imul(b^(b>>>13),3266489909);
  b=Math.imul(b^(b>>>16),2246822507)^Math.imul(a^(a>>>13),3266489909);
  return 'm'+(b>>>0).toString(36)+(a>>>0).toString(36)+bytes.length.toString(36);
}
