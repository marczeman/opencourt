import test from 'node:test';
import assert from 'node:assert/strict';
import {api} from '../server/api';
// @ts-expect-error the local adapter uses Node's SQLite implementation of D1's statement surface
import {localDatabase} from '../server/local-db.mjs';
const origin='http://localhost';
async function context(){const DB=localDatabase();async function device(){const r=await api(new Request(origin+'/api/identity',{method:'POST',headers:{'x-open-court':'1'}}),{DB});assert.equal(r.status,200);return r.headers.get('set-cookie')!.split(';')[0];}
 async function call(cookie:string,path:string,body?:any){const response=await api(new Request(origin+'/api/'+path,{method:body===undefined?'GET':'POST',headers:{cookie,'x-open-court':'1','content-type':'application/json',origin},body:body===undefined?undefined:JSON.stringify(body)}),{DB});return{status:response.status,...await response.json() as any};}
 return{DB,device,call};}
async function setup(n=8){const c=await context(),host=await c.device();const created=await c.call(host,'sessions',{title:'API session',courts:2,scoring:'11',seed:'test'});assert.equal(created.status,201);let view=created.session;const cookies=new Map<string,string>();for(let i=0;i<n;i++){const cookie=await c.device(),d=await c.call(cookie,`sessions/${view.code}/action`,{type:'join',name:'Player '+i,skill:3});assert.equal(d.status,200);cookies.set(d.session.myPlayerId,cookie);}view=(await c.call(host,`sessions/${view.code}`)).session;return{...c,host,cookies,view,created};}
test('anonymous identity is HttpOnly and membership responses never expose host, player or claim secrets',async()=>{
 const c=await context();const r=await api(new Request(origin+'/api/identity',{method:'POST',headers:{'x-open-court':'1'}}),{DB:c.DB});assert.match(r.headers.get('set-cookie')!,/HttpOnly/);assert.match(r.headers.get('set-cookie')!,/SameSite=Lax/);
 const d=await setup(4);assert.equal(d.created.session.isHost,true);const stranger=await d.device(),lobby=await d.call(stranger,`sessions/${d.view.code}`);assert.ok(lobby.lobby);assert.equal(lobby.session,undefined);assert.equal(lobby.lobby.players,undefined);
 const player=await d.call([...d.cookies.values()][0],`sessions/${d.view.code}`);assert.equal(player.session.isHost,false);const encoded=JSON.stringify(player.session);for(const field of ['"host"','recoveryHash','claimHash','"owner"','submittedBy','confirmedBy'])assert.ok(!encoded.includes(field));d.DB.raw.close();c.DB.raw.close();
});
test('host-only operations reject spoofed client role and player IDs; code alone does not grant access',async()=>{
 const d=await setup(4),player=[...d.cookies.values()][0],other=[...d.cookies.keys()][1];
 for(const action of [{type:'round'},{type:'settings',title:'Hacked',courts:1,scoring:'11'},{type:'end'},{type:'addPlayer',name:'Fake',skill:3},{type:'availability',playerId:other,status:'left'}]){const r=await d.call(player,`sessions/${d.view.code}/action`,{...action,revision:d.view.revision,isHost:true,host:d.host});assert.equal(r.status,403);}
 const unauth=await d.call('',`sessions/${d.view.code}/action`,{type:'round',revision:d.view.revision});assert.equal(unauth.status,401);
 const csrf=await api(new Request(origin+`/api/sessions/${d.view.code}/action`,{method:'POST',headers:{cookie:d.host,'x-open-court':'1',origin:'https://evil.example'},body:JSON.stringify({type:'end',revision:d.view.revision})}),{DB:d.DB});assert.equal(csrf.status,403);d.DB.raw.close();
});
test('simultaneous round generation commits exactly once',async()=>{
 const d=await setup(),cmd={type:'round',revision:d.view.revision};const results=await Promise.all([d.call(d.host,`sessions/${d.view.code}/action`,cmd),d.call(d.host,`sessions/${d.view.code}/action`,cmd)]);assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);const current=await d.call(d.host,`sessions/${d.view.code}`);assert.equal(current.session.rounds.length,1);assert.ok(current.session.players.every((p:any)=>p.played===1));d.DB.raw.close();
});
test('participant-only submission, opposing confirmation, concurrency and immutable completed scores',async()=>{
 const d=await setup(12),started=await d.call(d.host,`sessions/${d.view.code}/action`,{type:'round',revision:d.view.revision});let v=started.session;const m=v.rounds[0].matches[0],a=d.cookies.get(m.teams[0][0])!,mate=d.cookies.get(m.teams[0][1])!,b=d.cookies.get(m.teams[1][0])!,outsider=d.cookies.get(v.rounds[0].resting[0])!;const submit={type:'submit',matchId:m.id,matchVersion:m.version,score:[11,10],revision:v.revision};assert.equal((await d.call(outsider,`sessions/${v.code}/action`,submit)).status,403);
 const responses=await Promise.all([d.call(a,`sessions/${v.code}/action`,submit),d.call(b,`sessions/${v.code}/action`,submit)]);assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);v=responses.find(r=>r.status===200)!.session;
 const pending=v.rounds[0].matches[0],submitter=pending.submittedTeam===0?a:b,teammate=pending.submittedTeam===0?mate:d.cookies.get(m.teams[1][1])!,opponent=pending.submittedTeam===0?b:a;
 const confirm={type:'confirm',matchId:m.id,matchVersion:pending.version,revision:v.revision};assert.equal((await d.call(submitter,`sessions/${v.code}/action`,confirm)).status,403);assert.equal((await d.call(teammate,`sessions/${v.code}/action`,confirm)).status,403);
 const confirmed=await Promise.all([d.call(opponent,`sessions/${v.code}/action`,confirm),d.call(opponent,`sessions/${v.code}/action`,confirm)]);assert.deepEqual(confirmed.map(r=>r.status).sort(),[200,409]);v=confirmed.find(r=>r.status===200)!.session;
 assert.equal((await d.call(a,`sessions/${v.code}/action`,{...submit,matchVersion:3,revision:v.revision})).status,409);
 assert.equal((await d.call(a,`sessions/${v.code}/action`,{type:'override',matchId:m.id,matchVersion:3,score:[5,11],note:'spoof',revision:v.revision})).status,403);
 const corrected=await d.call(d.host,`sessions/${v.code}/action`,{type:'override',matchId:m.id,matchVersion:3,score:[10,11],note:'Score transposed',revision:v.revision});assert.equal(corrected.status,200);assert.deepEqual(corrected.session.rounds[0].matches[0].score,[10,11]);d.DB.raw.close();
});
test('secure, single-use player claims; host recovery is separate from the join code',async()=>{
 const d=await setup(0);let v=(await d.call(d.host,`sessions/${d.view.code}/action`,{type:'addPlayer',name:'Taylor',skill:3,revision:d.view.revision})).session;
 const stranger=await d.device(),id=v.players[0].id;
 assert.equal((await d.call(stranger,`sessions/${v.code}/claim-link`,{playerId:id,revision:v.revision})).status,403);
 const link=await d.call(d.host,`sessions/${v.code}/claim-link`,{playerId:id,revision:v.revision});assert.equal(link.status,200);
 assert.equal((await d.call(stranger,`sessions/${v.code}/claim`,{playerId:id,secret:'fake'})).status,403);
 const claimed=await d.call(stranger,`sessions/${v.code}/claim`,{playerId:id,secret:link.claim});assert.equal(claimed.status,200);assert.equal(claimed.session.myPlayerId,id);
 assert.equal((await d.call(await d.device(),`sessions/${v.code}/claim`,{playerId:id,secret:link.claim})).status,403);
 assert.equal((await d.call(stranger,`sessions/${v.code}/recover`,{secret:v.code})).status,403);
 const recovered=await d.call(stranger,`sessions/${v.code}/recover`,{secret:d.created.recovery});assert.equal(recovered.status,200);assert.equal(recovered.session.isHost,true);assert.ok(!(await d.call(d.host,`sessions/${v.code}`)).session);d.DB.raw.close();
});
test('disputed scores require host resolution; ending freezes changes and blocks joining',async()=>{
 const d=await setup(4);let v=(await d.call(d.host,`sessions/${d.view.code}/action`,{type:'round',revision:d.view.revision})).session;const m=v.rounds[0].matches[0],a=d.cookies.get(m.teams[0][0])!,b=d.cookies.get(m.teams[1][0])!;
 v=(await d.call(a,`sessions/${v.code}/action`,{type:'submit',matchId:m.id,matchVersion:1,score:[11,4],revision:v.revision})).session;
 v=(await d.call(b,`sessions/${v.code}/action`,{type:'dispute',matchId:m.id,matchVersion:2,revision:v.revision})).session;
 assert.equal(v.rounds[0].matches[0].status,'disputed');assert.equal((await d.call(d.host,`sessions/${v.code}/action`,{type:'round',revision:v.revision})).status,409);
 v=(await d.call(d.host,`sessions/${v.code}/action`,{type:'void',matchId:m.id,matchVersion:3,note:'Unable to agree score',revision:v.revision})).session;
 v=(await d.call(d.host,`sessions/${v.code}/action`,{type:'end',revision:v.revision})).session;
 assert.equal(v.status,'ended');assert.equal((await d.call(d.host,`sessions/${v.code}/action`,{type:'round',revision:v.revision})).status,400);assert.equal((await d.call(await d.device(),`sessions/${v.code}/action`,{type:'join',name:'Late',skill:3})).status,400);d.DB.raw.close();
});
test('simultaneous independent joins are retained without duplicate identities',async()=>{
 const d=await setup(0),devices=await Promise.all(Array.from({length:4},()=>d.device()));const results=await Promise.all(devices.map((cookie,i)=>d.call(cookie,`sessions/${d.view.code}/action`,{type:'join',name:'Join '+i,skill:3})));assert.ok(results.every(r=>r.status===200));assert.equal((await d.call(d.host,`sessions/${d.view.code}`)).session.players.length,4);assert.equal((await d.call(devices[0],`sessions/${d.view.code}/action`,{type:'join',name:'Duplicate',skill:3})).status,409);d.DB.raw.close();
});

