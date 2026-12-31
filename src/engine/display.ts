import {pointsMode,rulesLabel,pointsLabel} from './points';
import type {Session,Match} from './types';
import {calculateLeaderboard,leaderboardView} from './leaderboard';

export function podiumRanks(entries:{rank:number}[]){
 return [3,2,1].filter(rank=>entries.some(e=>e.rank===rank));
}

// Keep ties intact. Podium places are always eligible for the ceremony,
// even when the bottom blur would overlap them in a small session.
export function bottomBlurCount(entries:{rank:number}[],bottom:number){
 const side=entries.filter(row=>row.rank>3);
 let end=Math.max(0,side.length-bottom);
 while(end>0&&end<side.length&&side[end-1].rank===side[end].rank)end--;
 return side.length-end;
}

// Omit unrevealed manual places and hidden side rows from display responses.
function finalStandings(s:Session,now:number){
 if(s.podiumAt===undefined||s.status!=='ended'||s.leaderboardVisibility==='off'||s.recordScores===false)return null;
 const points=pointsMode(s.mode);
 const all=calculateLeaderboard(s);
 if(!all.length)return null;
 const ranks=podiumRanks(all);
 const run=s.podiumRun;
 const step=run?.manual?run.step:undefined;
 const open=ranks.slice(0,step);
 const hidden=run?.showStandings&&!run.unblurBottom&&s.leaderboardVisibility==='full_blur'
  ?bottomBlurCount(all,s.leaderboardFields?.blur?.bottom??3):0;
 const entries=all.slice(0,all.length-hidden).filter(row=>row.rank>3?run?.showStandings!==false:open.includes(row.rank)).map(row=>({
  id:row.playerId,rank:row.rank,score:points?String(row.totalPoints):Number(row.winPercentage.toFixed(1))+'%'
 }));
 return {at:s.podiumAt,elapsed:Math.max(0,now-(run?.changedAt??s.podiumAt)),entries,ranks,hidden,step,points,byStrength:s.mode==='auto_skill'&&s.ranking==='strength'};
}

// Project the same public fields even when the device belongs to a host.
export function displayView(s:Session,now=Date.now()){
 const round=s.rounds.at(-1);
 const podium=finalStandings(s,now);
 return {
  code:s.code,title:s.title,status:s.status,
  players:s.players.map(({id,name})=>({id,name})),
  ready:s.players.filter(p=>p.status==='ready').length,
  format:pointsMode(s.mode)?pointsLabel(s.mode)+' · '+rulesLabel(s):s.mode==='auto_skill'&&s.mixedRounds?((round?.number??0)<=s.mixedRounds?'Mixed opening · skill matching from round '+(s.mixedRounds+1):'Auto Skill Match'):undefined,
  total:pointsMode(s.mode)||s.mode==='jumble'||s.mode==='balanced'?s.totalRounds:undefined,
  round:round?{
   number:round.number,resting:round.resting,recordScores:round.recordScores!==false,
   matches:round.matches.map(({court,teams,status,score})=>({court,teams,status,score}))
  }:null,
  visibility:s.leaderboardVisibility,limit:s.leaderboardLimit??8,
  podium,
  board:podium||s.displayLeaderboard===false||s.recordScores===false?null:leaderboardView(s,false)
 };
}
export type DisplayView=ReturnType<typeof displayView>;
export type Podium=NonNullable<DisplayView['podium']>;

export function podiumGroups(entries:Podium['entries'],ranks=podiumRanks(entries)){
 // Respect competition ranks (1, 1, 3 or 1, 2, 2, 4). Don't invent medals.
 return ranks.map(rank=>({rank,players:entries.filter(e=>e.rank===rank)}));
}

// Allow the display's three-second poll to catch the opening before bronze.
export function revealTime(index:number){return 4700+index*4600;}

export function winningTeam(match:Pick<Match,'status'|'score'>){
 const {status,score}=match;
 if(!score||!['confirmed','pending'].includes(status)||score[0]===score[1])return null;
 return score[0]>score[1]?0:1;
}

export function resultLabel(match:Pick<Match,'status'|'score'>){
 if(match.status==='confirmed'&&match.score&&match.score[0]===match.score[1])return 'Draw';
 return {playing:'In play',scheduled:'Scheduled',confirmed:'Final',pending:'Saved',void:'Voided',completed:'Played',disputed:'Review'}[match.status];
}
