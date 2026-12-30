import {pointsMode,rulesLabel,pointsLabel} from './points';
import type {Session,Match} from './types';
import {calculateLeaderboard,leaderboardView} from './leaderboard';

// A host can explicitly reveal all ranks on the public display. Keep private
// estimates and other host-only fields out of this separate projection.
function finalStandings(s:Session,now:number){
 if(s.podiumAt===undefined||s.status!=='ended'||s.leaderboardVisibility==='off'||s.recordScores===false)return null;
 const points=pointsMode(s.mode);
 const entries=calculateLeaderboard(s).map(row=>({
  id:row.playerId,rank:row.rank,score:points?String(row.totalPoints):Number(row.winPercentage.toFixed(1))+'%'
 }));
 if(!entries.length)return null;
 return {at:s.podiumAt,elapsed:Math.max(0,now-s.podiumAt),entries,points,byStrength:s.mode==='auto_skill'&&s.ranking==='strength'};
}

// Project the same public fields even when the device belongs to a host.
export function displayView(s:Session,now=Date.now()){
 const round=s.rounds.at(-1);
 const podium=finalStandings(s,now);
 return {
  code:s.code,title:s.title,status:s.status,
  players:s.players.map(({id,name})=>({id,name})),
  ready:s.players.filter(p=>p.status==='ready').length,
  format:pointsMode(s.mode)?pointsLabel(s.mode)+' · '+rulesLabel(s):undefined,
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

export function podiumGroups(entries:Podium['entries']){
 // Respect competition ranks (1, 1, 3 or 1, 2, 2, 4). Don't invent medals.
 return [3,2,1].map(rank=>({rank,players:entries.filter(e=>e.rank===rank)})).filter(group=>group.players.length);
}

// Allow the display's three-second poll to catch the opening before bronze.
export function revealTime(index:number){return 4700+index*3200;}

export function winningTeam(match:Pick<Match,'status'|'score'>){
 const {status,score}=match;
 if(!score||!['confirmed','pending'].includes(status)||score[0]===score[1])return null;
 return score[0]>score[1]?0:1;
}

export function resultLabel(match:Pick<Match,'status'|'score'>){
 if(match.status==='confirmed'&&match.score&&match.score[0]===match.score[1])return 'Draw';
 return {playing:'In play',scheduled:'Scheduled',confirmed:'Final',pending:'Saved',void:'Voided',completed:'Played',disputed:'Review'}[match.status];
}
