import test from 'node:test';
import assert from 'node:assert/strict';
import {api} from '../server/api';
import {summaryRows} from '../src/session-summary';
// @ts-expect-error Local Node SQLite adapter implements the D1 interface.
import {localDatabase} from '../server/local-db.mjs';
const origin='http://localhost';
async function context(){const DB=localDatabase();async function device(){const r=await api(new Request(origin+'/api/identity',{method:'POST',headers:{'x-open-court':'1'}}),{DB});assert.equal(r.status,200);assert.match(r.headers.get('set-cookie')!,/HttpOnly/);assert.match(r.headers.get('set-cookie')!,/SameSite=Lax/);return r.headers.get('set-cookie')!.split(';')[0];}
 async function call(cookie:string,path:string,body?:any){const r=await api(new Request(origin+'/api/'+path,{method:body===undefined?'GET':'POST',headers:{cookie,'x-open-court':'1','content-type':'application/json',origin},body:body===undefined?undefined:JSON.stringify(body)}),{DB});return{status:r.status,...await r.json() as any};}return{DB,device,call};}
async function setup(n=8,options:any={}){const d=await context(),host=await d.device(),guest=await d.device();const created=await d.call(host,'sessions',{title:'API check',courts:2,scoring:'11',seed:'test',roster:Array.from({length:n},(_,i)=>({name:'Player '+i,skill:3})),...options});assert.equal(created.status,201);let view=created.session;const path=`sessions/${view.code}`;
 const read=async(cookie=host)=>(await d.call(cookie,path)).session;
 const act=async(body:any,cookie=host)=>{const r=await d.call(cookie,path+'/action',{...body,revision:(await read(cookie)).revision});if(r.status===200)view=r.session;return r;};
 return{...d,host,guest,created,path,read,act,get view(){return view;}};}

test('a code immediately opens a filtered session view without joining; identities and secrets remain private',async()=>{
 const d=await setup();try{const v=await d.read(d.guest);assert.equal(v.players.length,8);assert.equal(v.isHost,false);assert.equal(v.isOwner,false);assert.equal(v.isCohost,false);assert.equal(v.myPlayerId,null);assert.deepEqual(v.claimableIds,[]);assert.equal((await d.read()).players.length,8);
 for(const field of ['"host"','recoveryHash','claimHash','claimRole','"owner"','submittedBy','confirmedBy'])assert.ok(!JSON.stringify(v).includes(field));assert.equal((await d.act({type:'join',name:'Extra',skill:3},d.guest)).status,403);
 }finally{d.DB.raw.close();}
});

test('viewers cannot spoof permissions to write roster, availability, settings, roles or rounds',async()=>{
 const d=await setup();try{for(const a of [{type:'round'},{type:'settings',title:'Changed',courts:1,scoring:'11'},{type:'end'},{type:'addPlayer',name:'Fake',skill:3},{type:'availability',playerId:d.view.players[0].id,status:'break'},{type:'leaderboardVisibility',visibility:'full'},{type:'revokeCohost',playerId:d.view.players[0].id}])assert.equal((await d.act({...a,isHost:true,isOwner:true},d.guest)).status,403);
 assert.equal((await d.call('',d.path)).status,401);const csrf=await api(new Request(origin+'/api/'+d.path+'/action',{method:'POST',headers:{cookie:d.host,'x-open-court':'1',origin:'https://evil.example'},body:JSON.stringify({type:'end',revision:d.view.revision})}),{DB:d.DB});assert.equal(csrf.status,403);
 }finally{d.DB.raw.close();}
});

