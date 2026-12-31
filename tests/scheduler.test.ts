import test from 'node:test';
import assert from 'node:assert/strict';
import {schedule,recalculateSkills} from '../src/engine/scheduler';
import {makePlayer,applyAction,validateScore} from '../src/engine/session';
import type {Player,Round,Session} from '../src/engine/types';
function roster(n:number){return Array.from({length:n},(_,i)=>({...makePlayer(`Player ${i}`,1+(i%11)*.5,1,1000),id:`p${i}`}));}
function invariants(players:Player[],r:Round,courts:number){const ids=r.matches.flatMap(m=>m.teams.flat());const ready=players.filter(p=>p.status==='ready');assert.equal(new Set(ids).size,ids.length);assert.equal(ids.length,Math.min(courts,Math.floor(ready.length/4))*4);assert.ok(r.matches.length<=courts);assert.ok(ids.every(id=>ready.some(p=>p.id===id)));assert.equal(r.resting.length+ids.length,ready.length);assert.ok(r.resting.every(id=>!ids.includes(id)));for(const m of r.matches)assert.deepEqual(m.teams.map(t=>t.length),[2,2]);}
test('4–40 players × 1–8 courts × 30 rounds: capacity, eligibility, uniqueness and optimal fixed-roster fairness',()=>{
 for(let n=4;n<=40;n++)for(let c=1;c<=8;c++){const players=roster(n),rounds:Round[]=[];for(let i=0;i<30;i++){const r=schedule(players,c,rounds,`case-${n}-${c}`,1000+i*60000);invariants(players,r,c);rounds.push(r);const counts=players.map(p=>p.played);assert.ok(Math.max(...counts)-Math.min(...counts)<=1,`${n} players, ${c} courts, round ${i}`);assert.ok(players.every(p=>p.played+p.rested===p.eligible));if(Math.min(c*4,Math.floor(n/4)*4)>=n/2)assert.ok(players.every(p=>p.consecutiveRests<=1));}}
});
test('Auto Skill Match uses Jumble draws through round N and switches on N+1 without resetting rests',()=>{
 const players=roster(13),history:Round[]=[];
 for(let n=1;n<=8;n++){
  const reference=schedule(structuredClone(players),3,history,'mix',n,n<=3?'jumble':'auto_skill');
  const actual=schedule(players,3,history,'mix',n,'auto_skill',9,3);
  assert.deepEqual(actual.matches,reference.matches);
  assert.deepEqual(actual.resting,reference.resting);
  assert.equal(actual.ratingModel,'responsive');
  invariants(players,actual,3);
  history.push(actual);
 }
 assert.equal(new Set(history.flatMap(r=>r.resting)).size,8);
});
test('seeded scheduling is deterministic and selection cannot be changed by skill',()=>{
 const players=roster(19),copy=structuredClone(players),different=structuredClone(players);different.forEach((p,i)=>{p.skill=i%2?1:6;});
 const a=schedule(players,3,[],'repeatable',1000),b=schedule(copy,3,[],'repeatable',1000),c=schedule(different,3,[],'repeatable',1000);assert.deepEqual(a,b);assert.deepEqual(new Set(a.matches.flatMap(m=>m.teams.flat())),new Set(c.matches.flatMap(m=>m.teams.flat())));
});
test('court groups match skill and teams have minimum possible imbalance',()=>{
 const players=roster(20),r=schedule(players,5,[],'skills',1000),byId=new Map(players.map(p=>[p.id,p]));const ranges=r.matches.map(m=>{const q=m.teams.flat().map(id=>byId.get(id)!.skill).sort((a,b)=>a-b);const actual=Math.abs(m.teams[0].reduce((s,id)=>s+byId.get(id)!.skill,0)-m.teams[1].reduce((s,id)=>s+byId.get(id)!.skill,0));const optimum=Math.min(Math.abs(q[0]+q[1]-q[2]-q[3]),Math.abs(q[0]+q[2]-q[1]-q[3]),Math.abs(q[0]+q[3]-q[1]-q[2]));assert.ok(Math.abs(actual-optimum)<1e-9);return[q[0],q[3]];});for(let i=1;i<ranges.length;i++)assert.ok(ranges[i-1][1]<=ranges[i][0]);
});
test('late arrivals, temporary breaks, departures and changing courts count only eligible opportunities',()=>{
 const players=roster(18),rounds:Round[]=[];let late:Player|undefined;
 for(let i=0;i<60;i++){
  if(i===10){late={...makePlayer('Late',4,11,1000+i*60000),id:'late'};players.push(late);}
  if(i===15){players[0].status='break';players[1].status='left';}
  if(i===25){players[0].status='ready';players[0].waitingSince=1000+i*60000;players[0].consecutiveRests=0;}
  const before=structuredClone(players),courts=1+i%4,r=schedule(players,courts,rounds,'changing',1000+i*60000);invariants(players,r,courts);rounds.push(r);
  for(let j=0;j<players.length;j++){if(before[j].status!=='ready'){assert.equal(players[j].eligible,before[j].eligible);assert.equal(players[j].credit,before[j].credit);}else assert.equal(players[j].eligible,before[j].eligible+1);}
  assert.ok(players.every(p=>p.played+p.rested===p.eligible));
 }
 assert.equal(late!.eligible,50);assert.equal(players[0].eligible,50);assert.equal(players[1].eligible,15);assert.ok(late!.played<players[2].played+3,'late arrivals do not catch up to lifetime games');
});
test('equal-skill partners rotate when fairness and balance are tied',()=>{
 const players=roster(4);players.forEach(p=>p.skill=3);const rounds:Round[]=[];for(let i=0;i<3;i++)rounds.push(schedule(players,1,rounds,'pairing',1000+i));const partnerSet=new Set(rounds.map(r=>r.matches[0].teams.find(t=>t.includes('p0'))!.find(id=>id!=='p0')));assert.equal(partnerSet.size,3);
});
test('fewer than four ready players cannot start; scoring validates completed games',()=>{
 assert.throws(()=>schedule(roster(3),2,[],'seed',1000));
 for(const format of ['11','15','21'] as const){
  const target=Number(format);
  for(const score of [[target,target-1],[target-1,target],[target,0],[target+1,target],[target+2,target-3]])assert.deepEqual(validateScore(score,format),score);
  for(const score of [[target,target],[target+1,target+1],[target-1,target-2],[-1,target],[target,.5],[100,0]])assert.throws(()=>validateScore(score,format));
 }
 assert.deepEqual(validateScore([8,8],'timed'),[8,8]);
});
test('Auto Skill Match changes are responsive, confirmed-only and corrections replay without double application',()=>{
 const players=roster(4);players.forEach(p=>{p.skill=3;p.initialSkill=3;});const r=schedule(players,1,[],'elo',1000);r.matches[0].score=[11,5];r.matches[0].status='pending';recalculateSkills(players,[r]);assert.ok(players.every(p=>p.skill===3));r.matches[0].status='confirmed';recalculateSkills(players,[r]);const first=players.map(p=>p.skill);assert.ok(first.every(s=>Math.abs(s-3)>.08&&Math.abs(s-3)<=.12));recalculateSkills(players,[r]);assert.deepEqual(players.map(p=>p.skill),first);r.matches[0].score=[5,11];recalculateSkills(players,[r]);assert.deepEqual(players.map(p=>Number(p.skill.toFixed(6))),first.map(s=>Number((6-s).toFixed(6))));
});
test('settings do not change the scoring rule for an existing round',()=>{
 const s:Session={code:'ABC234',title:'Test',host:'host',recoveryHash:'',courts:1,scoring:'11',seed:'test',status:'lobby',createdAt:1000,players:roster(4),rounds:[],audit:[]};const started=applyAction(s,'host',{type:'round'},1000);const changed=applyAction(started,'host',{type:'settings',courts:2,scoring:'21',title:'Test'},1000);assert.equal(changed.rounds[0].scoring,'11');const result=applyAction(changed,'host',{type:'override',matchId:'r1c1',matchVersion:1,score:[11,5],note:'Recorded courtside'},1000);assert.equal(result.rounds[0].matches[0].status,'confirmed');
});

test('early Auto Skill Match updates reflect margin, taper with experience and preserve legacy scores',()=>{
 const players=roster(4);
 players.forEach(p=>{p.skill=3;p.initialSkill=3;});
 const r=schedule(players,1,[],'quick',1000),m=r.matches[0];
 const winner=players.find(p=>p.id===m.teams[0][0])!;
 m.status='confirmed';m.score=[15,14];
 recalculateSkills(players,[r]);
 const close=winner.skill;
 m.score=[15,0];recalculateSkills(players,[r]);
 assert.ok(winner.skill>close&&close>3.08);
 assert.equal(winner.skill,3.12);
 const draw=structuredClone(r);draw.matches[0].score=[0,0];
 recalculateSkills(players,[...Array(10).fill(draw),r]);
 assert.ok(winner.skill<close&&winner.skill>3.04);
 delete r.ratingModel;recalculateSkills(players,[r]);
 assert.equal(winner.skill,3.04);
});
