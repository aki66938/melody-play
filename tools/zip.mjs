// Minimal ZIP writer. Fixed dates keep repeated builds identical.
import {crc32,deflateRawSync} from 'node:zlib';
export function zip(files){
  const parts=[],index=[];let at=0;
  for(const [name,data] of files){
    const id=Buffer.from(name),small=deflateRawSync(data,{level:9}),packed=small.length<data.length,body=packed?small:data;
    const head=Buffer.alloc(26);
    head.writeUInt16LE(20,0);head.writeUInt16LE(0x800,2);head.writeUInt16LE(packed?8:0,4);
    head.writeUInt16LE(0,6);head.writeUInt16LE(0x5c21,8);
    head.writeUInt32LE(crc32(data),10);head.writeUInt32LE(body.length,14);head.writeUInt32LE(data.length,18);head.writeUInt16LE(id.length,22);
    const local=Buffer.concat([Buffer.from('PK\x03\x04'),head,id,body]);
    const tail=Buffer.alloc(14);tail.writeUInt32LE(at,10);
    index.push(Buffer.concat([Buffer.from('PK\x01\x02\x14\x00'),head,tail,id]));
    parts.push(local);at+=local.length;
  }
  const list=Buffer.concat(index),end=Buffer.alloc(18);
  end.writeUInt16LE(files.length,4);end.writeUInt16LE(files.length,6);end.writeUInt32LE(list.length,8);end.writeUInt32LE(at,12);
  return Buffer.concat([...parts,list,Buffer.from('PK\x05\x06'),end]);
}
