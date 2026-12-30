import {pointsMode} from './engine/points';
import {useEffect,useState} from 'react';
import {Trophy,ChevronDown,Eye,Monitor,EyeOff} from 'lucide-react';
import type {BlurCounts,LeaderboardView,Ranking,LeaderboardVisibility,View,LeaderboardFields,VisibleEntry} from './engine/types';
import './leaderboard.css';

function recordText(row:VisibleEntry){
 return row.wins===undefined?'':row.wins+'W · '+row.losses+'L'+(row.draws?' · '+row.draws+'D':'');
}

export function LeaderDetails({row,estimate,showGames=false}:{row:VisibleEntry;estimate?:number;showGames?:boolean}){
 const record=recordText(row);
 const games=showGames&&(!record||estimate===undefined)?row.games+' played':'';
 return <span className="leader-details">
  {(games||record)&&<span>{[games,record].filter(Boolean).join(' · ')}</span>}
  {estimate!==undefined&&<span>Estimated strength&nbsp;<b>{estimate.toFixed(2)}</b></span>}
 </span>;
}

type DisplayChange=(show:boolean)=>void;
export function DisplayLeaderboardSwitch({visibility,show,onChange,busy=false}:{
 visibility?:LeaderboardVisibility;show?:boolean;onChange:DisplayChange;busy?:boolean;
}){
 if(!visibility||visibility==='off'||visibility==='none')return null;
 return <label className="display-board-toggle">
  <Monitor size={19} aria-hidden="true"/>
  <span>Show leaderboard on court display
   <small>Players’ Results tab stays unchanged.</small>
  </span>
  <input type="checkbox" role="switch" aria-label="Show leaderboard on court display" checked={show!==false} disabled={busy} onChange={e=>onChange(e.target.checked)}/>
 </label>;
}

export function leaderboardRows(board:LeaderboardView){
 const {top,bottom}=board.blur??{top:0,bottom:0};
 const hidden=(n:number)=>Array.from({length:n},()=>null);
 return [...hidden(top),...board.entries,...hidden(bottom)];
}

export function BlurredRow({position}:{position:number}){
 return <>
  <b>{position}</b>
  <span className="blurred-player"><EyeOff size="1em" aria-hidden="true"/><i aria-hidden="true"/><span className="blur-accessible">Hidden by host</span></span>
  <i aria-hidden="true"/><i aria-hidden="true"/>
 </>;
}

function BlurControls({fields,onFields,disabled,live}:{fields:LeaderboardFields;onFields:(f:LeaderboardFields)=>void;disabled:boolean;live:boolean}){
 const saved=fields.blur??{top:3,bottom:3};
 const text=(n:number)=>Number.isFinite(n)?String(n):'';
 const [draft,setDraft]=useState({top:text(saved.top),bottom:text(saved.bottom)});
 useEffect(()=>{if(live)setDraft({top:String(saved.top),bottom:String(saved.bottom)});},[live,saved.top,saved.bottom]);
 const parse=(v:string)=>v===''?NaN:Number(v);
 const blur={top:parse(draft.top),bottom:parse(draft.bottom)};
 const valid=Object.values(blur).every(n=>Number.isInteger(n)&&n>=0&&n<=200)&&blur.top+blur.bottom>0;
 const changed=blur.top!==saved.top||blur.bottom!==saved.bottom;
 function change(key:keyof BlurCounts,value:string){
  setDraft({...draft,[key]:value});
  if(!live)onFields({...fields,blur:{...blur,[key]:parse(value)}});
 }
 return <fieldset className="blur-controls" disabled={disabled}>
  <div>{(['top','bottom'] as const).map(key=><label key={key}>Blur {key}
   <input type="number" required min={key==='bottom'&&blur.top===0?1:0} max={200} inputMode="numeric" value={draft[key]} onChange={e=>change(key,e.target.value)}/>
  </label>)}</div>
  {!valid&&<p role="alert">Use whole numbers from 0 to 200. Blur at least one row.</p>}
  <p>Use 0 to leave one end visible. Tied players stay together, so extra rows may be hidden. Choose Full leaderboard to reveal everyone.</p>
  {live&&<button type="button" disabled={!changed||!valid} className="button outline small" onClick={()=>onFields({...fields,blur})}>Apply blur</button>}
 </fieldset>;
}

