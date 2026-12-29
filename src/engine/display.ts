import {pointsMode,rulesLabel,pointsLabel} from './points';
import type {Session,Match} from './types';
import {leaderboardView} from './leaderboard';

// Project the same public fields even when the device belongs to a host.
export function displayView(s:Session){
 const round=s.rounds.at(-1);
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
  board:s.displayLeaderboard===false||s.recordScores===false?null:leaderboardView(s,false)
 };
}
export type DisplayView=ReturnType<typeof displayView>;

export function winningTeam(match:Pick<Match,'status'|'score'>){
 const {status,score}=match;
 if(!score||!['confirmed','pending'].includes(status)||score[0]===score[1])return null;
 return score[0]>score[1]?0:1;
}

export function resultLabel(match:Pick<Match,'status'|'score'>){
 if(match.status==='confirmed'&&match.score&&match.score[0]===match.score[1])return 'Draw';
 return {playing:'In play',scheduled:'Scheduled',confirmed:'Final',pending:'Saved',void:'Voided',completed:'Played',disputed:'Review'}[match.status];
}
