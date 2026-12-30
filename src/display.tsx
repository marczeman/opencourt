import {useEffect,useState} from 'react';
import {Check,Maximize,Minimize,Pause,Trophy,WifiOff} from 'lucide-react';
import {BlurredRow,leaderboardRows,LeaderDetails} from './leaderboard';
import {Pages} from './display-pages';
import {PodiumShow} from './podium';
import {usePodiumEffects} from './podium-effects';
import {QRCodeSVG} from 'qrcode.react';
import {resultLabel,winningTeam,type DisplayView} from './engine/display';
import type {Match} from './engine/types';

export function Teams({match,name}:{match:Pick<Match,'teams'|'status'|'score'>;name:(id:string)=>string}){
 const winner=winningTeam(match);
 return <span className="result-teams">{match.teams.map((team,i)=>
  <span className={'result-side'+(winner===i?' won':'')} key={i}>
   <span>{team.map(name).join(' & ')}</span>
   {winner===i&&<span className="winner-tick" aria-label={match.status==='pending'?'Higher score':'Winner'} role="img"><Check size={16} strokeWidth={3}/></span>}
   {match.score&&<b>{match.score[i]}</b>}
  </span>)}</span>;
}

// A separate entry point never mounts the dashboard, even on a signed-in host tablet.
export function PublicDisplay({code,api}:{code:string;api:(path:string,body?:unknown)=>Promise<any>}){
 const [data,setData]=useState<DisplayView>(),[error,setError]=useState('');
 useEffect(()=>{
  let stopped=false,pending=false,identified=false,revision=-1;
  const refresh=async()=>{
   if(stopped||pending||document.hidden)return;
   pending=true;
   try{
    if(!identified){await api('identity',{});identified=true;}
    const response=await api('sessions/'+encodeURIComponent(code)+'/display');
    if(!stopped){
     if(response.revision>revision){setData(response.display);revision=response.revision;}
     setError('');
    }
   }catch(e){if(!stopped){setError((e as Error).message);identified=false;}}
   finally{pending=false;}
  };
  void refresh();
  const timer=setInterval(refresh,3000);
  document.addEventListener('visibilitychange',refresh);
  window.addEventListener('online',refresh);
  return()=>{stopped=true;clearInterval(timer);document.removeEventListener('visibilitychange',refresh);window.removeEventListener('online',refresh);};
 },[code]);
 if(!data)return <main className="display-loading" role="status">{error||'Opening court display…'}{error&&<a href="/">Open Court home</a>}</main>;
 return <CourtDisplay data={data} offline={!!error}/>;
}

export function CourtDisplay({data,offline=false,onExit}:{data:DisplayView;offline?:boolean;onExit?:()=>void}){
 const effects=usePodiumEffects();
 const [full,setFull]=useState(!!document.fullscreenElement),[fullError,setFullError]=useState(false);
 useEffect(()=>{
  const update=()=>setFull(!!document.fullscreenElement);
  document.addEventListener('fullscreenchange',update);
  return()=>document.removeEventListener('fullscreenchange',update);
 },[]);
 const toggleFull=async()=>{
  try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}
  catch{setFullError(true);}
 };
 const {board,round,status,code}=data;
 const names=new Map(data.players.map(p=>[p.id,p.name]));
 const name=(id:string)=>names.get(id)??'Player';
 const ended=status==='ended',reset=String(round?.number);
 const rows=board?leaderboardRows(board):[];
 const scope=board?.blur?'Blurred standings':data.visibility==='top_half'?'Top half only':data.visibility==='top_n'?'Top '+data.limit+' only':'Full standings';
 return <main className={'court-display'+(data.podium?' ceremony':'')}>
  <header className="display-header">
   <div className="display-title">
    <div>{offline?<span role="status"><WifiOff size={16}/> Reconnecting · Last update shown</span>:<><i/>{onExit?'Sample session':ended?'Session complete':round?'Live courts':'Player lobby'}</>}</div>
    <h1>{data.title}</h1>{data.format&&<small className="display-format">{data.format}</small>}
   </div>
   {onExit?<button onClick={()=>{if(document.fullscreenElement)void document.exitFullscreen();onExit();}}>Exit sample</button>:
    !data.podium&&<div className="display-join"><div>Scan to join<strong>{code}</strong></div>
     <QRCodeSVG value={location.origin+'/?join='+code} size={88} marginSize={4} title="Join the session"/></div>}
   {data.visibility!=='off'&&effects.controls}
   {document.fullscreenEnabled&&!fullError&&<button className="display-expand" aria-label={full?'Exit full screen':'Full screen'} title={full?'Exit full screen':'Full screen'} onClick={toggleFull}>{full?<Minimize/>:<Maximize/>}</button>}
  </header>
  {data.podium?<PodiumShow key={data.podium.at} podium={data.podium} name={name} motion={effects.motion} sound={effects.sound}/>:<div className={'display-content'+(!board?' courts-only':'')}>
   <section className="display-round">
    <div className="display-heading"><h2>{round?(ended?'Last round · ':'Round ')+round.number:'Waiting to start'}{round&&data.total&&!ended&&<small> of {data.total}</small>}</h2>
     <span>{round?round.matches.length+(round.matches.length===1?' court':' courts'):data.ready+' ready'}</span>
    </div>
    {round?<><Pages reset={reset} minimum={3}>{round.matches.map(m=>
     <article key={m.court} className="display-court"><div>Court {m.court}<small>{round.recordScores||m.status==='void'?resultLabel(m):ended?'Played':'In play'}</small></div><Teams match={m} name={name}/></article>)}</Pages>
     {!!round.resting.length&&<div className="display-rest"><strong><Pause size={18}/>Resting</strong><div>{round.resting.map(name).join(', ')}</div></div>}
    </>:<div className="display-empty">Court assignments will appear when the host starts the first round.</div>}
   </section>
   {board&&<section className="display-ranking">
    <div className="display-heading"><h2><Trophy size={24}/>Leaderboard</h2><span>{scope}</span></div>
    {rows.length?<><div className="display-rank display-labels"><span>#</span><span>Player</span><span>{board.points?'Points':'Win %'}</span><span>{board.points?'Rest pts':'Avg ±'}</span></div>
     <Pages reset={reset} minimum={10}>{rows.map((row,index)=>row===null?<div className="display-rank blur-row" key={'hidden-'+index}><BlurredRow position={index+1}/></div>:
      <div className="display-rank" key={row.playerId}><b>{row.rank}</b><strong><span>{name(row.playerId)}</span>{(row.wins!==undefined||row.estimate!==undefined)&&<small className="display-record"><LeaderDetails row={row} estimate={row.estimate}/></small>}</strong><b>{board.points?row.totalPoints:Number(row.winPercentage.toFixed(1))+'%'}</b><span>{board.points?row.restCredit:(row.averagePointDifference>0?'+':'')+row.averagePointDifference.toFixed(2)}</span></div>)}</Pages>
    </>:<div className="display-empty">{board.hasResults?'Leaders will appear when the tie at the cutoff is resolved.':'Waiting for the first confirmed scores.'}</div>}
    <div className="display-foot">Ranked by {board.points?'total points including rests':board.ranking==='strength'?'estimated strength':'win percentage'} · {board.points?'Confirmed results':'Confirmed games only'}{board.cutoffTied?' · Ties across the limit are hidden':''}</div>
   </section>}
  </div>}
 </main>;
}
