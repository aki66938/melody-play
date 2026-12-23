// 依次运行全部浏览器测试。需要本机的 Chrome，可用环境变量 CHROME 指定位置。
import {spawnSync} from 'node:child_process';
import path from 'node:path';
let bad=0;
for(const [name,...args] of [['library'],['hell'],['rank'],['layout'],['compat','--strict'],['lifecycle'],['sound']]){
  console.log('\n== '+name);
  if(spawnSync(process.execPath,[path.join(import.meta.dirname,name+'.mjs'),...args],{stdio:'inherit'}).status)bad++;
}
process.exitCode=bad?1:0;
