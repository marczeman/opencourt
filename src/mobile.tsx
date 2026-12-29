import {useEffect,useState} from 'react';
import {ArrowRight,ChevronDown,Play,QrCode,Plus} from 'lucide-react';
import type {View} from './engine/types';

export function useMobile(){
 const[mobile,setMobile]=useState(()=>window.matchMedia('(max-width: 680px)').matches);
 useEffect(()=>{const query=window.matchMedia('(max-width: 680px)'),update=()=>setMobile(query.matches);query.addEventListener('change',update);return()=>query.removeEventListener('change',update);},[]);
 return mobile;
}

export function MobileStart({code,onCode,onJoin,onCreate,onDemo,disabled}:{code:string;onCode:(v:string)=>void;onJoin:()=>void;onCreate:()=>void;onDemo:()=>void;disabled:boolean}){
 return <section className="mobile-start">
  <div className="mobile-welcome"><span className="eyebrow">PICKLEBALL OPEN PLAY</span><h1>Ready to play?</h1><p>Fair turns. Balanced games. Let’s get on court.</p></div>
  <form className="mobile-join" onSubmit={e=>{e.preventDefault();onJoin();}}>
   <h2><QrCode size={21}/> Join your group</h2>
   <label htmlFor="mobile-code">Session code</label>
   <input id="mobile-code" value={code} onChange={e=>onCode(e.target.value)} placeholder="ABC234" maxLength={6} minLength={6} autoCapitalize="characters" autoCorrect="off" spellCheck={false} autoComplete="off" enterKeyHint="go" required/>
   <button className="button primary full" disabled={disabled}>Join session <ArrowRight size={19}/></button>
   <p>No account needed.</p>
  </form>
  <div className="mobile-host"><span>Organising the games?</span><button className="button outline full" onClick={onCreate} disabled={disabled}><Plus size={19}/> Create a session</button></div>
  <button className="mobile-demo" onClick={onDemo}><Play size={16}/> Try a sample session</button>
 </section>;
}

import {pointsMode} from './engine/points';
export function MobileResults({view}:{view:View}){
 return <div className="mobile-results">{view.players.map(p=><details className="result-player" key={p.id}>
  <summary><span className="result-player-name"><strong>{p.name}{p.id===view.myPlayerId?' (you)':''}</strong>{view.isHost&&!pointsMode(view.mode)&&<span>Estimate {p.skill!.toFixed(2)}</span>}</span><span className="result-count"><b>{p.played}</b>played</span><span className="result-count"><b>{p.rested}</b>rested</span><ChevronDown size={16}/></summary>
  <div className="result-player-detail"><span>{p.eligible} eligible rounds</span>{view.isHost&&!pointsMode(view.mode)&&<span>Skill movement: {p.skill!>p.initialSkill!?'+':''}{(p.skill!-p.initialSkill!).toFixed(2)}</span>}</div>
 </details>)}</div>;
}
