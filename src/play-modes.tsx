import {pointsMode,planned} from './engine/points';
import {useState} from 'react';
import {CalendarRange,ChevronDown,Download,LoaderCircle} from 'lucide-react';
import type {PlayMode,Round,View} from './engine/types';
import './play-modes.css';

export function PlayOptions({mode,onMode,recordScores,onScores,totalRounds,onRounds,mixedRounds,onMixed,locked=false}:{mode:PlayMode;onMode:(v:PlayMode)=>void;recordScores:boolean;onScores:(v:boolean)=>void;totalRounds:string;onRounds:(v:string)=>void;mixedRounds:string;onMixed:(v:string)=>void;locked?:boolean}){
 return <div className="play-options"><span className="play-options-label">Play style</span><div className="mode-choices">
  <label className={mode==='auto_skill'?'chosen':''}><input type="radio" aria-label="Auto Skill Match" checked={mode==='auto_skill'} disabled={locked} onChange={()=>onMode('auto_skill')}/><span><strong>Auto Skill Match</strong><small>Scores help put four players of a similar level on each court.</small></span></label>
  <label className={(mode==='jumble'||mode==='balanced')?'chosen':''}><input type="radio" aria-label="Jumble doubles" checked={mode==='jumble'||mode==='balanced'} disabled={locked} onChange={()=>onMode('jumble')}/><span><strong>Jumble doubles</strong><small>Play with a different partner as often as possible. Scores are optional in Classic.</small></span></label>
 {(['americano','mexicano'] as const).map(value=><label key={value} className={mode===value?'chosen':''}>
  <input type="radio" aria-label={value==='americano'?'Americano':'Mexicano'} checked={mode===value} disabled={locked} onChange={()=>onMode(value)}/>
  <span><strong>{value==='americano'?'Americano':'Mexicano'}</strong><small>{value==='americano'?'Partners rotate on a set schedule. Add up your team’s points from each game.':'Start with a random draw. Then play others with a similar points total.'}</small></span>
 </label>)}
 </div>
 {mode==='auto_skill'&&<>
  <label>Opening rounds<select aria-label="Opening rounds" disabled={locked} value={mixedRounds==='0'?'skill':'mix'} onChange={e=>onMixed(e.target.value==='mix'?'3':'0')}>
   <option value="skill">Match by skill from round 1</option>
   <option value="mix">Mix partners first, then match by skill</option>
  </select></label>
  {mixedRounds!=='0'&&<label>Number of mixed rounds
   <input aria-label="Number of mixed rounds" type="number" min={1} max={50} inputMode="numeric" required disabled={locked} value={mixedRounds} onChange={e=>onMixed(e.target.value==='0'?'':e.target.value)}/>
   <small>Start with Jumble doubles so players meet more people. Every score counts.{Number(mixedRounds)>0&&Number(mixedRounds)<=50&&Number.isInteger(Number(mixedRounds))?' Skill matching starts in round '+(Number(mixedRounds)+1)+'.':''}</small>
  </label>}
 </>}
 {(mode==='jumble'||mode==='balanced')&&<label>Jumble rotation<select disabled={locked} value={mode} onChange={e=>onMode(e.target.value as PlayMode)}>
 <option value="jumble">Classic · plan all rounds ahead</option><option value="balanced">Balanced Jumble · adjust after each round</option>
 </select><small>{mode==='balanced'?'Scores help spread stronger partners and tougher opponents across the group. You see one round at a time.':'See or print every round before play. Scores won’t change the draw.'}</small></label>}
 {locked&&<p className="mode-hint">Play style is fixed once the first round starts.</p>}
 {mode!=='auto_skill'&&<label>{!planned(mode)?'Planned rounds':'Total scheduled rounds'}<input type="number" inputMode="numeric" min={1} max={50} required value={totalRounds} onChange={e=>onRounds(e.target.value)}/><small>{mode==='balanced'?'Plan for the maximum you expect. You can finish early or adjust this between rounds.':'You can extend the plan later, up to 50 rounds.'}</small></label>}
 {pointsMode(mode)?<p className="mode-hint">Each player earns their team’s points. Scheduled rests also earn points. Breaks and absences earn none.</p>:mode==='balanced'?<p className="mode-hint">Record each score so the next draw can take it into account.</p>:mode==='auto_skill'?<p className="mode-hint">Enter a score for each game. Everyone gets a fair turn, including players who arrive late.</p>:<label>Score recording<select value={recordScores?'on':'off'} onChange={e=>onScores(e.target.value==='on')}><option value="on">On · record results</option><option value="off">Off · just play and rotate</option></select></label>}
 {!recordScores&&<p className="mode-hint">No score entry or leaderboard. The host moves everyone on when a round finishes.</p>}
 </div>;
}

export function PointsScoring({scoring,onScoring,fixed,onFixed,rest,onRest,locked=false}:{
 scoring:string;onScoring:(value:'fixed'|'15')=>void;fixed:number;onFixed:(n:number)=>void;rest:string;onRest:(v:string)=>void;locked?:boolean;
}){
 const rally=scoring==='fixed';
 return <fieldset disabled={locked} className="points-scoring">
  <label>Scoring format<select value={scoring} onChange={e=>{const next=e.target.value as 'fixed'|'15';onScoring(next);if(Number(rest)>(next==='15'?15:fixed))onRest(next==='15'?'9':String(fixed/2+1));}}>
   <option value="fixed">Fixed total points · rally scoring</option><option value="15">First to 15 · traditional scoring</option>
  </select></label>
  {rally&&<label>Total points per game<select value={fixed} onChange={e=>onFixed(Number(e.target.value))}>
   {[8,12,16,20,24,28,32,36,40,48].map(n=><option key={n} value={n}>{n} points · {n/4} serves each</option>)}
  </select><small>Play exactly {fixed} rallies. Each player serves {fixed/4} times. A draw is allowed.</small></label>}
  <label>Points per scheduled rest<input type="number" required min={0} max={rally?fixed:15} inputMode="numeric" value={rest} onChange={e=>onRest(e.target.value)}/>
   <small>{locked?'Scoring and rest points are fixed for this session.':'These rules stay fixed after round one starts. Standings use total points.'}</small></label>
 </fieldset>;
}

export function RoundPlan({view}:{view:View}){
 const [exporting,setExporting]=useState(false),[exportMessage,setExportMessage]=useState('');
 const future=view.upcomingRounds??[],current=view.status==='live'?view.rounds.at(-1):undefined;
 const exportPdf=async()=>{
  if(exporting)return;setExporting(true);setExportMessage('');
  const snapshot=structuredClone(view);
  try{const {exportSchedulePdf}=await import('./schedule-pdf');const fontSize=await exportSchedulePdf(snapshot,window.location.origin);setExportMessage(fontSize<8?'PDF ready. This large schedule uses small print to fit one A4 page.':'PDF ready. Print at actual size on A4.');}
  catch(error){setExportMessage(error instanceof Error?error.message:'Could not export the schedule. Please try again.');}
  finally{setExporting(false);}
 };
 return <section className="round-plan">
 <div className="schedule-export"><span>Full schedule · one A4 page</span><button className="button outline" type="button" disabled={exporting||!view.rounds.length&&!future.length} onClick={exportPdf}>{exporting?<LoaderCircle size={18} className="spin"/>:<Download size={18}/>} {exporting?'Preparing PDF…':'Export PDF'}</button></div>
 {exportMessage&&<p className="schedule-export-message" role="status">{exportMessage}</p>}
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
