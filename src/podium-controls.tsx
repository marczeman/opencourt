import {useEffect,useState} from 'react';
import {Trophy} from 'lucide-react';
import {bottomBlurCount,podiumRanks} from './engine/display';
import type {PodiumOptions,View} from './engine/types';

const places=['','first place','second place','third place'];

export function PodiumControls({view,busy,setup,end,advance}:{
 view:View;busy:boolean;setup:()=>void;end:()=>void;advance:(rank:number)=>void;
}){
 const {podiumAt,podiumRun:run}=view;
 // Give polling screens a chance to show each award before the next tap.
 const [holding,setHolding]=useState(false);
 useEffect(()=>{
  if(!run?.manual||!run.step){setHolding(false);return;}
  setHolding(true);
  const timer=setTimeout(()=>setHolding(false),3100);
  return()=>clearTimeout(timer);
 },[podiumAt,run?.step,run?.manual]);
 if(!view.isHost||view.status!=='ended'||!view.leaderboard?.hasResults)return null;
 const ranks=podiumRanks(view.leaderboard.entries);
 const next=run?.manual?ranks[run.step]:undefined;
 const message=!podiumAt?'Open the court display, then reveal the winners one place at a time.'
  :!run?.manual?'The display reveals each place automatically.'
  :!next?'All podium places revealed.'
  :run.step===0?'Ready when you are. Tap to reveal each place.'
  :'Showing '+places[ranks[run.step-1]]+'. Advance when the prizes are handed out.';
 return <section className="podium-controls">
  <Trophy size={30} aria-hidden="true"/>
  <div><h2>{podiumAt?'Podium on display':'Final podium'}</h2><p role="status">{message}</p></div>
  <div className="podium-actions">
   {podiumAt&&<button className="button" disabled={busy} onClick={end}>End reveal</button>}
   <button className="button" disabled={busy} onClick={setup}>{podiumAt?'Replay reveal':'Reveal podium'}</button>
   {next&&<button className="button podium-next" disabled={busy||holding} onClick={()=>advance(next)}>Reveal {places[next]}</button>}
  </div>
 </section>;
}

export function PodiumSetup({view,busy,cancel,start}:{
 view:View;busy:boolean;cancel:()=>void;start:(options:PodiumOptions)=>void;
}){
 const run=view.podiumRun;
 const entries=view.leaderboard?.entries??[];
 const hasSide=entries.some(row=>row.rank>3);
 const bottom=view.leaderboardVisibility==='full_blur'?view.leaderboardFields?.blur?.bottom??3:0;
 const hidden=bottomBlurCount(entries,bottom);
 const [manual,setManual]=useState(run?.manual??false);
 const [side,setSide]=useState(run?.showStandings??true);
 const [unblur,setUnblur]=useState(run?.unblurBottom??false);
 const showStandings=hasSide&&side;
 const unblurBottom=showStandings&&hidden>0&&unblur;
 return <>
  <fieldset className="podium-options" disabled={busy}>
   <label><input type="checkbox" checked={manual} onChange={e=>setManual(e.target.checked)}/>
    <span>Advance manually<small>{manual?'Start with all places covered. Tap to reveal each place when ready.':'Places appear automatically, a few seconds apart.'}</small></span>
   </label>
   {hasSide&&<label><input type="checkbox" checked={side} onChange={e=>setSide(e.target.checked)}/>
    <span>Show leaderboard alongside podium<small>{side?'Show the rest of the standings beside the winners.':'Give the podium the whole screen.'}</small></span>
   </label>}
   {showStandings&&hidden>0&&<label><input type="checkbox" checked={unblur} onChange={e=>setUnblur(e.target.checked)}/>
    <span>Unblur bottom {hidden} {hidden===1?'player':'players'}<small>{hidden>bottom?'Includes everyone tied at the cutoff. ':''}{unblur?'Names and scores will be visible.':'These names and scores stay hidden.'}</small></span>
   </label>}
  </fieldset>
  <p className="podium-consent">Set motion and sound on the court display before starting. Sound starts off.</p>
  <p className="podium-consent">Anyone with the display link can see <strong>{!showStandings?'only podium places':hidden&&!unblur?'all places except the blurred bottom rows':'all places without blur'}</strong> during the reveal. Players’ Results tabs stay unchanged.</p>
  <div className="dialog-actions"><button className="button outline" onClick={cancel}>Cancel</button>
   <button className="button primary" disabled={busy} onClick={()=>start({manual,showStandings,unblurBottom})}>Start reveal</button>
  </div>
 </>;
}
