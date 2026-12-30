import {useEffect,useState,useRef} from 'react';
import {Trophy,EyeOff} from 'lucide-react';
import {Confetti} from './podium-effects';
import {playAward} from './podium-audio';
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
 const age=podium.step!==undefined?podium.elapsed:elapsed-revealTime(revealed-1);
 return {revealed,fresh:revealed>0&&age<(podium.step!==undefined?4200:900)};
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

export function PodiumShow({podium,name,motion,sound}:{podium:Podium;name:(id:string)=>string;motion:boolean;sound:AudioContext|null}){
 const groups=podiumGroups(podium.entries,podium.ranks);
 const {revealed,fresh}=useReveal(podium,groups.length);
 const remaining=podium.entries.filter(p=>p.rank>3);
 const next=groups[revealed];
 const manual=podium.step!==undefined;
 const rank=groups[revealed-1]?.rank;
 const [finished,setFinished]=useState(0);
 const [congratulated,setCongratulated]=useState(false);
 const active=fresh&&finished!==revealed&&!document.hidden;
 // Match the physical centres of the flex columns, including skipped places.
 const order=[2,1,3].filter(place=>podium.ranks.includes(place));
 const center=rank ? .5+(order.indexOf(rank)-(order.length-1)/2)*.3076:.5;
 const played=useRef(0);
 useEffect(()=>{
  if(!active)return;
  const timer=setTimeout(()=>setFinished(revealed),5200);
  const title=setTimeout(()=>{if(rank===1)setCongratulated(true);},2100);
  return()=>{clearTimeout(timer);clearTimeout(title);};
 },[active,rank,revealed]);
 useEffect(()=>{
  if(!active||played.current===revealed)return;
  played.current=revealed;
  if(!sound||sound.state!=='running')return;
  const stop=playAward(sound,rank);
  const hide=()=>{if(document.hidden)stop();};
  document.addEventListener('visibilitychange',hide);
  return()=>{document.removeEventListener('visibilitychange',hide);stop();};
 },[active,rank,revealed,sound]);
 const finale=rank===1&&(!active||congratulated);
 const metric=podium.points?'Points':'Win %';
 const ranking=podium.byStrength?'estimated strength':podium.points?'total points':'win percentage';
 return <div className="podium-layout">
  <section className={'podium-stage '+(motion?'motion-on':'motion-off')} aria-label="Final podium">
   <div className="podium-light" aria-hidden="true"/>
   <div className="award-spot" aria-hidden="true" style={{left:(center-.22)*100+'%',opacity:rank ? .8 : 0}}/>
   <div className="podium-floor" aria-hidden="true"/>
   <div className="podium-announcement" key={revealed+'-'+finale}>
    <p>{rank?'Final podium':'Up next'}</p>
    <h2>{finale?'Congratulations!':labels[rank??next.rank]}</h2>
    {next&&!manual&&<div className="podium-timer" style={{animationDuration:(revealed?revealTime(1)-revealTime(0):Math.max(0,revealTime(0)-podium.elapsed))+'ms'}}/>}
   </div>
   <div className="podium-steps" aria-live="polite">
    {groups.map((group,i)=><div key={group.rank} className={'podium-place medal-'+group.rank+(i<revealed?' awarded':' waiting')+(active&&rank===group.rank?' presenting':'')} aria-label={labels[group.rank]}>
     {i<revealed&&<Winners group={group} name={name} points={podium.points}/>}
     <div className="podium-block"><Laurel rank={group.rank}/></div>
    </div>)}
   </div>
   {active&&motion&&<Confetti key={revealed} rank={rank} center={center}/>}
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