test('anonymous viewers can correct any current game; advancing validates scores and locks the prior round',async()=>{
 const d=await setup();try{await d.act({type:'round'});const m=d.view.rounds[0].matches[0];assert.equal((await d.act({type:'round'})).status,409);
 let r=await d.act({type:'submit',matchId:m.id,matchVersion:1,score:[11,10]},d.guest);assert.equal(r.status,200);assert.equal(r.session.rounds[0].matches[0].status,'pending');assert.equal(r.session.leaderboard.entries.length,0);
 const other=await d.device();assert.equal((await d.act({type:'submit',matchId:m.id,matchVersion:2,score:[10,11]},other)).status,200);assert.equal((await d.act({type:'confirm',matchId:m.id,matchVersion:3},other)).status,403);
 const second=d.view.rounds[0].matches[1];await d.act({type:'submit',matchId:second.id,matchVersion:1,score:[11,5]},d.guest);r=await d.act({type:'round'});assert.equal(r.status,200);assert.ok(r.session.rounds[0].matches.every((x:any)=>x.status==='confirmed'));assert.equal(r.session.leaderboard.entries.length,8);assert.ok(r.session.players.some((p:any)=>p.skill!==3));
 assert.equal((await d.act({type:'submit',matchId:m.id,matchVersion:4,score:[11,9]},other)).status,403);assert.equal((await d.act({type:'override',matchId:m.id,matchVersion:4,score:[11,9],note:'Spoof'},other)).status,403);assert.equal((await d.read(other)).rounds.length,2);
 }finally{d.DB.raw.close();}
});

test('competing starts and score edits commit once; stale match versions never overwrite; advance/edit race is atomic',async()=>{
 const d=await setup(4,{courts:1});try{const cmd={type:'round',revision:d.view.revision};let race=await Promise.all([d.call(d.host,d.path+'/action',cmd),d.call(d.host,d.path+'/action',cmd)]);assert.deepEqual(race.map(r=>r.status).sort(),[200,409]);let v=await d.read(),m=v.rounds[0].matches[0];
 const score={type:'submit',matchId:m.id,matchVersion:1,score:[11,10],revision:v.revision};race=await Promise.all([d.call(d.guest,d.path+'/action',score),d.call(await d.device(),d.path+'/action',{...score,score:[10,11]})]);assert.deepEqual(race.map(r=>r.status).sort(),[200,409]);assert.equal((await d.act(score,d.guest)).status,409);
 v=await d.read();race=await Promise.all([d.call(d.host,d.path+'/action',{type:'round',revision:v.revision}),d.call(d.guest,d.path+'/action',{...score,matchVersion:2,revision:v.revision})]);assert.deepEqual(race.map(r=>r.status).sort(),[200,409]);v=await d.read();if(v.rounds.length===1)await d.act({type:'round'});assert.equal((await d.read()).rounds.length,2);assert.ok((await d.read()).players.every((p:any)=>p.played===2));
 }finally{d.DB.raw.close();}
});

test('personal links are owner-issued, one-use and grant revocable co-host rights, including past-result correction',async()=>{
 const d=await setup(4,{courts:1});try{const id=d.view.players[0].id;assert.equal((await d.call(d.guest,d.path+'/claim-link',{playerId:id,revision:d.view.revision})).status,403);
 const link=await d.call(d.host,d.path+'/claim-link',{playerId:id,revision:d.view.revision});assert.equal(link.status,200);assert.ok(!JSON.stringify(link.session).includes('claimHash'));assert.ok(!JSON.stringify(link.session).includes('claimRole'));assert.equal((await d.call(d.guest,d.path+'/claim',{playerId:id,secret:'fake'})).status,403);
 let r=await d.call(d.guest,d.path+'/claim',{playerId:id,secret:link.claim});assert.equal(r.status,200);assert.equal(r.session.isHost,true);assert.equal(r.session.isOwner,false);assert.equal(r.session.isCohost,true);assert.equal(r.session.myPlayerId,id);assert.equal((await d.call(await d.device(),d.path+'/claim',{playerId:id,secret:link.claim})).status,403);
 assert.equal((await d.call(d.guest,d.path+'/claim-link',{playerId:d.view.players[1].id,revision:r.session.revision})).status,403);
 assert.equal((await d.act({type:'round'},d.guest)).status,200);const m=d.view.rounds[0].matches[0];assert.equal((await d.act({type:'override',matchId:m.id,matchVersion:1,score:[11,10],note:'Co-host score'},d.guest)).status,200);assert.equal((await d.act({type:'end'},d.guest)).status,200);
 assert.equal((await d.act({type:'override',matchId:m.id,matchVersion:2,score:[10,11],note:'Corrected after ending'},d.guest)).status,200);assert.equal((await d.act({type:'revokeCohost',playerId:id})).status,200);assert.equal((await d.read(d.guest)).isHost,false);assert.equal((await d.act({type:'override',matchId:m.id,matchVersion:3,score:[11,10],note:'No authority'},d.guest)).status,403);
 }finally{d.DB.raw.close();}
});

