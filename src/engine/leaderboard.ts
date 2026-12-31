import {pointsMode,pointTotals} from './points';
import {fit} from './balanced';
import type {LeaderboardEntry,LeaderboardView,Session} from './types';

// Ranking criteria: wins / games, then point difference / games.
// Compare integer cross-products so rounding on screen never decides a rank.
function compare(a:LeaderboardEntry,b:LeaderboardEntry){
 return b.wins*a.games-a.wins*b.games ||
  (b.pointsFor-b.pointsAgainst)*a.games-(a.pointsFor-a.pointsAgainst)*b.games;
}

export function calculateLeaderboard(session:Pick<Session,'players'|'rounds'|'ranking'|'mode'|'restPoints'>):LeaderboardEntry[]{
 const totals=pointsMode(session.mode)?pointTotals(session.rounds,session.restPoints):null;
 const stats=new Map<string,LeaderboardEntry>(session.players.map(p=>[p.id,{playerId:p.id,rank:0,games:0,wins:0,losses:0,draws:0,pointsFor:0,pointsAgainst:0,winPercentage:0,averagePointDifference:0}]));
 for(const round of session.rounds)for(const match of round.matches){
  if(match.status!=='confirmed'||!match.score)continue;
  const score=match.score;
  match.teams.forEach((team,i)=>team.forEach(id=>{
   const row=stats.get(id);if(!row)return;
   const own=score[i],other=score[1-i];
   row.games++;row.pointsFor+=own;row.pointsAgainst+=other;
   if(own>other)row.wins++;else if(own<other)row.losses++;else row.draws++;
  }));
 }
 if(totals)for(const [id,points] of totals){
  const row=stats.get(id);
  if(row)Object.assign(row,points);
 }
 const byStrength=session.mode==='auto_skill'&&session.ranking==='strength';
 const strength=new Map(session.players.map(p=>[p.id,Number(p.skill.toFixed(2))]));
 const order=(a:LeaderboardEntry,b:LeaderboardEntry)=>
  totals?(b.totalPoints??0)-(a.totalPoints??0):(byStrength?strength.get(b.playerId)!-strength.get(a.playerId)!:0)||compare(a,b);
 const names=new Map(session.players.map(p=>[p.id,p.name]));
 const rows=[...stats.values()].filter(r=>r.games>0||r.totalPoints!==undefined).sort((a,b)=>order(a,b)||names.get(a.playerId)!.localeCompare(names.get(b.playerId)!)||a.playerId.localeCompare(b.playerId));
 rows.forEach((row,i)=>{
  row.rank=i>0&&order(row,rows[i-1])===0?rows[i-1].rank:i+1;
  row.winPercentage=row.wins/Math.max(1,row.games)*100;
  row.averagePointDifference=(row.pointsFor-row.pointsAgainst)/Math.max(1,row.games);
 });
 return rows;
}

export function leaderboardView(session:Session,isHost:boolean):LeaderboardView|null{
 const board=rankedSubset(session,isHost);
 if(!board)return null;
 if(pointsMode(session.mode))board.points=true;
 if(session.mode==='auto_skill'&&session.ranking==='strength')board.ranking='strength';
 if(isHost||!board.entries.length)return board;
 const showEstimate=!board.points&&session.leaderboardFields?.strength===true;
 const contributions=showEstimate&&session.mode==='balanced'?fit(session):null;
 board.entries=board.entries.map(({wins,losses,draws,...row})=>{
  const i=session.players.findIndex(p=>p.id===row.playerId);
  return {...row,...(session.leaderboardFields?.record===false?{}:{wins,losses,draws}),
   ...(showEstimate&&i>=0?{estimate:Number((contributions?3+contributions[i]/4:session.players[i].skill).toFixed(2))}:{})};
 });
 return board;
}

function rankedSubset(session:Session,isHost:boolean):LeaderboardView|null{
 const visibility=session.leaderboardVisibility??'none';
 if(visibility==='off')return null;
 if(!isHost&&visibility==='none')return null;
 const all=calculateLeaderboard(session);
 return isHost?{entries:all,hasResults:all.length>0,cutoffTied:false}:publicStandings(session,all);
}

// Apply the same cutoff and tie rules to hosts' share previews and participant views.
export function publicStandings(session:Pick<Session,'leaderboardVisibility'|'leaderboardLimit'|'leaderboardFields'>,all:LeaderboardView['entries']):LeaderboardView|null{
 const visibility=session.leaderboardVisibility??'none';
 if(visibility==='off'||visibility==='none')return null;
 if(visibility==='full')return{entries:all,hasResults:all.length>0,cutoffTied:false};
 if(visibility==='full_blur'){
  // Send only visible rows and counts. Never identify a hidden player by their position.
  const counts=session.leaderboardFields?.blur??{top:3,bottom:3};
  let first=Math.min(counts.top,all.length),end=Math.max(0,all.length-counts.bottom);
  while(first>0&&first<all.length&&all[first-1].rank===all[first].rank)first++;
  while(end>0&&end<all.length&&all[end-1].rank===all[end].rank)end--;
  end=Math.max(first,end);
  return {entries:all.slice(first,end),blur:{top:first,bottom:all.length-end},hasResults:all.length>0,cutoffTied:false};
 }
 const limit=visibility==='top_n'?Math.min(session.leaderboardLimit??8,all.length):Math.ceil(all.length/2),groupEnds=new Map<number,number>();
 all.forEach((row,i)=>groupEnds.set(row.rank,i+1));
 // Never split a shared rank alphabetically or reveal rows beyond the host's limit.
 const entries=all.filter(row=>groupEnds.get(row.rank)!<=limit);
 return{entries,hasResults:all.length>0,cutoffTied:entries.length<limit};
}
