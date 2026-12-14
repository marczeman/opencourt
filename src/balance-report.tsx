import type {View} from './engine/types';

const percent=(x:number)=>(100*x).toFixed(1)+'%';
export function BalanceReport({view:v}:{view:View}){
 if(!v.isHost||!v.analysis)return null;
 const forecast=v.balance?.predictions.at(-1),round=v.rounds.at(-1);
 return <details className="panel algorithm">
  <summary>Balanced Jumble · organiser insights</summary>
  <p>These estimates help plan matches. They never decide rankings. Strength is a point contribution relative to the group. The roster shows the same estimate on a scale centred on 3.0.</p>
  <p>Random is the predicted win rate with random teams. Scheduled uses actual assignments so far, including the current round. The gap is in percentage points.</p>
  <div className="table-scroll"><table><thead><tr>{['Player','Played','Rests','Strength','Partners','Opponents','Partner repeats','Avg partner','Avg opponent','Random','Scheduled','Gap'].map(h=><th key={h}>{h}</th>)}</tr></thead>
  <tbody>{v.analysis.map((a,i)=>{
   const p=v.players[i];
   return <tr key={p.id}><th>{p.name}</th><td>{p.played}</td><td>{p.rested}</td><td>{a.strength.toFixed(2)}</td>
    <td>{a.uniquePartners}</td><td>{a.uniqueOpponents}</td><td>{a.repeats}</td>
    <td>{a.games?a.partner.toFixed(2):'—'}</td><td>{a.games?a.opponent.toFixed(2):'—'}</td>
    <td>{v.players.length>=4?percent(a.baseline):'—'}</td><td>{a.games?percent(a.scheduled):'—'}</td>
    <td>{a.games?((a.scheduled-a.baseline)*100).toFixed(1):'—'}</td></tr>;
  })}</tbody></table></div>
  {forecast&&round&&<><h3>Round {round.number} · pre-game estimates</h3>{forecast.map((p,i)=><div key={i}>Court {i+1} · Team A {percent(p)} · Team B {percent(1-p)}</div>)}</>}
  {v.preview?.length&&<details><summary>Provisional next round</summary><p>Private projection from the last plan. New scores or attendance changes can change these pairings.</p>
   {v.preview.map(m=><div key={m.court}><strong>Court {m.court}</strong>{m.teams.map((team,i)=><div key={i}>{team.map(id=>v.players.find(p=>p.id===id)?.name).join(' & ')} · {percent(i?1-m.chance:m.chance)}</div>)}</div>)}</details>}
  {v.balance?.penalties&&<details><summary>Last plan penalties</summary>{Object.entries(v.balance.penalties).map(([k,v])=><div key={k}>{k} · {v.toFixed(3)}</div>)}</details>}
 </details>;
}