test('replaced and revoked invitations fail, and old ordinary player links never silently grant admin access',async()=>{
 const d=await setup(4);try{const id=d.view.players[0].id;let link=await d.call(d.host,d.path+'/claim-link',{playerId:id,revision:(await d.read()).revision});const old=link.claim;link=await d.call(d.host,d.path+'/claim-link',{playerId:id,revision:link.session.revision});assert.equal((await d.call(d.guest,d.path+'/claim',{playerId:id,secret:old})).status,403);await d.act({type:'revokeCohost',playerId:id});assert.equal((await d.call(d.guest,d.path+'/claim',{playerId:id,secret:link.claim})).status,403);
 link=await d.call(d.host,d.path+'/claim-link',{playerId:id,revision:(await d.read()).revision});const row=await d.DB.prepare('SELECT code,state,revision FROM sessions WHERE code = ?').bind(d.view.code).first();const state=JSON.parse(row.state);delete state.players[0].claimRole;await d.DB.prepare('UPDATE sessions SET state = ?, revision = revision + 1 WHERE code = ? AND revision = ?').bind(JSON.stringify(state),d.view.code,row.revision).run();assert.equal((await d.call(d.guest,d.path+'/claim',{playerId:id,secret:link.claim})).status,403);
 }finally{d.DB.raw.close();}
});

test('old score corrections change standings without changing later matches or allocation counters, even after ending',async()=>{
 const d=await setup();try{for(let i=0;i<3;i++){await d.act({type:'round'});for(const m of d.view.rounds.at(-1).matches)await d.act({type:'submit',matchId:m.id,matchVersion:m.version,score:[11,10]},d.guest);}await d.act({type:'end'});const before=await d.read(),m=before.rounds[0].matches[0];
 const r=await d.act({type:'override',matchId:m.id,matchVersion:m.version,score:[10,11],note:'Correct first round'});assert.equal(r.status,200);assert.deepEqual(r.session.rounds.slice(1),before.rounds.slice(1));assert.deepEqual(r.session.players.map((p:any)=>[p.played,p.rested,p.credit,p.eligible]),before.players.map((p:any)=>[p.played,p.rested,p.credit,p.eligible]));assert.notDeepEqual(r.session.leaderboard,before.leaderboard);assert.equal(r.session.status,'ended');assert.equal((await d.read(await d.device())).rounds.length,3);
 }finally{d.DB.raw.close();}
});

test('leaderboard visibility filters anonymous views after ending and co-hosts receive management standings',async()=>{
 const d=await setup();try{const link=await d.call(d.host,d.path+'/claim-link',{playerId:d.view.players[0].id,revision:d.view.revision}),cohost=await d.device();await d.call(cohost,d.path+'/claim',{playerId:d.view.players[0].id,secret:link.claim});await d.act({type:'round'});for(const m of d.view.rounds[0].matches)await d.act({type:'submit',matchId:m.id,matchVersion:1,score:[11,m.court===1?6:10]},d.guest);await d.act({type:'end'});
 assert.equal((await d.read()).leaderboard.entries.length,8);assert.equal((await d.read(d.guest)).leaderboard.entries.length,4);assert.equal((await d.read(cohost)).leaderboard.entries.length,8);
 await d.act({type:'leaderboardVisibility',visibility:'none'});assert.equal((await d.read(d.guest)).leaderboard,null);await d.act({type:'leaderboardVisibility',visibility:'off'});assert.equal((await d.read(cohost)).leaderboard,null);await d.act({type:'leaderboardVisibility',visibility:'full'});assert.equal((await d.read(d.guest)).leaderboard.entries.length,8);
 }finally{d.DB.raw.close();}
});

