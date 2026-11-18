import {Trophy,ChevronDown,Eye} from 'lucide-react';
import type {LeaderboardVisibility,View} from './engine/types';
import './leaderboard.css';

const visibilityNames={full:'Full leaderboard',top_half:'Top half only',none:'Hidden from players',off:'Off for everyone'};
export function LeaderboardVisibilityField({value,onChange,disabled=false}:{value:LeaderboardVisibility;onChange:(value:LeaderboardVisibility)=>void;disabled?:boolean}){
 return <div className="leaderboard-visibility-field"><label>Leaderboard shown to players<select value={value} disabled={disabled} onChange={e=>onChange(e.target.value as LeaderboardVisibility)}>
  <option value="top_half">Top half only</option><option value="full">Full leaderboard</option><option value="none">Host only</option><option value="off">Off for everyone</option>
 </select></label><p>{value==='off'?'No leaderboard is displayed.':'The host sees all standings.'} Match scores and playing history stay visible.</p>{value==='top_half'&&<p>Half of ranked players, rounded up. Tied groups that cross halfway stay hidden until the tie is resolved.</p>}</div>;
}

export function LeaderboardControls({view,busy,onChange}:{view:View;busy:boolean;onChange:(value:LeaderboardVisibility)=>void}){
 if(!view.isHost||view.recordScores===false)return null;
 return <details className="leaderboard-controls"><summary><Eye size={17}/><span>Players: {visibilityNames[view.leaderboardVisibility??'none']}</span><ChevronDown size={16}/></summary><LeaderboardVisibilityField value={view.leaderboardVisibility??'none'} onChange={onChange} disabled={busy}/><p className="leaderboard-control-note">Changes apply immediately, including after the session ends.</p></details>;
}

const signed=(value:number)=>`${value>0?'+':''}${value.toFixed(2)}`;
export function Leaderboard({view,busy,onVisibility}:{view:View;busy:boolean;onVisibility:(value:LeaderboardVisibility)=>void}){
 const board=view.leaderboard;if(!board)return view.isHost?<LeaderboardControls view={view} busy={busy} onChange={onVisibility}/>:null;
 return <section className="leaderboard" aria-labelledby="leaderboard-heading">
  <div className="leaderboard-heading"><div><h2 id="leaderboard-heading"><Trophy size={21}/>{!view.isHost&&view.leaderboardVisibility==='top_half'?'Session leaders':'Leaderboard'}</h2><p>{view.isHost?'Host view · full standings':'Confirmed games only'}</p></div></div>
  <LeaderboardControls view={view} busy={busy} onChange={onVisibility}/>
  {board.entries.length>0?<><div className="leaderboard-labels" aria-hidden="true"><span>Player</span><span>Win %</span><span>Avg ±</span></div><ol className="leaderboard-list">{board.entries.map(row=>{
   const player=view.players.find(p=>p.id===row.playerId),tied=board.entries.filter(p=>p.rank===row.rank).length>1;
   return <li key={row.playerId} className={row.playerId===view.myPlayerId?'leaderboard-mine':''}><details><summary aria-label={`${tied?'Joint ':''}Rank ${row.rank}, ${player?.name}, ${row.winPercentage.toFixed(1)} percent wins, average point difference ${signed(row.averagePointDifference)}`}>
    <span className="leaderboard-rank">{tied?'=':''}{row.rank}</span><span className="leaderboard-player"><strong>{player?.name}{row.playerId===view.myPlayerId&&<small> you</small>}</strong><span>{row.wins}W · {row.losses}L{row.draws?` · ${row.draws}D`:''} <ChevronDown size={12}/></span></span><strong className="leaderboard-number">{row.winPercentage.toFixed(1)}<small>%</small></strong><span className="leaderboard-number">{signed(row.averagePointDifference)}</span>
   </summary><div className="leaderboard-row-detail"><span>{row.games} confirmed {row.games===1?'game':'games'}</span><span>{row.pointsFor} points for · {row.pointsAgainst} against</span><span>Point difference: {row.pointsFor-row.pointsAgainst>0?'+':''}{row.pointsFor-row.pointsAgainst}</span></div></details></li>;
  })}</ol></>:<div className="leaderboard-empty"><Trophy size={28}/><p>{board.hasResults?'Standings are still taking shape. Leaders will appear as more results are confirmed.':'The leaderboard starts with the first confirmed results.'}</p></div>}
  {board.cutoffTied&&board.entries.length>0&&<p className="leaderboard-footnote">Some places are still tied. More leaders will appear as those ties resolve.</p>}
  <details className="leaderboard-rules"><summary>How rankings work</summary><p>Win percentage first, then average point difference per game. Equal results share a rank.</p><p>Only confirmed games count. Timed draws count as a game but not a win. Rests, breaks, pending scores and voided games do not count. Players need one confirmed game to be ranked.</p><p>Win % = wins ÷ games. Avg ± = (points for − points against) ÷ games. Ranking uses full precision.</p><a href="https://www.pickleheads.com/guides/complete-round-robin-guide" target="_blank" rel="noreferrer">Based on Pickleheads’ published Gauntlet standings rules <span aria-hidden="true">↗</span></a></details>
 </section>;
}
