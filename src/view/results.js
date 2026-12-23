import {HIT_NAMES,HIT_WEIGHTS,HIT_COLORS,RANKS} from '../play/score.js';

export function resultPanel($,timeText){
  const bests=new Map();
  const format=value=>value.toLocaleString('zh-CN');
  const levelName={easy:'入门',normal:'标准',hard:'挑战',hell:'地狱'};
  const widths=['±36 ms','±78 ms','±100 ms','±116 ms','错键 / 漏按'];
  $('pointTable').innerHTML=HIT_NAMES.map((name,i)=>'<div><b style="color:'+HIT_COLORS[i]+'">'+
    name+'</b>'+Math.round(100*HIT_WEIGHTS[i])+'%<small>'+widths[i]+'</small></div>').join('');
  $('thresholds').innerHTML=RANKS.map(row=>'<div><b>'+row.name+'</b>'+row.score/10000+' 万</div>').join('');
  // Identify the chart without storing audio or the user's file name.
  function recordId(notes,level,seed){
    let id=2166136261;
    for(const n of notes){
      for(const value of [n.k,Math.round(n.t*1000),Math.round(n.end*1000),n.type==='pair'?1:0,n.other??-1,Math.round((n.carryUntil||0)*1000)])
        id=Math.imul(id^value,16777619);
      if(n.star)id=Math.imul(id^(({single:11,link:12,double:13})[n.star]+(n.chainPos||0)*16),16777619);
    }
    return 'rhythm-play:v4:'+level+':'+seed+':'+notes.length+':'+(id>>>0);
  }
  function record(s,mode,key){
    if(mode)return mode+' · 不计入纪录';
    let best=bests.get(key)??-1,stored=true;
    try{
      const value=localStorage.getItem(key);
      const persisted=value!==null&&Number.isSafeInteger(+value)?+value:-1;
      stored=persisted>=best;best=Math.max(best,persisted);
    }catch{stored=false;}
    if(s.failed)return best<0?'本轮未完奏':'个人最高  '+format(best)+(stored?'':' · 本次会话');
    const improved=best<s.score;
    if(improved){
      best=s.score;bests.set(key,best);
      try{localStorage.setItem(key,String(best));stored=true;}catch{stored=false;}
    }
    return (improved?'新纪录  ':'个人最高  ')+format(best)+(stored?'':' · 本次会话');
  }
  function rules(plan,notes,duration){
    const c=plan.chance;
    const stripe=$('chanceRange');
    stripe.hidden=!c;
    if(c){
      stripe.style.left=100*c.start/duration+'%';
      stripe.style.width=100*(Math.min(c.end,duration)-c.start)/duration+'%';
    }
    $('currentGoal').textContent=notes.length+' 个音符，共 '+plan.total+' 次判定。'+(plan.skills?'其中 '+plan.skills+' 处连星或留键计入技巧分。':'没有连星和留键，判定分为 90 万。');
    $('chanceHelp').textContent=c?timeText(c.start)+' – '+timeText(c.end)+'，共 '+c.count+
      ' 次判定。这一段每次判定的分数算两倍，能量不会下降。':
      '这张谱没有足够长的连续乐句，本轮不设高潮段。';
  }
  function show(s,notes,level,seed=0,local=false){
    const mode=$('auto').checked?'自动演示':$('practice').checked?'练习模式':'';
    const perfect=s.flawless;
    const award=s.full?'#ffda83':s.clear?'#73f4de':'#ff9da9';
    $('results').style.setProperty('--award',award);
    const stars=notes.filter(n=>n.star).length;
    const chains=notes.filter(n=>n.star==='link'&&n.chainPos===0).length;
    $('starSummary').hidden=!stars;
    $('starSummary').textContent=stars?'星键命中　'+s.starGood+'/'+stars+
      (chains?'　·　完整连星　'+s.links+'/'+chains:''):'';
    $('resultPattern').textContent=(seed?'随机谱 #'+String(seed).padStart(5,'0'):local||'固定谱')+(stars?' · ✦':'');
    $('another').hidden=!seed;
    $('retry').lastChild && ($('retry').lastChild.textContent=seed?'重打本谱':'再来一次');
    $('songTitle').textContent=$('title').textContent;
    $('resultMode').textContent=levelName[level]+' · '+(mode||'正式演奏');
    $('rating').textContent=s.rank;
    $('stamp').textContent=perfect?'全 PERFECT':s.full?'全连达成':s.clear?'演奏成功':s.failed?'能量耗尽':'完奏 · 未达通关线';
    $('totalScore').textContent=format(s.score);
    $('record').textContent=record(s,mode,recordId(notes,level,seed));
    $('record').classList.toggle('new',$('record').textContent.startsWith('新纪录'));
    $('rate').textContent=s.rate.toFixed(2)+'%';
    $('goodCount').textContent='准确率';
    $('goodBar').style.width=s.score/10000+'%';
    $('nextRank').textContent=s.failed?'已判定 '+s.judged+' 次，可用练习模式打到曲终':
      s.next?'再得 '+format(s.next.score-s.score)+' 分可达 '+s.next.name:
      s.score===1e6?'满分 1,000,000':'距离满分还差 '+format(1e6-s.score)+' 分';
    $('resultLength').textContent=notes.length+' 个音符 · '+(s.failed?'已判 '+s.judged+' / ':'')+s.total+' 次判定';
    $('counts').innerHTML=HIT_NAMES.map((name,i)=>'<div class="countItem" style="--tone:'+HIT_COLORS[i]+
      '"><strong>'+name+'</strong><div><i style="width:'+100*s.counts[i]/s.total+'%"></i></div><b>'+s.counts[i]+'</b></div>').join('');
    $('highCombo').textContent=s.best;
    $('early').textContent=s.early;
    $('late').textContent=s.late;
    const lines=[['判定分',s.hitScore],['连击分',s.comboScore],['技巧分',s.skillScore]];
    $('scoreDetails').innerHTML=lines.map(([name,value])=>'<span>'+name+'<b>'+format(value)+'</b></span>').join('');
    $('tryManual').hidden=!mode&&!s.failed;
    $('tryManual').textContent=mode?'手动试打':'切到练习';
    $('live').hidden=true;
    $('results').hidden=false;
    $('rating').focus({preventScroll:true});
  }
  return {rules,show};
}
