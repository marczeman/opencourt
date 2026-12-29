import type {PlayMode,Round,Scoring} from './types';

export function pointsMode(mode?:PlayMode):mode is 'americano'|'mexicano'{
 return mode==='americano'||mode==='mexicano';
}
export function planned(mode?:PlayMode){return mode==='jumble'||mode==='americano';}
export function pointsLabel(mode?:PlayMode){return mode==='americano'?'Americano':'Mexicano';}
export function rulesLabel(s:{scoring:Scoring;fixedPoints?:number;restPoints?:number}){
 const n=s.fixedPoints??16;
 return (s.scoring==='fixed'?n+' rallies · '+n/4+' serves each':'First to 15')+' · '+(s.restPoints??9)+' points per rest';
}

// Rebuild from the match log so corrections and voids cannot double-credit a rest.
export function pointTotals(rounds:Round[],award=9){
 const totals=new Map<string,{totalPoints:number;restCredit:number}>();
 function credit(id:string,n:number,rest=false){
  const row=totals.get(id)??{totalPoints:0,restCredit:0};
  row.totalPoints+=n;
  if(rest)row.restCredit+=n;
  totals.set(id,row);
 }
 for(const round of rounds){
  let scored=false;
  for(const match of round.matches){
   if(match.status!=='confirmed'||!match.score)continue;
   scored=true;
   const score=match.score;
   match.teams.forEach((team,i)=>team.forEach(id=>credit(id,score[i])));
  }
  if(scored&&round.matches.every(m=>m.status==='confirmed'||m.status==='void')){
   for(const id of round.resting)credit(id,award,true);
  }
 }
 return totals;
}