const visibilityNames={full_blur:'Full leaderboard with blur',full:'Full leaderboard',top_half:'Top half only',top_n:'Top N players',none:'Hidden from players',off:'Off for everyone'};
export function LeaderboardVisibilityField({points=false,live=false,ranking,onRanking,value,onChange,limit,onLimit,fields,onFields,disabled=false,pendingLimit=false}:{points?:boolean;live?:boolean;ranking?:Ranking;onRanking?:(value:Ranking)=>void;pendingLimit?:boolean;fields:LeaderboardFields;onFields:(fields:LeaderboardFields)=>void;value:LeaderboardVisibility;onChange:(value:LeaderboardVisibility)=>void;limit:string;onLimit:(value:string)=>void;disabled?:boolean}){
 return <div className="leaderboard-visibility-field"><label>Leaderboard shown to players<select value={value} disabled={disabled} onChange={e=>onChange(e.target.value as LeaderboardVisibility)}>
  <option value="top_half">Top half only</option><option value="top_n">Top N players</option><option value="full">Full leaderboard</option><option value="full_blur">Full leaderboard with blur</option><option value="none">Host only</option><option value="off">Off for everyone</option>
 </select></label>{value==='top_n'&&<label>Number of players to show<input type="number" inputMode="numeric" min={1} max={200} required value={limit} disabled={disabled} onChange={e=>onLimit(e.target.value)}/></label>}
 {value==='full_blur'&&<BlurControls live={live} fields={fields} onFields={onFields} disabled={disabled}/>}
 {ranking&&value!=='off'&&<label>Rank players by
  <select value={ranking} disabled={disabled} onChange={e=>onRanking?.(e.target.value as Ranking)}>
   <option value="win_percentage">Win percentage</option>
   <option value="strength">Estimated strength</option>
  </select>
 </label>}
 {ranking&&(value!=='off'||ranking==='strength')&&<div role="status">
  {ranking==='strength'?<p className="rating-warning"><strong>Everyone starts at 3.0.</strong> Initial strength estimates are ignored. Only confirmed scores change ratings.</p>:
   <p>Choosing estimated strength ignores initial estimates and starts everyone at 3.0.</p>}
 </div>}
 {value!=='off'&&value!=='none'&&<fieldset className="public-columns" disabled={disabled||pendingLimit}>
  <legend>On player screens and the public display</legend>
  {pendingLimit&&<p>Apply the new limit before changing these options.</p>}
  <label><input type="checkbox" checked={fields.record} onChange={e=>onFields({...fields,record:e.target.checked})}/>Wins and losses</label>
  {points?<p>Players rank by total points, including scheduled rest points.</p>:value==='top_n'?<label><input type="checkbox" checked={fields.strength} onChange={e=>onFields({...fields,strength:e.target.checked})}/>Estimated strength</label>:<p>Select Top N players to share estimated strength.</p>}
  {!points&&value==='top_n'&&<p>Only players shown on this leaderboard can have an estimate beside their name.</p>}
 </fieldset>}
 <p>{value==='off'?'No leaderboard is displayed.':'Hosts and co-hosts see all standings.'} Match scores and playing history stay visible.</p>{value==='top_half'&&<p>Half of ranked players, rounded up. Tied groups crossing halfway stay hidden.</p>}{value==='top_n'&&<p>Show up to this many ranked players. Tied groups crossing the limit stay hidden, so fewer players may appear.</p>}</div>;
}

