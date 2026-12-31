import {pointTotals} from './points';
import type {Player,Round,Match,PlayMode} from './types';
export function random(seed:string){let h=2166136261;for(const c of seed)h=Math.imul(h^c.charCodeAt(0),16777619);return()=>{h+=0x6D2B79F5;let t=Math.imul(h^(h>>>15),1|h);t^=t+Math.imul(t^(t>>>7),61|t);return((t^(t>>>14))>>>0)/4294967296;};}
const pair=(a:string,b:string)=>[a,b].sort().join('|');
// Selection is finished before skill or pairing optimisation: quality never buys court time.
export function schedule(players:Player[],courts:number,history:Round[],seed:string,now:number,mode:PlayMode='auto_skill',restPoints=9,mixedRounds=0):Round {
 const ready=players.filter(p=>p.status==='ready');
 const capacity=Math.min(Math.floor(ready.length/4),courts)*4;
 if(capacity<4)throw new Error('At least four ready players are needed to start a round.');
 const number=history.length+1,rng=random(`${seed}:${number}`);
 const tie=new Map(ready.map(p=>[p.id,rng()]));
 const ordered=[...ready].sort((a,b)=>Math.round((b.credit-a.credit)*1e9)||b.consecutiveRests-a.consecutiveRests||a.lastPlayed-b.lastPlayed||a.waitingSince-b.waitingSince||tie.get(a.id)!-tie.get(b.id)!);
 const selected=ordered.slice(0,capacity);
 if(mode==='mexicano'){
  const totals=pointTotals(history,restPoints);
  const points=(id:string)=>totals.get(id)?.totalPoints??0;
  selected.sort((a,b)=>points(b.id)-points(a.id)||tie.get(a.id)!-tie.get(b.id)!);
 }
 if(mode==='balanced'||mode==='mexicano'){
  const matches:Match[]=[];
  for(let i=0;i<capacity;i+=4){
   const q=selected.slice(i,i+4).map(p=>p.id);
   matches.push({id:'r'+number+'c'+(i/4+1),court:i/4+1,teams:mode==='mexicano'?[[q[0],q[2]],[q[1],q[3]]]:[q.slice(0,2),q.slice(2)],version:1,status:mode==='mexicano'?'playing':'scheduled'});
  }
  const round={number,startedAt:now,matches,resting:ordered.slice(capacity).map(p=>p.id),eligible:ready.map(p=>p.id)};
  allocateRound(players,round,now);return round;
 }
 const partners=new Map<string,number>(),opponents=new Map<string,number>();
 for(const r of history)for(const m of r.matches){for(const t of m.teams){const key=pair(t[0],t[1]);partners.set(key,(partners.get(key)||0)+1);}for(const a of m.teams[0])for(const b of m.teams[1]){const key=pair(a,b);opponents.set(key,(opponents.get(key)||0)+1);}}
 // In one skill dimension, adjacent sorted groups minimise total within-group squared spread.
 selected.sort((a,b)=>a.skill-b.skill||tie.get(a.id)!-tie.get(b.id)!);
 const rotation=mode==='americano'&&selected.length===ready.length&&history.every(r=>r.eligible.length===ready.length&&ready.every(p=>r.eligible.includes(p.id))&&!r.resting.length);
 // Mixed openings use the Jumble draw, but keep Auto Skill Match ratings from game one.
 const mixed=mode==='jumble'||mode==='americano'||(mode==='auto_skill'&&number<=mixedRounds);
 const matches:Match[]=rotation?americanoRotation(ready,seed,number,opponents):mixed?mixPlayers(selected,partners,opponents,rng,number):[];
 for(let i=0;!mixed&&i<selected.length;i+=4){
  const q=selected.slice(i,i+4);
  const options=[[[0,1],[2,3]],[[0,2],[1,3]],[[0,3],[1,2]]].map(indices=>{
   const teams=indices.map(t=>t.map(j=>q[j])) as [Player[],Player[]];
   const imbalance=Math.abs(teams[0][0].skill+teams[0][1].skill-teams[1][0].skill-teams[1][1].skill);
   const repeats=teams.reduce((s,t)=>s+(partners.get(pair(t[0].id,t[1].id))||0)*2,0)+teams[0].reduce((s,a)=>s+teams[1].reduce((v,b)=>v+(opponents.get(pair(a.id,b.id))||0),0),0);
   return{teams,imbalance,repeats,tie:rng()};
  }).sort((a,b)=>Math.round((a.imbalance-b.imbalance)*1e9)||a.repeats-b.repeats||a.tie-b.tie);
  matches.push({id:`r${number}c${matches.length+1}`,court:matches.length+1,teams:options[0].teams.map(t=>t.map(p=>p.id)) as [string[],string[]],status:'playing',version:1});
 }
 const round:Round={number,startedAt:now,matches,resting:ordered.slice(capacity).map(p=>p.id),eligible:ready.map(p=>p.id)};
 if(mode==='auto_skill')round.ratingModel='responsive';
 allocateRound(players,round,now);return round;
}

