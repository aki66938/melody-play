// A bundler small enough to read. Each module becomes a function scope, in
// dependency order. Supported syntax: single-line `import {a,b} from './x.js'`,
// `import './x.js'`, `export function`, `export async function`,
// `export const name=` (first name on the line) and `export {a,b};`.
import fs from 'node:fs';
import path from 'node:path';

const IMPORT=/^import (?:\{([^}]*)\} from )?'(\.[^']+)';$/gm;
export function bundle(src,entry,edits={}){
  const order=[],state=new Map();
  const slug=file=>'_'+file.replace(/\.js$/,'').replace(/\W/g,'_');
  function visit(file,from){
    if(state.get(file)==='done')return;
    if(state.get(file)==='open')throw Error('Circular import: '+from+' -> '+file);
    state.set(file,'open');
    let code=fs.readFileSync(path.join(src,file),'utf8').replace(/\r/g,'');
    for(const [a,b] of edits[file]||[]){
      if(code.split(a).length!==2)throw Error('Cannot find build slot in '+file+': '+a);
      code=code.replace(a,()=>b);
    }
    const names=[];
    code=code.replace(IMPORT,(_,list,to)=>{
      const target=path.posix.join(path.posix.dirname(file),to);visit(target,file);
      return list?'const {'+list+'}='+slug(target)+';':'';
    });
    code=code.replace(/^export (?=(?:async )?function ([\w$]+)|const ([\w$]+)=)/gm,(_,a,b)=>{names.push(a||b);return '';});
    code=code.replace(/^export \{([^}]*)\};$/gm,(_,list)=>{names.push(...list.split(',').map(s=>s.trim()));return '';});
    if(/^\s*(import|export)\b/m.test(code))throw Error('Unsupported module syntax in '+file);
    order.push({file,text:'const '+slug(file)+'=(()=>{\n'+code.trim()+'\nreturn {'+names.join(',')+'};\n})();'});
    state.set(file,'done');
  }
  visit(entry,'');
  // The analysis folder stays together in one function, so its source can also start a worker.
  const inside=order.filter(m=>m.file.startsWith('analysis/')),rest=order.filter(m=>!m.file.startsWith('analysis/'));
  const kit='function analysisKit(){\n'+inside.map(m=>m.text).join('\n')+'\nreturn _analysis_index;\n}\nconst _analysis_index={...analysisKit(),analysisSource:()=>analysisKit.toString()};';
  return [...(inside.length?[kit]:[]),...rest.map(m=>m.text)].join('\n');
}