export function LeaderboardControls({view,busy,onChange,onDisplay}:{onDisplay:DisplayChange;view:View;busy:boolean;onChange:(value:LeaderboardVisibility,limit?:number,fields?:LeaderboardFields,ranking?:Ranking)=>void}){
 const savedLimit=view.leaderboardLimit??8,[draft,setDraft]=useState<string|null>(null);
 const limit=Number(draft??savedLimit);
 useEffect(()=>{if(draft!==null&&Number(draft)===savedLimit)setDraft(null);},[savedLimit]);
 const valid=Number.isInteger(limit)&&limit>=1&&limit<=200;
 if(!view.isHost||view.recordScores===false)return null;
 return <>{!view.podiumAt&&<DisplayLeaderboardSwitch visibility={view.leaderboardVisibility} show={view.displayLeaderboard} busy={busy} onChange={onDisplay}/>}
 <details className="leaderboard-controls"><summary><Eye size={17}/><span>Players: {view.leaderboardVisibility==='top_n'?`Top ${savedLimit} players`:view.leaderboardVisibility==='full_blur'?'Blur top '+(view.leaderboardFields?.blur?.top??3)+' · bottom '+(view.leaderboardFields?.blur?.bottom??3):visibilityNames[view.leaderboardVisibility??'none']}</span><ChevronDown size={16}/></summary><LeaderboardVisibilityField live points={pointsMode(view.mode)} ranking={view.mode==='auto_skill'?(view.ranking??'win_percentage'):undefined} onRanking={ranking=>onChange(view.leaderboardVisibility??'none',savedLimit,undefined,ranking)} value={view.leaderboardVisibility??'none'} onChange={value=>onChange(value,valid?limit:savedLimit)} limit={draft??String(savedLimit)} onLimit={setDraft} pendingLimit={view.leaderboardVisibility==='top_n'&&limit!==savedLimit} fields={view.leaderboardFields??{record:true,strength:false}} onFields={fields=>onChange(view.leaderboardVisibility??'none',savedLimit,fields)} disabled={busy}/>{view.leaderboardVisibility==='top_n'&&<div className="leaderboard-limit-save"><button type="button" className="button outline" disabled={busy||!valid||limit===savedLimit} onClick={()=>onChange('top_n',limit)}>Apply limit</button>{!valid&&<p role="alert">Enter a whole number from 1 to 200.</p>}</div>}{view.mode==='auto_skill'&&view.players.some(p=>p.initialSkill!==3||view.ranking==='strength')&&<p className="leaderboard-control-note">Switching ranking methods recalculates ratings from confirmed games and can affect future pairings. Win percentage restores any earlier starting estimates.</p>}<p className="leaderboard-control-note">Saved changes apply to everyone, including after the session ends.</p></details></>;
}