export function allocateRound(players:Player[],round:Round,now:number){
 const selected=new Set(round.matches.flatMap(m=>m.teams.flat())),eligible=new Set(round.eligible);
 for(const p of players)if(eligible.has(p.id)){p.eligible++;p.credit+=selected.size/eligible.size;if(selected.has(p.id)){p.played++;p.credit--;p.consecutiveRests=0;p.lastPlayed=round.number;p.waitingSince=now;}else{p.rested++;p.consecutiveRests++;}}
}

// Circle rotation guarantees every partnership once per cycle with a full set of courts.
function americanoRotation(ready:Player[],seed:string,number:number,opponents:Map<string,number>):Match[]{
 const rng=random(seed+':partners');
 const ids=ready.map(p=>({id:p.id,tie:rng()})).sort((a,b)=>a.tie-b.tie).map(p=>p.id);
 const anchor=ids.pop()!,offset=(number-1)%ids.length;
 const ring=[anchor,...ids.slice(offset),...ids.slice(0,offset)];
 const pairs=ring.slice(0,ring.length/2).map((id,i)=>[id,ring[ring.length-1-i]]);
 const matches:Match[]=[];
 while(pairs.length){
  const a=pairs.shift()!;
  const repeats=(b:string[])=>a.reduce((n,x)=>n+b.reduce((sum,y)=>sum+(opponents.get(pair(x,y))??0),0),0);
  pairs.sort((b,c)=>repeats(b)-repeats(c));
  const court=matches.length+1;
  matches.push({id:'r'+number+'c'+court,court,teams:[a,pairs.shift()!],status:'playing',version:1});
 }
 return matches;
}

function mixPlayers(players:Player[],partners:Map<string,number>,opponents:Map<string,number>,rng:()=>number,number:number):Match[]{
 // Start from seeded IDs, never skill order. Court-time selection is already fixed.
 const ids=players.map(p=>p.id).sort(),patterns=[[[0,1],[2,3]],[[0,2],[1,3]],[[0,3],[1,2]]];
 let best:{teams:[string[],string[]][];partners:number;opponents:number}|undefined;
 for(let attempt=0;attempt<64;attempt++){
  const shuffled=[...ids];for(let i=shuffled.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]];}
  const candidate={teams:[] as [string[],string[]][],partners:0,opponents:0};
  for(let i=0;i<shuffled.length;i+=4){const q=shuffled.slice(i,i+4);
   const options=patterns.map(pattern=>{const teams=pattern.map(t=>t.map(j=>q[j])) as [string[],string[]];return{teams,partners:teams.reduce((sum,t)=>sum+(partners.get(pair(t[0],t[1]))||0),0),opponents:teams[0].reduce((sum,a)=>sum+teams[1].reduce((v,b)=>v+(opponents.get(pair(a,b))||0),0),0),tie:rng()};}).sort((a,b)=>a.partners-b.partners||a.opponents-b.opponents||a.tie-b.tie);
   candidate.teams.push(options[0].teams);candidate.partners+=options[0].partners;candidate.opponents+=options[0].opponents;
  }
  if(!best||candidate.partners<best.partners||candidate.partners===best.partners&&candidate.opponents<best.opponents)best=candidate;
  if(best.partners===0&&best.opponents===0)break;
 }
 return best!.teams.map((teams,i)=>({id:`r${number}c${i+1}`,court:i+1,teams,status:'playing',version:1}));
}
// Replay confirmed results chronologically, so corrections never apply an adjustment twice.
export function recalculateSkills(players:Player[],rounds:Round[]){
 const map=new Map(players.map(p=>[p.id,p]));for(const p of players)p.skill=p.initialSkill;
 const games=new Map<string,number>();
 for(const r of rounds)for(const m of r.matches){if(m.status!=='confirmed'||!m.score)continue;
 const avg=(t:string[])=>t.reduce((n,id)=>n+map.get(id)!.skill,0)/2;
 // Keep the original formula for saved rounds and ordinary Jumble.
 const responsive=r.ratingModel==='responsive';
 const expected=1/(1+10**((avg(m.teams[1])-avg(m.teams[0]))/(responsive?0.9:1.5)));
 const actual=m.score[0]===m.score[1]?0.5:m.score[0]>m.score[1]?1:0;
 // One shared step keeps both teams' changes symmetric. Taper as evidence accumulates.
 const ids=m.teams.flat();
 const experience=ids.reduce((sum,id)=>sum+(games.get(id)??0),0)/ids.length;
 const margin=Math.abs(m.score[0]-m.score[1])/Math.max(1,...m.score);
 const step=responsive?(0.20-0.08*Math.min(1,experience/10))*(0.8+0.4*margin):0.08;
 const delta=step*(actual-expected);
 for(const id of ids)games.set(id,(games.get(id)??0)+1);
 m.teams.forEach((t,i)=>t.forEach(id=>{const p=map.get(id)!;p.skill=Math.max(1,Math.min(6,p.skill+(i===0?delta:-delta)));}));
 }
}