test('leaderboard visibility is persisted and filtered on every player response, including after ending',async()=>{
 const d=await setup(8),path=`sessions/${d.view.code}/action`;
 try{
  assert.equal(d.created.session.leaderboardVisibility,'top_half');
  let v=(await d.call(d.host,path,{type:'round',revision:d.view.revision})).session;
  for(const m of v.rounds[0].matches){v=(await d.call(d.host,path,{type:'override',matchId:m.id,matchVersion:m.version,score:[11,m.court===1?6:10],note:'Recorded result',revision:v.revision})).session;}
  const player=d.cookies.get(v.rounds[0].matches[0].teams[1][0])!;
  const read=async()=>(await d.call(player,`sessions/${v.code}`)).session;
  assert.equal(v.leaderboard.entries.length,8);assert.equal((await read()).leaderboard.entries.length,4);
  assert.ok((await read()).leaderboard.entries.every((r:any)=>r.wins===1));
  const forbidden=await d.call(player,path,{type:'leaderboardVisibility',visibility:'full',isHost:true,revision:v.revision});assert.equal(forbidden.status,403);
  const invalid=await d.call(d.host,path,{type:'leaderboardVisibility',visibility:'invalid',revision:v.revision});assert.equal(invalid.status,400);
  v=(await d.call(d.host,path,{type:'leaderboardVisibility',visibility:'none',revision:v.revision})).session;
  assert.equal(v.leaderboard.entries.length,8);assert.equal((await read()).leaderboard,null);
  const action=await d.call(player,path,{type:'availability',playerId:(await read()).myPlayerId,status:'break',revision:v.revision});assert.equal(action.session.leaderboard,null);v=action.session;
  v=(await d.call(d.host,path,{type:'end',revision:v.revision})).session;
  const originalRounds=structuredClone(v.rounds);
  v=(await d.call(d.host,path,{type:'leaderboardVisibility',visibility:'full',revision:v.revision})).session;
  assert.equal((await read()).leaderboard.entries.length,8);assert.deepEqual(v.rounds,originalRounds);
  const cmd={type:'leaderboardVisibility',visibility:'none',revision:v.revision};
  const race=await Promise.all([d.call(d.host,path,cmd),d.call(d.host,path,{...cmd,visibility:'top_half'})]);assert.deepEqual(race.map(r=>r.status).sort(),[200,409]);
  const current=await read();assert.ok(current.leaderboard===null||current.leaderboard.entries.length===4);
 }finally{d.DB.raw.close();}
});

