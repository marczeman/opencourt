import test from 'node:test';
import assert from 'node:assert/strict';
import {applyAction,makePlayer,publicView,playOptions} from '../src/engine/session';
import {fit,optimise,predictionModel} from '../src/engine/balanced';
import {refreshPlan} from '../src/engine/plan';
import type {Session} from '../src/engine/types';

function fixture(n=15):Session{
 return {mode:'balanced',title:'Club',status:'lobby',host:'h',code:'ABC234',recoveryHash:'',scoring:'15',courts:3,totalRounds:12,recordScores:true,seed:'fixture',rounds:[],players:Array.from({length:n},(_,i)=>({...makePlayer('P'+i,2+i%5*.5,1,1),id:String(i)})),audit:[],createdAt:1};
}
test('neutral baselines, ridge shrinkage and corrected results',()=>{
 const s=fixture(4);s.players.forEach(p=>p.unseeded=true);
 assert.deepEqual(fit(s),[0,0,0,0]);
 assert.ok(predictionModel([4,0,0,0]).base[0]>.7);
 s.rounds=[{number:1,startedAt:2,eligible:[],resting:[],matches:[{id:'x',version:1,court:1,teams:[['0','1'],['2','3']],score:[15,7],status:'confirmed'}]}];
 fit(s,{ridge:4}).forEach((v,i)=>assert.ok(Math.abs(v-(i<2?1:-1))<1e-8));
 s.rounds[0].matches[0].score=[7,15];assert.ok(fit(s)[0]<0);
 s.rounds[0].matches[0].status='pending';assert.equal(fit(s)[0],0);
});
test('fixed seed, early interruption and no skill-based byes',()=>{
 const s=fixture(),a=optimise(s,1,{iterations:500});
 assert.deepEqual(a,optimise(s,1,{iterations:500}));
 s.players.forEach(p=>p.initialSkill=3);
 const b=optimise(s,1,{ms:0});
 assert.deepEqual(a.rounds.map(r=>r.resting),b.rounds.map(r=>r.resting));
 assert.throws(()=>playOptions({type:'settings',mode:'balanced',recordScores:false}),/requires/);
});
for(const n of [14,15])test(n+' players: rolling plans preserve all prefixes and protect diagnostics',()=>{
 let s=fixture(n);refreshPlan(s,1);
 for(let r=1;r<=12;r++){
  const old=structuredClone(s.rounds);
  s=applyAction(s,'h',{type:'round'},r*100);
  assert.deepEqual(s.rounds.slice(0,-1),old);
  const round=s.rounds.at(-1)!;
  const ids=round.matches.flatMap(m=>m.teams.flat());
  assert.equal(ids.length,12);assert.equal(new Set([...ids,...round.resting]).size,n);
  const games=s.players.map(p=>p.played);
  assert.ok(Math.max(...games)-Math.min(...games)<=1);
  assert.ok(s.players.every(p=>p.consecutiveRests<=1));
  const guest=publicView(s,'guest',r);
  assert.deepEqual(guest.upcomingRounds,[]);assert.equal(guest.balance,undefined);
  assert.equal(guest.analysis,undefined);assert.equal(guest.players[0].skill,undefined);
  assert.equal(publicView(s,'h',r).analysis!.length,n);
  for(const m of round.matches)s=applyAction(s,'h',{type:'override',matchId:m.id,matchVersion:1,score:[15,9],note:'Recorded'});
 }
 assert.equal(applyAction(s,'h',{type:'end'}).status,'ended');
});
test('availability changes rebuild only unplayed allocations',()=>{
 let s=applyAction(fixture(),'h',{type:'round'},100);
 const initial=s.rounds[0];
 s=applyAction(s,'h',{type:'availability',playerId:'2',status:'break'},110);
 s=applyAction(s,'h',{type:'addPlayer',name:'Late',skill:3},120);
 assert.deepEqual(s.rounds[0],initial);
 assert.ok(s.upcomingRounds!.every(r=>!r.eligible.includes('2')&&r.eligible.includes(s.players.at(-1)!.id)));
});
