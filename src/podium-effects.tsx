import {useEffect,useRef,useState} from 'react';
import {Sparkles,Volume2,VolumeX} from 'lucide-react';

const preference='open-court-podium-motion';
function savedMotion(){
 try{
  const stored=localStorage.getItem(preference);
  if(stored!==null)return stored==='on';
 }catch{}
 return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// Audio must be unlocked by a gesture on the actual display, before the host
// advances remotely. Keep one context through every award and replay in this tab.
export function usePodiumEffects(){
 const [motion,setMotion]=useState(savedMotion);
 const [sound,setSound]=useState<AudioContext|null>(null);
 const [failed,setFailed]=useState(false);
 const audio=useRef<AudioContext|null>(null);
 useEffect(()=>()=>{
  if(audio.current)void audio.current.close();
 },[]);
 function toggleMotion(){
  try{localStorage.setItem(preference,motion?'off':'on');}catch{}
  setMotion(!motion);
 }
 async function toggleSound(){
  if(sound){
   setSound(null);
   return;
  }
  setFailed(false);
  try{
   const ctx=audio.current??=new AudioContext();
   ctx.onstatechange=()=>{if(ctx.state!=='running')setSound(null);};
   await ctx.resume();
   if(ctx.state==='running')setSound(ctx);
   else setFailed(true);
  }catch{setFailed(true);}
 }
 const controls=<div className="award-effects" role="group" aria-label="Podium effects">
  <button aria-label="Motion effects" aria-pressed={motion} title={'Podium motion '+(motion?'on':'off')} onClick={toggleMotion}>
   <Sparkles size={19}/><span>Motion {motion?'on':'off'}</span>
  </button>
  <button aria-label="Sound effects" aria-pressed={!!sound} title={'Podium sound '+(sound?'on':'off')} onClick={toggleSound}>
   {sound?<Volume2 size={19}/>:<VolumeX size={19}/>}<span>Sound {sound?'on':'off'}</span>
  </button>
  {failed&&<small role="status">Sound unavailable. Tap to retry.</small>}
 </div>;
 return {motion,sound,controls};
}

const palette=[[],['#ffd44b','#fff3a6','#eaff80','#fff','#ffc47f'],['#e4f9ff','#88d6fc','#fff','#96c9bb'],['#ffb271','#fa9358','#ffe7c3']];
export function Confetti({rank,center}:{rank:number;center:number}){
 const ref=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  const canvas=ref.current!,ctx=canvas.getContext('2d');
  if(!ctx)return;
  const gold=rank===1,colors=palette[rank];
  const pieces=Array.from({length:[0,200,88,54][rank]},(_,i)=>{
   const dir=i%2?1:-1;
   return {x:gold?(dir>0 ? .01 : .99):center,y:gold ? .95 : .74,
    vx:gold?dir*(.13+Math.random()*.45):dir*Math.random()*.29,
    vy:(gold?1.29:rank===2?1.04:.94)*(.76+.42*Math.random()),
    delay:Math.random()*(gold ? .63 : .2),color:colors[i%colors.length],
    phase:Math.random()*Math.PI*2,size:.006+Math.random()*.008};
  });
  let frame=0;
  const start=performance.now()+1030;
  function render(now:number){
   if(!ctx)return;
   const age=(now-start)/1000;
   const w=canvas.width,h=canvas.height;
   ctx.clearRect(0,0,w,h);
   if(age>=4||document.hidden)return;
   for(const p of pieces){
    const t=age-p.delay;
    if(t<0)continue;
    const y=p.y-p.vy*t+.54*t*t;
    if(y>1.06)continue;
    const size=Math.min(w,h)*p.size;
    ctx.save();
    ctx.translate(w*(p.x+p.vx*(1-Math.exp(-t))+.016*Math.sin(t*6+p.phase)),h*y);
    ctx.rotate(t*5+p.phase);
    ctx.scale(Math.cos(t*9+p.phase),1);
    ctx.fillStyle=p.color;
    ctx.fillRect(-size/2,-size,size,size*2);
    ctx.restore();
   }
   frame=requestAnimationFrame(render);
  }
  const timer=setTimeout(()=>{
   canvas.width=canvas.clientWidth;
   canvas.height=canvas.clientHeight;
   frame=requestAnimationFrame(render);
  },1030);
  return()=>{clearTimeout(timer);cancelAnimationFrame(frame);};
 },[rank,center]);
 return <canvas ref={ref} className="podium-confetti" aria-hidden="true"/>;
}
