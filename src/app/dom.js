export const $=id=>document.getElementById(id);
export const timeText=t=>Math.floor(Math.max(0,t)/60)+':'+String(Math.max(0,Math.floor(t))%60).padStart(2,'0');
export const hint=(str,fail=false)=>{$('notice').textContent=str;$('notice').className=fail?'bad':'';};
// Private windows can refuse storage. The game then simply forgets.
export const setting=(key,value)=>{
  try{
    if(value===undefined)return localStorage.getItem('rhythm-play:'+key);
    localStorage.setItem('rhythm-play:'+key,String(value));
  }catch{}
  return null;
};
export const isChinese=text=>/[\u4e00-\u9fa5]/.test(text||'');
// The one on top. Later dialogs in the page open above earlier ones.
export const openDialog=()=>[...document.querySelectorAll('dialog[open]')].pop();
