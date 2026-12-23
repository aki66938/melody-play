// 两个版本都能打包，页面用到的元素都存在，工作线程里的分析和直接运行结果一致。
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {readSongs} from '../tools/songs.mjs';
import {buildEdition} from '../tools/build.mjs';
import {zip} from '../tools/zip.mjs';
import {demo} from './fixtures/demo-synth.js';
import {fromWave} from '../src/analysis/index.js';
import {starChart} from '../src/chart/stars.js';
import {chartActions} from '../src/chart/patterns.js';
import {createJudge,keysFor} from '../src/play/input.js';
import {createScore} from '../src/play/score.js';

const page=name=>buildEdition(name,[]).html,script=html=>html.match(/<script>([\s\S]*?)<\/script>/)[1];
test('The editions differ only where they should',()=>{
  const toy=page('toy'),open=page('open'),web=page('web');
  assert(toy.includes('s1.hdslb.com')&&!open.includes('hdslb'));
  for(const html of [toy,open,web]){
    new vm.Script(script(html));
    assert(!/\bfetch\(|XMLHttpRequest|<a\s|window\.open/.test(html));
    const ids=new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]));
    for(const m of html.matchAll(/\$\('([^']+)'\)/g))assert(ids.has(m[1]),'Missing DOM id: '+m[1]);
  }
  const strip=html=>html.replace(/const EDITION=.*\n/,'').replace(/script-src[^;]*;/,'');
  assert.equal(strip(toy),strip(open));assert.equal(strip(web),strip(open));
});
test('The worker source gives the same notes as the modules',()=>{
  const code=script(page('open')),at=code.indexOf('function analysisKit()'),end=code.indexOf('\nconst _analysis_index={...analysisKit()');
  const kit=vm.runInNewContext('('+code.slice(at,end)+')()',{Float32Array});
  const d=demo(),full=new Float32Array(d.pcm.length*2);for(let i=0;i<full.length;i++)full[i]=d.pcm[i>>1];
  const plain=v=>JSON.parse(JSON.stringify(v));
  assert.deepEqual(plain(kit.fromWave(full)),plain(fromWave(full)));
});
test('A perfect run of the demo scores 1,000,000',()=>{
  const song=JSON.parse(fs.readFileSync(new URL('fixtures/turning-point.json',import.meta.url),'utf8'));
  const notes=starChart(song.charts.normal,'normal',song.bpm),book=createScore(notes,'normal');
  const g=createJudge(notes,e=>book.finish(g.at-1,e),e=>book.head(g.at,e),e=>book.creditCarry(e));
  for(const a of chartActions(notes,keysFor)){if(a.up)g.up(a.key,a.t);else g.down(a.key,a.t);}
  g.advance(song.duration+1);
  const s=book.summary();assert.deepEqual([notes.length,s.judged,s.score,s.rank],[51,54,1e6,'SSS']);
});
test('ZIP entries are listed with their real sizes',()=>{
  const z=zip([['一.txt',Buffer.from('a'.repeat(500))],['b/c.js',Buffer.from('x')]]);
  assert.equal(z.readUInt32LE(0),0x04034b50);assert.equal(z.readUInt16LE(z.length-12),2);
});
test('Only the author\'s own audio is tracked by git, and third-party songs stay out of the open edition',t=>{
  const root=path.resolve(import.meta.dirname,'..'),git=spawnSync('git',['ls-files','-z'],{cwd:root,encoding:'utf8'});
  if(git.status)return t.skip('不是 git 仓库');
  assert.deepEqual(git.stdout.split('\0').filter(f=>/\.(mp3|wav|ogg|m4a|flac|opus|aac|zip)$/i.test(f)&&!['songs/good-model/audio.mp3','songs/theme-song/audio.mp3'].includes(f)),[]);
  assert(readSongs(root,'open').every(s=>s.artist==='aki66938'));
  assert(readSongs(root,'web').every(s=>s.license.name==='作者本人作品'));
  assert.deepEqual(readSongs(root,'web').map(s=>s.id).sort(),['good-model','theme-song']);
});
