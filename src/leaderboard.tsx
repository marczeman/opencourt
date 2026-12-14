import {useEffect,useState} from 'react';
import {Trophy,ChevronDown,Eye} from 'lucide-react';
import type {LeaderboardVisibility,View} from './engine/types';
import './leaderboard.css';

const visibilityNames={full:'Full leaderboard',top_half:'Top half only',top_n:'Top N players',none:'Hidden from players',off:'Off for everyone'};
export function LeaderboardVisibilityField({value,onChange,limit,onLimit,disabled=false}:{value:LeaderboardVisibility;onChange:(value:LeaderboardVisibility)=>void;limit:string;onLimit:(value:string)=>void;disabled?:boolean}){
 return <div className="leaderboard-visibility-field"><label>Leaderboard shown to players<select value={value} disabled={disabled} onChange={e=>onChange(e.target.value as LeaderboardVisibility)}>
  <option value="top_half">Top half only</option><option value="top_n">Top N players</option><option value="full">Full leaderboard</option><option value="none">Host only</option><option value="off">Off for everyone</option>
 </select></label>{value==='top_n'&&<label>Number of players to show<input type="number" inputMode="numeric" min={1} max={200} required value={limit} disabled={disabled} onChange={e=>onLimit(e.target.value)}/></label>}<p>{value==='off'?'No leaderboard is displayed.':'Hosts and co-hosts see all standings.'} Match scores and playing history stay visible.</p>{value==='top_half'&&<p>Half of ranked players, rounded up. Tied groups crossing halfway stay hidden.</p>}{value==='top_n'&&<p>Show up to this many ranked players. Tied groups crossing the limit stay hidden, so fewer players may appear.</p>}</div>;
}

export function LeaderboardControls({view,busy,onChange}:{view:View;busy:boolean;onChange:(value:LeaderboardVisibility,limit?:number)=>void}){
 const savedLimit=view.leaderboardLimit??8,[draft,setDraft]=useState<string|null>(null);
 const limit=Number(draft??savedLimit);
 useEffect(()=>{if(draft!==null&&Number(draft)===savedLimit)setDraft(null);},[savedLimit]);
 const valid=Number.isInteger(limit)&&limit>=1&&limit<=200;
 if(!view.isHost||view.recordScores===false)return null;
 return <details className="leaderboard-controls"><summary><Eye size={17}/><span>Players: {view.leaderboardVisibility==='top_n'?`Top ${savedLimit} players`:visibilityNames[view.leaderboardVisibility??'none']}</span><ChevronDown size={16}/></summary><LeaderboardVisibilityField value={view.leaderboardVisibility??'none'} onChange={value=>onChange(value,valid?limit:savedLimit)} limit={draft??String(savedLimit)} onLimit={setDraft} disabled={busy}/>{view.leaderboardVisibility==='top_n'&&<div className="leaderboard-limit-save"><button type="button" className="button outline" disabled={busy||!valid||limit===savedLimit} onClick={()=>onChange('top_n',limit)}>Apply limit</button>{!valid&&<p role="alert">Enter a whole number from 1 to 200.</p>}</div>}<p className="leaderboard-control-note">Saved changes apply to everyone, including after the session ends.</p></details>;
}

const signed=(value:number)=>`${value>0?'+':''}${value.toFixed(2)}`;
export function Leaderboard({view,busy,onVisibility}:{view:View;busy:boolean;onVisibility:(value:LeaderboardVisibility,limit?:number)=>void}){
 const board=view.leaderboard;if(!board)return view.isHost?<LeaderboardControls view={view} busy={busy} onChange={onVisibility}/>:null;
 return <section className="leaderboard" aria-labelledby="leaderboard-heading">
  <div className="leaderboard-heading"><div><h2 id="leaderboard-heading"><Trophy size={21}/>{!view.isHost&&['top_half','top_n'].includes(view.leaderboardVisibility??'')?'Session leaders':'Leaderboard'}</h2><p>{view.isHost?'Host view · full standings':'Confirmed games only'}</p></div></div>
  {!view.isHost&&view.leaderboardVisibility==='top_half'&&<p className="leaderboard-scope"><strong>Top half only</strong>The host has chosen to show only the top half of ranked players. Other players are intentionally hidden.</p>}
  {!view.isHost&&view.leaderboardVisibility==='top_n'&&<p className="leaderboard-scope"><strong>Top {view.leaderboardLimit??8} players only</strong>The host has limited this leaderboard to up to {view.leaderboardLimit??8} ranked players. Other players are intentionally hidden.</p>}
  <LeaderboardControls view={view} busy={busy} onChange={onVisibility}/>
  {board.entries.length>0?<><div className="leaderboard-labels" aria-hidden="true"><span>Player</span><span>Win %</span><span>Avg ±</span></div><ol className="leaderboard-list">{board.entries.map(row=>{
   const player=view.players.find(p=>p.id===row.playerId),tied=board.entries.filter(p=>p.rank===row.rank).length>1;
   return <li key={row.playerId} className={row.playerId===view.myPlayerId?'leaderboard-mine':''}><details><summary aria-label={`${tied?'Joint ':''}Rank ${row.rank}, ${player?.name}, ${row.winPercentage.toFixed(1)} percent wins, average point difference ${signed(row.averagePointDifference)}`}>
    <span className="leaderboard-rank">{tied?'=':''}{row.rank}</span><span className="leaderboard-player"><strong>{player?.name}{row.playerId===view.myPlayerId&&<small> you</small>}</strong><span>{view.mode==='balanced'&&view.isHost&&player?.skill!==undefined&&<>Est. {player.skill.toFixed(2)} · </>}{row.games} played · {row.wins}W · {row.losses}L{row.draws?` · ${row.draws}D`:''} <ChevronDown size={12}/></span></span><strong className="leaderboard-number">{row.winPercentage.toFixed(1)}<small>%</small></strong><span className="leaderboard-number">{signed(row.averagePointDifference)}</span>
   </summary><div className="leaderboard-row-detail"><span>{row.games} confirmed {row.games===1?'game':'games'}</span><span>{row.pointsFor} points for · {row.pointsAgainst} against</span><span>Point difference: {row.pointsFor-row.pointsAgainst>0?'+':''}{row.pointsFor-row.pointsAgainst}</span></div></details></li>;
  })}</ol></>:<div className="leaderboard-empty"><Trophy size={28}/><p>{board.hasResults?'Standings are still taking shape. Leaders will appear as more results are confirmed.':'The leaderboard starts with the first confirmed results.'}</p></div>}
  {board.cutoffTied&&<p className="leaderboard-footnote">A tied group crosses the display limit. That whole group is hidden, so fewer players are shown until the tie is resolved.</p>}
  <details className="leaderboard-rules"><summary>How rankings work</summary><p>Win percentage first, then average point difference per game. Equal results share a rank.</p><p>Only confirmed games count. Timed draws count as a game but not a win. Rests, breaks, pending scores and voided games do not count. Players need one confirmed game to be ranked.</p><p>Win % = wins ÷ games. Avg ± = (points for − points against) ÷ games. Ranking uses full precision.</p></details>
 </section>;
}