const signed=(value:number)=>`${value>0?'+':''}${value.toFixed(2)}`;
export function Leaderboard({view,busy,onVisibility,onDisplay}:{onDisplay:DisplayChange;view:View;busy:boolean;onVisibility:(value:LeaderboardVisibility,limit?:number,fields?:LeaderboardFields,ranking?:Ranking)=>void}){
 const board=view.leaderboard;if(!board)return view.isHost?<LeaderboardControls view={view} busy={busy} onChange={onVisibility} onDisplay={onDisplay}/>:null;
 const rows=leaderboardRows(board);
 return <section className="leaderboard" aria-labelledby="leaderboard-heading">
  <div className="leaderboard-heading"><div><h2 id="leaderboard-heading"><Trophy size={21}/>{!view.isHost&&['top_half','top_n'].includes(view.leaderboardVisibility??'')?'Session leaders':'Leaderboard'}</h2><p>{view.isHost?'Host view · full standings':board.points?'Confirmed results':'Confirmed games only'} · Ranked by {board.points?'total points including rests':board.ranking==='strength'?'estimated strength':'win percentage'}</p></div></div>
  {!view.isHost&&view.leaderboardVisibility==='top_half'&&<p className="leaderboard-scope"><strong>Top half only</strong>The host has chosen to show only the top half of ranked players. Other players are intentionally hidden.</p>}
  {!view.isHost&&view.leaderboardVisibility==='top_n'&&<p className="leaderboard-scope"><strong>Top {view.leaderboardLimit??8} players only</strong>The host has limited this leaderboard to up to {view.leaderboardLimit??8} ranked players. Other players are intentionally hidden.</p>}
  <LeaderboardControls view={view} busy={busy} onChange={onVisibility} onDisplay={onDisplay}/>
  {board.blur&&rows.length>0&&<p className="blur-note"><EyeOff size={16}/>{board.entries.length?'The host has hidden some standings.':'The host has hidden all current standings.'}</p>}
  {rows.length>0?<><div className="leaderboard-labels" aria-hidden="true"><span>Player</span><span>{board.points?'Points':'Win %'}</span><span>{board.points?'Rest pts':'Avg ±'}</span></div><ol className="leaderboard-list">{rows.map((row,index)=>{
   if(!row)return <li className="blur-row" key={'hidden-'+index}><BlurredRow position={index+1}/></li>;
   const player=view.players.find(p=>p.id===row.playerId),estimate=!board.points&&view.isHost&&(board.ranking==='strength'||view.mode==='balanced'||view.leaderboardFields?.strength)?player?.skill:row.estimate,tied=board.entries.filter(p=>p.rank===row.rank).length>1;
   return <li key={row.playerId} className={row.playerId===view.myPlayerId?'leaderboard-mine':''}><details><summary aria-label={`${tied?'Joint ':''}Rank ${row.rank}, ${player?.name}, ${recordText(row)} ${estimate===undefined?'':'estimated strength '+estimate.toFixed(2)}, ${board.points?row.totalPoints+' points including '+row.restCredit+' rest points':row.winPercentage.toFixed(1)+' percent wins, average point difference '+signed(row.averagePointDifference)}`}>
    <span className="leaderboard-rank">{tied?'=':''}{row.rank}</span><span className="leaderboard-player"><strong>{player?.name}{row.playerId===view.myPlayerId&&<small> you</small>}</strong><span><LeaderDetails row={row} estimate={estimate} showGames/> <ChevronDown size={12}/></span></span><strong className="leaderboard-number">{board.points?row.totalPoints:<>{row.winPercentage.toFixed(1)}<small>%</small></>}</strong><span className="leaderboard-number">{board.points?row.restCredit:signed(row.averagePointDifference)}</span>
   </summary><div className="leaderboard-row-detail"><span>{row.games} confirmed {row.games===1?'game':'games'}</span><span>{row.pointsFor} points for · {row.pointsAgainst} against</span>{board.points&&<span>{row.pointsFor} match points + {row.restCredit} rest points = {row.totalPoints} total</span>}<span>Point difference: {row.pointsFor-row.pointsAgainst>0?'+':''}{row.pointsFor-row.pointsAgainst}</span></div></details></li>;
  })}</ol></>:<div className="leaderboard-empty"><Trophy size={28}/><p>{board.hasResults?'Standings are still taking shape. Leaders will appear as more results are confirmed.':'The leaderboard starts with the first confirmed results.'}</p></div>}
  {board.cutoffTied&&<p className="leaderboard-footnote">A tied group crosses the display limit. That whole group is hidden, so fewer players are shown until the tie is resolved.</p>}
  <details className="leaderboard-rules"><summary>How rankings work</summary>{board.points?<><p>Both partners earn their team’s score. The Points column already includes rest points. Equal totals share a rank.</p><p>Each scheduled rest earns {view.restPoints} points once the round is confirmed. Breaks, absences and entirely voided rounds earn none.</p></>:<>{board.ranking==='strength'?<><p>Estimated strength comes first, rounded to two decimals. Ties go to win percentage, then average point difference. Players still tied share a rank.</p><p>Everyone starts at 3.0. Initial estimates are ignored. Beating a favoured team earns more. In new Auto Skill Match rounds, wider wins count more and early games move ratings faster.</p></>:<p>Win percentage first, then average point difference per game. Equal results share a rank.</p>}<p>Only confirmed games count. Timed draws count as a game but not a win. Rests, breaks, pending scores and voided games do not count. Players need one confirmed game to be ranked.</p><p>Win % = wins ÷ games. Avg ± = (points for − points against) ÷ games. Both statistics use full precision.</p></>}</details>
 </section>;
}
