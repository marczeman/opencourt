import type {Player,Round,Match} from './types';
export function random(seed:string){let h=2166136261;for(const c of seed)h=Math.imul(h^c.charCodeAt(0),16777619);return()=>{h+=0x6D2B79F5;let t=Math.imul(h^(h>>>15),1|h);t^=t+Math.imul(t^(t>>>7),61|t);return((t^(t>>>14))>>>0)/4294967296;};}
const pair=(a:string,b:string)=>[a,b].sort().join('|');
// Selection is finished before skill or pairing optimisation: quality never buys court time.
export function schedule(players:Player[],courts:number,history:Round[],seed:string,now:number):Round {
 const ready=players.filter(p=>p.status==='ready');
 const capacity=Math.min(Math.floor(ready.length/4),courts)*4;
 if(capacity<4)throw new Error('At least four ready players are needed to start a round.');
 const number=history.length+1,rng=random(`${seed}:${number}`);
 const tie=new Map(ready.map(p=>[p.id,rng()]));
 const ordered=[...ready].sort((a,b)=>Math.round((b.credit-a.credit)*1e9)||b.consecutiveRests-a.consecutiveRests||a.lastPlayed-b.lastPlayed||a.waitingSince-b.waitingSince||tie.get(a.id)!-tie.get(b.id)!);
 const selected=ordered.slice(0,capacity),selectedIds=new Set(selected.map(p=>p.id));
 const partners=new Map<string,number>(),opponents=new Map<string,number>();
 for(const r of history)for(const m of r.matches){for(const t of m.teams){const key=pair(t[0],t[1]);partners.set(key,(partners.get(key)||0)+1);}for(const a of m.teams[0])for(const b of m.teams[1]){const key=pair(a,b);opponents.set(key,(opponents.get(key)||0)+1);}}
 // In one skill dimension, adjacent sorted groups minimise total within-group squared spread.
 selected.sort((a,b)=>a.skill-b.skill||tie.get(a.id)!-tie.get(b.id)!);
 const matches:Match[]=[];
 for(let i=0;i<selected.length;i+=4){
  const q=selected.slice(i,i+4);
  const options=[[[0,1],[2,3]],[[0,2],[1,3]],[[0,3],[1,2]]].map(indices=>{
   const teams=indices.map(t=>t.map(j=>q[j])) as [Player[],Player[]];
   const imbalance=Math.abs(teams[0][0].skill+teams[0][1].skill-teams[1][0].skill-teams[1][1].skill);
   const repeats=teams.reduce((s,t)=>s+(partners.get(pair(t[0].id,t[1].id))||0)*2,0)+teams[0].reduce((s,a)=>s+teams[1].reduce((v,b)=>v+(opponents.get(pair(a.id,b.id))||0),0),0);
   return{teams,imbalance,repeats,tie:rng()};
  }).sort((a,b)=>Math.round((a.imbalance-b.imbalance)*1e9)||a.repeats-b.repeats||a.tie-b.tie);
  matches.push({id:`r${number}c${matches.length+1}`,court:matches.length+1,teams:options[0].teams.map(t=>t.map(p=>p.id)) as [string[],string[]],status:'playing',version:1});
 }
 for(const p of ready){p.eligible++;p.credit+=capacity/ready.length;if(selectedIds.has(p.id)){p.played++;p.credit--;p.consecutiveRests=0;p.lastPlayed=number;p.waitingSince=now;}else{p.rested++;p.consecutiveRests++;}}
 return{number,startedAt:now,matches,resting:ordered.slice(capacity).map(p=>p.id),eligible:ready.map(p=>p.id)};
}
// Replay confirmed results chronologically, so corrections never apply an adjustment twice.
export function recalculateSkills(players:Player[],rounds:Round[]){
 const map=new Map(players.map(p=>[p.id,p]));for(const p of players)p.skill=p.initialSkill;
 for(const r of rounds)for(const m of r.matches){if(m.status!=='confirmed'||!m.score)continue;
 const avg=(t:string[])=>t.reduce((n,id)=>n+map.get(id)!.skill,0)/2;
 const expected=1/(1+10**((avg(m.teams[1])-avg(m.teams[0]))/1.5));
 const actual=m.score[0]===m.score[1]?0.5:m.score[0]>m.score[1]?1:0;
 const delta=0.08*(actual-expected);
 m.teams.forEach((t,i)=>t.forEach(id=>{const p=map.get(id)!;p.skill=Math.max(1,Math.min(6,p.skill+(i===0?delta:-delta)));}));
 }
}
