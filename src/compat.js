// Small stand-ins for Android WebViews and iOS versions that predate these calls.
// Also copied into the analysis worker, so it must stay self-contained.
export function patchOldEngine(g){
  const add=(proto,name,fn)=>{if(proto&&!proto[name])Object.defineProperty(proto,name,{value:fn,writable:true,configurable:true});};
  const at=function(i){i=Math.trunc(i)||0;return this[i<0?this.length+i:i];};
  add(g.Array.prototype,'at',at);add(g.Float32Array.prototype,'at',at);
  add(g.Array.prototype,'findLast',function(fn){for(let i=this.length-1;i>=0;i--)if(fn(this[i],i,this))return this[i];});
  if(!g.document)return;
  add(g.CanvasRenderingContext2D?.prototype,'roundRect',function(x,y,w,h,r=0){
    r=Math.min(r,w/2,h/2);
    this.moveTo(x+r,y);this.arcTo(x+w,y,x+w,y+h,r);this.arcTo(x+w,y+h,x,y+h,r);
    this.arcTo(x,y+h,x,y,r);this.arcTo(x,y,x+w,y,r);this.closePath();
  });
  if(!g.ResizeObserver)g.ResizeObserver=class{
    constructor(fn){this.fn=fn;}
    observe(){g.addEventListener('resize',()=>this.fn());}
  };
  for(const box of g.document.querySelectorAll('dialog'))if(!box.showModal){
    const open=on=>{box.toggleAttribute('open',on);box.open=on;};
    open(false);box.classList.add('plainDialog');
    box.showModal=()=>open(true);
    box.close=()=>{open(false);box.dispatchEvent(new Event('close'));};
    box.querySelector('form').addEventListener('submit',e=>{e.preventDefault();box.close();});
  }
}
if(typeof window!=='undefined')patchOldEngine(window);