test('Jumble publishes future assignments, consumes one round atomically and works without scores',async()=>{
 const d=await context(),host=await d.device();
 try{
  const created=await d.call(host,'sessions',{title:'Social play',courts:2,scoring:'11',mode:'jumble',totalRounds:3,roster:Array.from({length:7},(_,i)=>({name:'Guest '+i,skill:3}))});assert.equal(created.status,201);
  let v=created.session;assert.equal(v.recordScores,false);assert.equal(v.leaderboard,null);assert.equal(v.upcomingRounds.length,3);assert.ok(v.players.every((p:any)=>p.played===0));
  const player=await d.device();const joined=await d.call(player,`sessions/${v.code}/action`,{type:'join',name:'Connected player',skill:4});v=(await d.call(host,`sessions/${v.code}`)).session;
  assert.equal(joined.session.upcomingRounds.length,3);assert.equal(joined.session.upcomingRounds[0].matches.length,2);
  const path=`sessions/${v.code}/action`,planned=structuredClone(v.upcomingRounds);
  assert.equal((await d.call(player,path,{type:'round',revision:v.revision,isHost:true})).status,403);
  const start={type:'round',revision:v.revision};const race=await Promise.all([d.call(host,path,start),d.call(host,path,start)]);assert.deepEqual(race.map(r=>r.status).sort(),[200,409]);v=race.find(r=>r.status===200)!.session;
  assert.equal(v.upcomingRounds.length,2);assert.deepEqual(v.rounds[0].matches.map((m:any)=>m.teams),planned[0].matches.map((m:any)=>m.teams));
  assert.equal((await d.call(host,path,{type:'override',matchId:v.rounds[0].matches[0].id,matchVersion:1,score:[11,10],note:'Not allowed',revision:v.revision})).status,400);
  v=(await d.call(host,path,{type:'round',revision:v.revision})).session;assert.ok(v.rounds[0].matches.every((m:any)=>m.status==='completed'&&!m.score));
  v=(await d.call(host,path,{type:'end',revision:v.revision})).session;assert.equal(v.upcomingRounds.length,0);assert.equal(v.status,'ended');assert.equal((await d.call(player,`sessions/${v.code}`)).session.leaderboard,null);
 }finally{d.DB.raw.close();}
});
