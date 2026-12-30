import {useEffect,useRef,useState,type ReactNode} from 'react';

// Rotate overflow automatically on unattended screens. Measure actual rendered
// rows so a long name can wrap without pushing the last court off screen.
export function Pages({children,reset,minimum=0}:{children:ReactNode[];reset:string;minimum?:number}){
 const ref=useRef<HTMLDivElement>(null);
 const [starts,setStarts]=useState([0]),[page,setPage]=useState(0);
 useEffect(()=>{
  const box=ref.current!;
  const observer=new ResizeObserver(()=>{
   const rows=Array.from(box.children) as HTMLElement[];
   const next=[0];
   // Try tighter spacing before rotating away a court or a top-ten player.
   // Measure wrapped names, the actual header and the space left after rests.
   if(minimum&&box.clientHeight&&getComputedStyle(box).overflowY==='hidden'){
    const fits=(count:number)=>{
     const last=rows[Math.min(count,rows.length)-1];
     return !last||last.offsetTop+last.offsetHeight<=box.clientHeight+1;
    };
    box.dataset.fit='normal';
    if(!fits(rows.length)){
     const enough=fits(minimum);
     box.dataset.fit='snug';
     if(enough&&!fits(rows.length))box.dataset.fit='normal';
     else if(!fits(minimum))box.dataset.fit='compact';
    }
   }else delete box.dataset.fit;
   if(box.clientHeight){
    let first=0;
    for(let i=1;i<rows.length;i++){
     if(rows[i].offsetTop+rows[i].offsetHeight-rows[first].offsetTop>box.clientHeight+1){first=i;next.push(i);}
    }
   }
   setStarts(prev=>prev.join()===next.join()?prev:next);
  });
  observer.observe(box);
  for(const row of box.children)observer.observe(row);
  return()=>observer.disconnect();
 },[children.length,minimum]);
 useEffect(()=>{
  setPage(0);
  if(starts.length<2)return;
  const interval=setInterval(()=>setPage(p=>(p+1)%starts.length),10000);
  return()=>clearInterval(interval);
 },[starts,reset]);
 const shown=page%starts.length;
 const offset=ref.current?.children[starts[shown]] as HTMLElement|undefined;
 return <div className="display-pages">
  <div className="display-window" ref={ref}>{children.map((child,i)=>{
   const visible=i>=starts[shown]&&i<(starts[shown+1]??children.length);
   return <div key={i} aria-hidden={!visible} style={{visibility:visible?'visible':'hidden',transform:'translateY(-'+(offset?.offsetTop??0)+'px)'}}>{child}</div>;
  })}</div>
  {starts.length>1&&<div className="display-page">Page {shown+1} of {starts.length} · Changes every 10 seconds</div>}
 </div>;
}

