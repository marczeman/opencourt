import {useEffect,useState,type CSSProperties} from 'react';
import {Trophy,LockKeyhole,EyeOff} from 'lucide-react';
import {Pages} from './display-pages';
import {podiumGroups,revealTime,type Podium} from './engine/display';
import './podium.css';

type Group=ReturnType<typeof podiumGroups>[number];
const labels=['','First place','Second place','Third place'];

// Use server elapsed time so screens can join late without depending on clock settings.
function useReveal(podium:Podium,count:number){
 const [origin]=useState(()=>Date.now()-podium.elapsed);
 const [elapsed,setElapsed]=useState(podium.elapsed);
 const revealed=podium.step??Array.from({length:count},(_,i)=>revealTime(i)).filter(time=>elapsed>=time).length;
 useEffect(()=>{
  if(podium.step!==undefined||revealed===count)return;
  const tick=()=>setElapsed(Date.now()-origin);
  const timer=setTimeout(tick,Math.max(0,origin+revealTime(revealed)-Date.now()));
  document.addEventListener('visibilitychange',tick);
  return()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',tick);};
 },[count,origin,revealed,elapsed,podium.step]);
 return {revealed,celebrate:revealed===count&&(podium.step!==undefined?podium.elapsed<5000:elapsed<revealTime(count-1)+1200)};
}

function Laurel({rank}:{rank:number}){
 return <svg className="podium-laurel" viewBox="0 0 132 88" aria-hidden="true">
  {[1,-1].map(d=><g key={d} transform={d===1?'':'translate(132) scale(-1 1)'}>
   <path d="M55 79Q10 64 21 17" stroke="currentColor" strokeWidth="2" fill="none"/>
   {[[21,23,8],[20,35,-9],[22,47,-22],[27,57,-34],[34,66,-48],[44,74,-62]].map(([x,y,angle],i)=>
    <path key={i} transform={'translate('+x+' '+y+') rotate('+angle+')'} fill="currentColor" d="M0 0Q-11 -6 -8 -17Q1 -10 0 0M1 0Q1 -10 10 -15Q11 -6 1 0"/>)}
  </g>)}
  <text x="66" y="64" fontSize="57" fill="currentColor" fontWeight="800" textAnchor="middle">{rank}</text>
 </svg>;
}

function Winners({group,name,points}:{group:Group;name:(id:string)=>string;points:boolean}){
 const {players,rank}=group;
 const [page,setPage]=useState(0);
 // Leave room for the cup and headline when tied names need several lines.
 const pageSize=players.some(p=>name(p.id).length>11)?1:2;
 const pages=Math.ceil(players.length/pageSize);
 useEffect(()=>{
  if(pages<2)return;
  const timer=setInterval(()=>setPage(p=>(p+1)%pages),5000);
  return()=>clearInterval(timer);
 },[pages]);
 const shown=players.slice(page*pageSize,page*pageSize+pageSize);
 const longName=shown.some(p=>name(p.id).length>18);
 return <div className="podium-winners">
  {rank===1&&!longName&&<Trophy className="podium-cup" strokeWidth={1.65} aria-hidden="true"/>}
  {players.length>1&&<small>Joint {labels[rank].toLowerCase()}{pages>1?' · '+(page+1)+'/'+pages:''}</small>}
  <div key={page} className={'podium-names'+(players.length>1||shown.some(p=>name(p.id).length>10)?' compact':'')}>
   {shown.map(p=><strong key={p.id}>{name(p.id)}</strong>)}
  </div>
  <span>{players[0].score}{points?' pts':' wins'}</span>
 </div>;
}

function Confetti(){
 return <div className="podium-confetti" aria-hidden="true">{Array.from({length:88},(_,i)=>
  <i key={i} style={{left:(i*47%100)+'%',animationDelay:(i*17%31)/20+'s',animationDuration:(2.4+i%8*.23)+'s','--drift':(i%2?1:-1)*(4+i%12)+'vw'} as CSSProperties}/>
 )}</div>;
}

export function PodiumShow({podium,name}:{podium:Podium;name:(id:string)=>string}){
 const groups=podiumGroups(podium.entries,podium.ranks);
 const {revealed,celebrate}=useReveal(podium,groups.length);
 const remaining=podium.entries.filter(p=>p.rank>3);
 const next=groups[revealed];
 const manual=podium.step!==undefined;
 const current=manual&&next&&revealed>0?groups[revealed-1]:null;
 const metric=podium.points?'Points':'Win %';
 const ranking=podium.byStrength?'estimated strength':podium.points?'total points':'win percentage';
 return <div className="podium-layout">
  <section className="podium-stage" aria-label="Final podium">
   <div className="podium-light" aria-hidden="true"/>
   <div className="podium-floor" aria-hidden="true"/>
   <div className="podium-announcement" key={revealed}>
    <p>{next&&!current?'Up next':'Final podium'}</p>
    <h2>{current?labels[current.rank]:next?labels[next.rank]:'Congratulations!'}</h2>
    {next&&!manual&&<div className="podium-timer" style={{animationDuration:(revealed?3200:Math.max(0,revealTime(0)-podium.elapsed))+'ms'}}/>}
   </div>
   <div className="podium-steps" aria-live="polite">
    {groups.map((group,i)=><div key={group.rank} className={'podium-place medal-'+group.rank+(i<revealed?' awarded':' waiting')} aria-label={labels[group.rank]}>
     {i<revealed?<Winners group={group} name={name} points={podium.points}/>:<LockKeyhole aria-label="Awaiting reveal" className="podium-lock"/>}
     <div className="podium-block"><Laurel rank={group.rank}/></div>
    </div>)}
   </div>
   {celebrate&&<Confetti/>}
  </section>
  {(remaining.length>0||podium.hidden>0)&&<aside className="podium-side">
   <h2>Final standings</h2>
   <p>Ranked by {ranking}</p>
   <div className="podium-row podium-columns"><span>#</span><span>Player</span><span>{metric}</span></div>
   <Pages reset={String(podium.at)}>{[
    ...remaining.map(row=><div key={row.id} className="podium-row"><span>{row.rank}</span><strong>{name(row.id)}</strong><b>{row.score}</b></div>),
    ...Array.from({length:podium.hidden},(_,i)=><div key={'hidden'+i} className="podium-row blur-row" aria-label="Hidden by host"><EyeOff size="1em"/><span className="blurred-player"><i/></span><i/></div>)
   ]}</Pages>
  </aside>}
 </div>;
}
