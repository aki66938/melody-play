import assert from 'node:assert/strict';
import {createJudge,LEFT,RIGHT} from '../src/play/input.js';
const mappings=[['W','↑'],['D','→'],['S','↓'],['A','←']];
let count=0;
function ok(t){assert.ok(t);count++;}
for(let k=0;k<4;k++){
  const [a,b]=mappings[k],bad=LEFT[(k+1)%4];
  const setup=type=>createJudge([{type,k,t:1,end:1.7}]);
  ok(LEFT[k]===a&&RIGHT[k]===b);
  for(const [u,v] of [[a,b],[b,a]]){
    let g=setup('tap');g.down(u,1);ok(g.hit===1);
    g=setup('pair');g.down(u,.969);g.down(v,1.025);ok(g.hit===1&&g.miss===0);
    g=setup('pair');g.down(u,.931);g.down(v,1.04);ok(g.miss===1&&!g.hit);
    g=setup('pair');g.down(u,1);g.up(u,1.01);g.down(v,1.02);ok(g.miss===1);
    g=setup('pair');g.down(u,1);g.down(bad,1.01);ok(g.miss===1);
    g=setup('hold');g.down(u,.995);ok(g.held&&!g.hit);g.up(v,1.3);g.up(u,1.7);ok(g.hit===1);
    g=setup('hold');g.down(u,1);g.up(u,1.2);ok(g.miss===1);
    g=setup('hold');g.down(u,1);g.advance(1.85);ok(g.miss===1);
    g=setup('hold');g.down(u,1);ok(g.rewindHeld()===1);g.down(v,1);g.up(v,1.705);ok(g.hit===1);
    g=setup('tap');g.down(bad,1);ok(g.miss===1);
    g=createJudge([1,1.15].map(t=>({k,t,type:'tap'})));g.down(u,1);g.down(u,1.15);ok(g.at===1);g.down(v,1.15);ok(g.combo===2);
    g=setup('pair');g.down(u,.6);g.down(v,1);g.advance(1.15);ok(g.miss===1);
  }
}
console.log(count+' input assertions passed');

