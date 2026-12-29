import {resultLabel} from './engine/display';
import type {View, ViewPlayer} from './engine/types';

export function PlayerSummary({view,player}:{view:Pick<View,'players'|'rounds'|'leaderboard'|'isHost'>;player:ViewPlayer}){
 const names=new Map(view.players.map(p=>[p.id,p.name]));
 const name=(id:string)=>names.get(id)??'Unknown player';
 const partners=new Map<string,number>();
 const games=view.rounds.flatMap(round=>{
  const match=round.matches.find(m=>m.teams.some(team=>team.includes(player.id)));
  if(!match)return [];
  const side=match.teams[0].includes(player.id)?0:1;
  const partner=match.teams[side].find(id=>id!==player.id)!;
  if(match.status!=='void')partners.set(partner,(partners.get(partner)??0)+1);
  const score=match.score&&match.status!=='void'?[match.score[side],match.score[1-side]]:null;
  const final=match.status==='confirmed'&&score;
  const result=final?(final[0]===final[1]?'Draw':final[0]>final[1]?'Win':'Loss'):resultLabel(match);
  return [{round:round.number,court:match.court,partner,opponents:match.teams[1-side],score,result}];
 }).reverse();
 const record=view.leaderboard?.entries.find(row=>row.playerId===player.id);
 const showRecord=view.isHost||record?.wins!==undefined;
 const totals=['Win','Loss','Draw'].map(label=>games.filter(g=>g.result===label).length);
 return <section className="player-history" aria-label="Game summary">
  <div className="ph-totals">
   <span><b>{player.played}</b> played</span><span><b>{player.rested}</b> rested</span>
   {showRecord&&totals.some(Boolean)&&<span><b>{totals[0]}W · {totals[1]}L{totals[2]>0&&' · '+totals[2]+'D'}</b> confirmed</span>}
  </div>
  {record?.totalPoints!==undefined&&<p><strong>{record.totalPoints} points</strong> {record.pointsFor} from games · {record.restCredit} from rests</p>}
  {partners.size>0&&<p><strong>Partners ({partners.size})</strong> {Array.from(partners,([id,n])=>name(id)+(n>1?' ×'+n:'')).join(', ')}</p>}
  {!games.length?<p>No games yet. Games will appear here as rounds start.</p>:
   <ol>{games.map(g=><li key={g.round}>
    <div><small>Round {g.round} · Court {g.court}</small>
     <strong>With {name(g.partner)}</strong>vs {g.opponents.map(name).join(' & ')}</div>
    <div className="ph-result" data-result={g.result}>
     {g.score&&<strong aria-label={player.name+'’s team '+g.score[0]+', opponents '+g.score[1]}>{g.score.join('–')}</strong>}
     <span>{g.result}</span>
    </div>
   </li>)}</ol>}
 </section>;
}
