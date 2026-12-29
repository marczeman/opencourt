import {pointsMode} from './engine/points';
import type {View} from './engine/types';

export function summaryRows(view:View):(string|number)[][]{
 const name=(id:string)=>view.players.find(p=>p.id===id)?.name??'Player';
 const estimates=view.isHost&&!pointsMode(view.mode);
 const records=view.isHost||view.leaderboardFields?.record!==false;
 return [
  ...(view.leaderboard?[
   ['Rank','Player',...(view.leaderboard.points?['Total points','Match points','Rest points']:[]),'Confirmed games',...(records?['Wins','Losses','Draws']:[]),'Win percentage','Average point difference'],
   ...view.leaderboard.entries.map(row=>[row.rank,name(row.playerId),...(row.totalPoints!==undefined?[row.totalPoints,row.pointsFor,row.restCredit??0]:[]),row.games,...(records?[row.wins??'',row.losses??'',row.draws??'']:[]),row.winPercentage.toFixed(2),row.averagePointDifference.toFixed(2)]),[]
  ]:[]),
  ['Player','Games allocated','Rests','Eligible rounds',...(estimates?['Starting estimate','Current estimate']:[]),'Status'],
  ...view.players.map(p=>[p.name,p.played,p.rested,p.eligible,...(estimates?[p.initialSkill!.toFixed(2),p.skill!.toFixed(2)]:[]),p.status]),[],
  ['Round','Court','Team A','Team B','Score A','Score B','Status'],
  ...view.rounds.flatMap(r=>r.matches.map(m=>[r.number,m.court,m.teams[0].map(name).join(' / '),m.teams[1].map(name).join(' / '),m.score?.[0]??'',m.score?.[1]??'',m.status]))
 ];
}
