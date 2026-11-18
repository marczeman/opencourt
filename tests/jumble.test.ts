import test from 'node:test';
import assert from 'node:assert/strict';
import {makePlayer,applyAction,publicView,playOptions,normaliseSession} from '../src/engine/session';
import {refreshPlan} from '../src/engine/plan';
import type {Session} from '../src/engine/types';

function session(n=12,courts=2,totalRounds=8):Session{
 const s:Session={code:'JUM234',title:'Jumble',host:'host',recoveryHash:'secret',courts,scoring:'11',mode:'jumble',recordScores:false,leaderboardVisibility:'off',totalRounds,seed:'jumble-test',status:'lobby',createdAt:1000,audit:[],players:Array.from({length:n},(_,i)=>({...makePlayer('Player '+i,1+(i%11)*.5,1,1000,'actor'+i),id:'p'+i})),rounds:[]};
 refreshPlan(s,1000);return s;
}

test('Jumble plans 4–40 players and 1–8 courts with equitable time at every round prefix',()=>{
 for(let n=4;n<=40;n++)for(let courts=1;courts<=8;courts++){
  const s=session(n,courts,10),counts=new Map(s.players.map(p=>[p.id,0]));
  assert.ok(s.players.every(p=>p.played===0&&p.rested===0&&p.eligible===0),'planning cannot consume court time');
  for(const round of s.upcomingRounds!){
   const ids=round.matches.flatMap(m=>m.teams.flat());assert.equal(ids.length,Math.min(courts,Math.floor(n/4))*4);assert.equal(new Set(ids).size,ids.length);assert.ok(ids.every(id=>counts.has(id)));
   assert.equal(round.resting.length+ids.length,n);assert.ok(round.resting.every(id=>!ids.includes(id)));assert.ok(round.matches.every(m=>m.status==='scheduled'));
   ids.forEach(id=>counts.set(id,counts.get(id)!+1));const played=[...counts.values()];assert.ok(Math.max(...played)-Math.min(...played)<=1,`${n} players / ${courts} courts / round ${round.number}`);
  }
 }
});

test('Jumble is reproducible, ignores skill, and rotates every partner with four players',()=>{
 const a=session(16,4),b=structuredClone(a);b.players.forEach((p,i)=>{p.skill=i%2?6:1;});refreshPlan(b,1000);assert.deepEqual(b.upcomingRounds,a.upcomingRounds);
 const four=session(4,1,3),partners=new Set(four.upcomingRounds!.map(r=>r.matches[0].teams.find(t=>t.includes('p0'))!.find(id=>id!=='p0')));assert.equal(partners.size,3);
});

test('starting consumes exactly the published round; scores-off advances and ends without fabricated results',()=>{
 let s=session(9,2,2);const plan=structuredClone(s.upcomingRounds!);
 assert.throws(()=>applyAction(s,'actor0',{type:'round'}),/Only the host/);
 assert.throws(()=>applyAction(s,'host',{type:'override',matchId:plan[0].matches[0].id,matchVersion:1,score:[11,10],note:'test'}),/Match not found/);
 s=applyAction(s,'host',{type:'round'},2000);assert.deepEqual(s.rounds[0].matches.map(m=>m.teams),plan[0].matches.map(m=>m.teams));assert.equal(s.upcomingRounds!.length,1);assert.equal(s.players.reduce((sum,p)=>sum+p.played,0),8);
 assert.throws(()=>applyAction(s,'host',{type:'override',matchId:s.rounds[0].matches[0].id,matchVersion:1,score:[11,10],note:'test'}),/turned off/);
 s=applyAction(s,'host',{type:'round'},3000);assert.deepEqual(s.rounds[1].matches.map(m=>m.teams),plan[1].matches.map(m=>m.teams));assert.ok(s.rounds[0].matches.every(m=>m.status==='completed'&&!m.score));
 assert.throws(()=>applyAction(s,'host',{type:'round'}),/No future round/);
 s=applyAction(s,'host',{type:'end'},4000);assert.ok(s.rounds.flatMap(r=>r.matches).every(m=>m.status==='completed'&&!m.score));assert.equal(s.status,'ended');assert.equal(publicView(s,'host',1).leaderboard,null);
});

