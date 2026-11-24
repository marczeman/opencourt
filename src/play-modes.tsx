import {CalendarRange,ChevronDown} from 'lucide-react';
import type {PlayMode,Round,View} from './engine/types';
import './play-modes.css';

export function PlayOptions({mode,onMode,recordScores,onScores,totalRounds,onRounds,locked=false}:{mode:PlayMode;onMode:(v:PlayMode)=>void;recordScores:boolean;onScores:(v:boolean)=>void;totalRounds:number;onRounds:(v:number)=>void;locked?:boolean}){
 return <div className="play-options"><span className="play-options-label">Play style</span><div className="mode-choices">
  <label className={mode==='auto_skill'?'chosen':''}><input type="radio" aria-label="Auto Skill Match" checked={mode==='auto_skill'} disabled={locked} onChange={()=>onMode('auto_skill')}/><span><strong>Auto Skill Match</strong><small>Fair turns, similar skills. Matchups each round.</small></span></label>
  <label className={mode==='jumble'?'chosen':''}><input type="radio" aria-label="Jumble doubles" checked={mode==='jumble'} disabled={locked} onChange={()=>onMode('jumble')}/><span><strong>Jumble doubles</strong><small>Fair turns, fresh partners. See the whole plan.</small></span></label>
 </div>{locked&&<p className="mode-hint">Play style is fixed once the first round starts.</p>}
 {mode==='jumble'&&<label>Total scheduled rounds<input type="number" inputMode="numeric" min={1} max={50} required value={totalRounds} onChange={e=>onRounds(Number(e.target.value))}/><small>You can extend the plan later, up to 50 rounds.</small></label>}
 {mode==='auto_skill'?<p className="mode-hint">Scores required. Validated results refine skill estimates for the next round.</p>:<label>Score recording<select value={recordScores?'on':'off'} onChange={e=>onScores(e.target.value==='on')}><option value="on">On · record results</option><option value="off">Off · just play and rotate</option></select></label>}
 {!recordScores&&<p className="mode-hint">No score entry or leaderboard. The host moves everyone on when a round finishes.</p>}
 </div>;
}

export function RoundPlan({view}:{view:View}){
 const future=view.upcomingRounds??[],current=view.status==='live'?view.rounds.at(-1):undefined;
 return <section className="round-plan">
 {current&&<section className="current-plan" aria-labelledby="current-round-heading"><div className="section-line"><h2 id="current-round-heading"><CalendarRange size={21}/> Current round</h2></div><PlannedRound key={current.number} round={current} view={view} current open/></section>}
 <div className="section-line"><h2><CalendarRange size={21}/> Upcoming rounds</h2><span className="subtle">{future.length} upcoming</span></div>
 <p className="plan-explainer">Fair court time first, then fresh partners and opponents. Future rounds update if players, availability or courts change. Games already started stay as they are.</p>
 {future.length===0?<div className="empty-panel"><CalendarRange size={30}/><h3>{view.status==='ended'?'Session complete':view.rounds.length>=(view.totalRounds??8)?'All planned rounds have started':'Waiting for four ready players'}</h3><p>{view.status==='ended'?'Find played rounds in Results.':view.rounds.length>=(view.totalRounds??8)?'The host can extend the schedule in Settings.':'The full plan appears as soon as four players are ready.'}</p></div>:
 future.map((round,i)=><PlannedRound key={round.number} round={round} view={view} open={!current&&i===0}/>)}
 </section>;
}

function PlannedRound({round,view,current=false,open}:{round:Round;view:View;current?:boolean;open:boolean}){
 const name=(id:string)=>view.players.find(p=>p.id===id)?.name??'Player',own=round.matches.find(m=>m.teams.flat().includes(view.myPlayerId??''));
 return <details className={'planned-round'+(current?' current-round':'')} open={open}><summary><span>Round {round.number}<small>{own?`You: Court ${own.court}`:round.resting.includes(view.myPlayerId??'')?'You: resting':`${round.matches.length} courts · ${round.resting.length} resting`}</small></span><ChevronDown size={18}/></summary><div className="planned-matches">{round.matches.map(match=><div className={'planned-match '+(match===own?'your-match':'')} key={match.id}><strong>Court {match.court}</strong><span>{match.teams[0].map(name).join(' & ')}<small>vs</small>{match.teams[1].map(name).join(' & ')}</span></div>)}{round.resting.length>0&&<p className="planned-rest"><strong>Resting</strong> {round.resting.map(name).join(', ')}</p>}</div></details>;
}