test('Auto Skill Match requires scores; Jumble viewers see the exact future plan and may play without scores',async()=>{
 const d=await setup(8,{mode:'jumble',totalRounds:3});try{let v=await d.read(d.guest);assert.equal(v.recordScores,false);assert.equal(v.upcomingRounds.length,3);assert.equal(v.leaderboard,null);const planned=structuredClone(v.upcomingRounds);await d.act({type:'round'});v=await d.read();assert.deepEqual(v.rounds[0].matches.map((m:any)=>m.teams),planned[0].matches.map((m:any)=>m.teams));assert.ok(v.players.every((p:any)=>p.played===1));assert.equal((await d.act({type:'submit',matchId:v.rounds[0].matches[0].id,matchVersion:1,score:[11,10]},d.guest)).status,400);await d.act({type:'round'});await d.act({type:'end'});v=await d.read(d.guest);assert.equal(v.upcomingRounds.length,0);assert.ok(v.rounds.flatMap((r:any)=>r.matches).every((m:any)=>m.status==='completed'&&!m.score));
 }finally{d.DB.raw.close();}
 const skill=await setup(4);try{assert.equal(skill.view.mode,'auto_skill');assert.equal((await skill.call(skill.host,'sessions',{courts:1,scoring:'11',mode:'auto_skill',recordScores:false})).status,400);assert.equal((await skill.act({type:'settings',title:'No scores?',courts:1,scoring:'11',recordScores:false})).status,400);}finally{skill.DB.raw.close();}
});

test('owner recovery is separate from the code and moves authority to the recovering device',async()=>{
 const d=await setup(4);try{assert.equal((await d.call(d.guest,d.path+'/recover',{secret:d.view.code})).status,403);const r=await d.call(d.guest,d.path+'/recover',{secret:d.created.recovery});assert.equal(r.status,200);assert.equal(r.session.isOwner,true);assert.equal((await d.read(d.host)).isHost,false);}finally{d.DB.raw.close();}
});

test('skill estimates are omitted from viewer reads, score responses and exports, but retained for managers',async()=>{
 const d=await setup(4,{courts:1,leaderboardVisibility:'top_n',leaderboardLimit:2});
 try{
  const privateView=(v:any)=>{for(const p of v.players){assert.ok(!('skill' in p));assert.ok(!('initialSkill' in p));}assert.ok(!JSON.stringify(summaryRows(v)).includes('estimate'));};
  privateView(await d.read(d.guest));assert.ok(d.view.players.every((p:any)=>typeof p.skill==='number'&&typeof p.initialSkill==='number'));assert.ok(JSON.stringify(summaryRows(d.view)).includes('Starting estimate'));
  const id=d.view.players[0].id,link=await d.call(d.host,d.path+'/claim-link',{playerId:id,revision:d.view.revision}),cohost=await d.device();const claimed=await d.call(cohost,d.path+'/claim',{playerId:id,secret:link.claim});assert.ok(claimed.session.players.every((p:any)=>typeof p.skill==='number'));
  await d.act({type:'round'});const m=d.view.rounds[0].matches[0];const submitted=await d.act({type:'submit',matchId:m.id,matchVersion:1,score:[11,10]},d.guest);assert.equal(submitted.status,200);privateView(submitted.session);
  await d.act({type:'end'});const viewer=await d.read(d.guest);privateView(viewer);assert.equal(viewer.leaderboard.entries.length,2);assert.equal(viewer.leaderboardLimit,2);
  await d.act({type:'revokeCohost',playerId:id});privateView(await d.read(cohost));
 }finally{d.DB.raw.close();}
});

test('Top N creation, updates and concurrent writes enforce validated manager-only settings',async()=>{
 const d=await setup(8,{leaderboardVisibility:'top_n',leaderboardLimit:3});
 try{
  assert.equal(d.view.leaderboardLimit,3);assert.equal((await d.act({type:'leaderboardVisibility',visibility:'top_n',limit:4},d.guest)).status,403);
  for(const limit of [0,201,2.5,'5'])assert.equal((await d.call(d.host,'sessions',{courts:1,scoring:'11',leaderboardVisibility:'top_n',leaderboardLimit:limit})).status,400);
  const revision=(await d.read()).revision,results=await Promise.all([2,6].map(limit=>d.call(d.host,d.path+'/action',{type:'leaderboardVisibility',visibility:'top_n',limit,revision})));assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);assert.ok([2,6].includes((await d.read()).leaderboardLimit));
 }finally{d.DB.raw.close();}
});