test('roster, availability and court changes rebuild only unstarted rounds; insufficient players clears the plan',()=>{
 let s=applyAction(session(8,2),'host',{type:'round'},2000);const started=structuredClone(s.rounds);
 s=applyAction(s,'host',{type:'availability',playerId:'p0',status:'break'},3000);assert.deepEqual(s.rounds,started);assert.ok(s.upcomingRounds!.every(r=>!r.eligible.includes('p0')));
 s=applyAction(s,'host',{type:'addPlayer',name:'Late',skill:6},4000);const late=s.players.at(-1)!;assert.equal(late.played,0);assert.ok(s.upcomingRounds!.every(r=>r.eligible.includes(late.id)));
 s=applyAction(s,'host',{type:'settings',title:s.title,courts:1,scoring:'15',totalRounds:10},5000);assert.equal(s.upcomingRounds!.length,9);assert.ok(s.upcomingRounds!.every(r=>r.matches.length===1&&r.scoring==='15'));assert.deepEqual(s.rounds,started);
 for(const p of s.players.slice(1,7))s=applyAction(s,'host',{type:'availability',playerId:p.id,status:'left'},6000);assert.equal(s.upcomingRounds!.length,0);assert.deepEqual(s.rounds,started);
});

test('recorded Jumble scores follow the same host validation rules and do not change planned pairings',()=>{
 let s=session(8,2,3);s.recordScores=true;s.leaderboardVisibility='top_half';refreshPlan(s,1000);s=applyAction(s,'host',{type:'round'},2000);const future=structuredClone(s.upcomingRounds);
 assert.throws(()=>applyAction(s,'host',{type:'round'}),/Save a score/);
 const m=s.rounds[0].matches[0],actor=s.players.find(p=>p.id===m.teams[0][0])!.owner!;
 s=applyAction(s,actor,{type:'submit',matchId:m.id,matchVersion:1,score:[11,10]},3000);assert.deepEqual(s.upcomingRounds,future);
 s=applyAction(s,'host',{type:'settings',title:s.title,courts:2,scoring:'11',recordScores:false},4000);assert.equal(s.rounds[0].recordScores,true);assert.ok(s.upcomingRounds!.every(r=>r.recordScores===false));assert.equal(s.leaderboardVisibility,'off');assert.throws(()=>applyAction(s,'host',{type:'round'}),/Save a score/);
 assert.throws(()=>applyAction(s,'host',{type:'settings',title:s.title,courts:2,scoring:'11',mode:'auto_skill'}),/before starting/);
 assert.throws(()=>applyAction(s,'host',{type:'leaderboardVisibility',visibility:'full'}),/Turn on score/);
});

test('play options reject invalid mode, score flags and unbounded schedules',()=>{
 assert.deepEqual(playOptions({type:'create',mode:'jumble'}),{mode:'jumble',recordScores:false,totalRounds:8});
 for(const options of [{mode:'bad'},{recordScores:'false'},{totalRounds:0},{totalRounds:51},{totalRounds:2.5}])assert.throws(()=>playOptions({type:'create',...options}));
});

test('legacy skill sessions upgrade to required scoring without modifying already started rounds',()=>{
 const s=session(4,1);s.mode='gauntlet' as any;s.recordScores=false;s.rounds=[s.upcomingRounds![0]];s.rounds[0].recordScores=false;
 const upgraded=normaliseSession(s);assert.equal(upgraded.mode,'auto_skill');assert.equal(upgraded.recordScores,true);assert.deepEqual(upgraded.rounds,s.rounds);assert.equal(publicView(s,'viewer',1).mode,'auto_skill');
 assert.deepEqual(playOptions({type:'create',mode:'gauntlet'}),{mode:'auto_skill',recordScores:true,totalRounds:8});assert.throws(()=>playOptions({type:'create',mode:'auto_skill',recordScores:false}),/requires score/);
});
