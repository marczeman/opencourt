import type {Session} from './types';
import {prepareBalanced} from './balanced';
import {planned} from './points';
import {schedule} from './scheduler';

// Simulate future allocations on a copy. Only starting a round changes real court-time counts.
export function refreshPlan(s:Session,now:number){
 if(s.mode==='balanced'&&s.status!=='ended'){prepareBalanced(s,now);return;}
 delete s.balance;
 s.upcomingRounds=[];
 if(!planned(s.mode)||s.status==='ended'||s.players.filter(p=>p.status==='ready').length<4)return;
 const players=structuredClone(s.players),history=[...s.rounds];
 for(let number=s.rounds.length+1;number<=(s.totalRounds??8);number++){
  const round=schedule(players,s.courts,history,s.seed,now+number,s.mode);
  round.startedAt=0;round.scoring=s.scoring;round.recordScores=s.recordScores!==false;
  round.matches.forEach(m=>{m.status='scheduled';});history.push(round);s.upcomingRounds.push(round);
 }
}
