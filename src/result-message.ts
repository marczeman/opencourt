import {publicStandings} from './engine/leaderboard';
import type {View} from './engine/types';

const medals=['🥇','🥈','🥉'];
export function resultMessage(view:View,origin:string,announce=false){
 const board=view.leaderboard;
 const entries=board?.entries??[];
 // Hosts see the whole board in the app. Default to the same rows as the players.
 const visible=view.isHost?publicStandings(view,entries)?.entries??[]:entries;
 const podium=entries.filter(row=>row.rank<=3);
 const restricted=view.isHost&&podium.some(row=>!visible.includes(row));
 const rows=restricted&&!announce?visible.filter(row=>row.rank<=3):podium;
 const names=new Map(view.players.map(p=>[p.id,p.name]));
 const games=view.rounds.flatMap(r=>r.matches).filter(m=>m.status==='confirmed'||m.status==='completed').length;
 const count=(n:number,label:string)=>n+' '+label+(n===1?'':'s');
 const lines=['🏓 *'+view.title+'*',count(view.rounds.length,'round')+' · '+count(games,'game')];
 if(rows.length){
  const method=board?.points?'total points':board?.ranking==='strength'?'estimated strength':'win percentage';
  lines.push('','🏆 *Final standings* · '+method);
  for(const row of rows){
   const stat=board?.points?' · '+row.totalPoints+' pts':board?.ranking==='strength'?'':' · '+Number(row.winPercentage.toFixed(1))+'% wins';
   lines.push(medals[row.rank-1]+' '+names.get(row.playerId)+stat);
  }
 }
 // Construct the link from the public code only. Never forward the current URL or its fragment.
 const url=new URL('/',origin);
 url.searchParams.set('session',view.code);
 url.searchParams.set('tab','results');
 lines.push('','View the results on Open Court',url.href);
 return {restricted,text:lines.join('\n')};
}
