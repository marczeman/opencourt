import test from 'node:test';
import assert from 'node:assert/strict';
import {api,hash} from '../server/api';
import {winningTeam,resultLabel,podiumGroups,revealTime} from '../src/engine/display';
import {summaryRows} from '../src/session-summary';
import {resultMessage} from '../src/result-message';
// @ts-expect-error Local Node SQLite adapter implements the D1 interface.
import {localDatabase} from '../server/local-db.mjs';
const origin='http://localhost';
async function context(){const DB=localDatabase();async function device(){const r=await api(new Request(origin+'/api/identity',{method:'POST',headers:{'x-open-court':'1'}}),{DB});assert.equal(r.status,200);assert.match(r.headers.get('set-cookie')!,/HttpOnly/);assert.match(r.headers.get('set-cookie')!,/SameSite=Lax/);return r.headers.get('set-cookie')!.split(';')[0];}
 async function call(cookie:string,path:string,body?:any){const r=await api(new Request(origin+'/api/'+path,{method:body===undefined?'GET':'POST',headers:{cookie,'x-open-court':'1','content-type':'application/json',origin},body:body===undefined?undefined:JSON.stringify(body)}),{DB});return{status:r.status,...await r.json() as any};}return{DB,device,call};}
async function setup(n=8,options:any={}){const d=await context(),host=await d.device(),guest=await d.device();const created=await d.call(host,'sessions',{title:'API check',hostName:'Alex Host',courts:2,scoring:'11',seed:'test',roster:Array.from({length:n},(_,i)=>({name:'Player '+i,skill:3})),...options});assert.equal(created.status,201);let view=created.session;const path=`sessions/${view.code}`;
 const read=async(cookie=host)=>(await d.call(cookie,path)).session;
 const act=async(body:any,cookie=host)=>{const r=await d.call(cookie,path+'/action',{...body,revision:(await read(cookie)).revision});if(r.status===200)view=r.session;return r;};
 return{...d,host,guest,created,path,read,act,get view(){return view;}};}

test('mixed opening is opt-in, validated and locked after starting, and feeds strength ranking',async()=>{
 const d=await setup(13,{courts:3});
 try{
  assert.equal(d.view.ranking,'strength');
  assert.equal(d.view.mixedRounds??0,0);
  const settings={type:'settings',courts:3,title:'Mixed evening',scoring:'11',mixedRounds:2};
  for(const mixedRounds of [-1,1.2,51,null,'3']){
   assert.equal((await d.act({...settings,mixedRounds})).status,400);
  }
  assert.equal((await d.act(settings,d.guest)).status,403);
  assert.equal((await d.act(settings)).status,200);
  assert.equal((await d.read(d.guest)).mixedRounds,2);
  await d.act({type:'round'});
  assert.equal((await d.act({...settings,mixedRounds:1})).status,400);
  for(let round=0;round<2;round++){
   for(const m of d.view.rounds[round].matches)
    await d.act({type:'submit',matchId:m.id,matchVersion:1,score:[11,m.court]},d.guest);
   assert.equal((await d.act({type:'round'})).status,200);
   assert.ok(d.view.players.some((p:any)=>p.skill>3));
  }
  const skill=(id:string)=>d.view.players.find((p:any)=>p.id===id).skill;
  const groups=d.view.rounds[2].matches.map((m:any)=>m.teams.flat().map(skill));
  assert.ok(Math.max(...groups[0])<=Math.min(...groups[1]));
  assert.ok(Math.max(...groups[1])<=Math.min(...groups[2]));
  assert.equal(d.view.players.filter((p:any)=>p.rested===1).length,3);
 }finally{d.DB.raw.close();}
});

test('shares respect hidden ranks, ties, private ratings and results links',async()=>{
 const d=await setup(12,{courts:3,mixedRounds:3,leaderboardVisibility:'full_blur',leaderboardFields:{strength:true,record:true,blur:{top:2,bottom:2}}});
 try{
  assert.equal(d.view.mixedRounds,3);
  await d.act({type:'round'});
  for(const m of d.view.rounds[0].matches)
   await d.act({type:'submit',matchId:m.id,matchVersion:1,score:[11,m.court]});
  await d.act({type:'end'});
  const guest=await d.read(d.guest);
  const display=(await d.call(d.guest,d.path+'/display')).display;
  assert.deepEqual(guest.leaderboard,display.board);
  assert.equal(guest.leaderboard.entries.length,8);
  assert.ok(guest.leaderboard.entries.every((p:any)=>p.estimate&&p.rank>2&&p.rank<11));
  assert.ok(guest.players.every((p:any)=>p.skill===undefined));
  const privateUrl=origin+'/?session='+guest.code+'#host=secret';
  const safe=resultMessage(d.view,privateUrl);
  assert.equal(safe.restricted,true);
  assert.equal(resultMessage(guest,origin,true).text,safe.text);
  assert.ok(!safe.text.includes('🥇')&&!safe.text.includes('secret'));
  const announced=resultMessage(d.view,privateUrl,true).text;
  assert.equal(announced.match(/🥇/gu)?.length,2);
  assert.equal(announced.match(/🥉/gu)?.length,2);
  assert.ok(!announced.includes('🥈')&&!announced.includes('secret'));
  assert.ok(announced.endsWith(origin+'/?session='+guest.code+'&tab=results'));
  await d.act({type:'leaderboardVisibility',visibility:'top_half',fields:{record:false,strength:true}});
  const half=(await d.read(d.guest)).leaderboard.entries;
  assert.equal(half.length,6);
  assert.ok(half.every((p:any)=>p.estimate&&p.wins===undefined));
  await d.act({type:'leaderboardVisibility',visibility:'off'});
  assert.ok(!resultMessage(d.view,origin,true).text.includes('Player'));
 }finally{d.DB.raw.close();}
});

test('only organisers can start a final reveal and only the display gets the unblurred standings',async()=>{
 const d=await setup(8,{leaderboardVisibility:'full_blur',displayLeaderboard:false});
 const display=async()=> (await d.call(d.guest,d.path+'/display')).display;
 const reveal={type:'podium',show:true,showStandings:true,unblurBottom:true};
 try{
  assert.equal((await d.act(reveal)).status,400);
  await d.act({type:'round'});
  for(const m of d.view.rounds[0].matches)await d.act({type:'submit',matchId:m.id,matchVersion:1,score:[11,m.court]});
  assert.equal((await d.act(reveal)).status,400);
  await d.act({type:'end'});
  const prior=(await d.read(d.guest)).leaderboard;
  assert.ok(prior.blur);
  assert.equal((await display()).podium,null);
  assert.equal((await d.act(reveal,d.guest)).status,403);
  assert.equal((await d.act(reveal)).status,200);
  const first=(await display()).podium;
  assert.deepEqual(first.entries.map((e:any)=>e.rank),[1,1,3,3,5,5,7,7]);
  assert.deepEqual(Object.keys(first.entries[0]).sort(),['id','rank','score']);
  assert.deepEqual(podiumGroups(first.entries).map(g=>[g.rank,g.players.length]),[[3,2],[1,2]]);
  assert.deepEqual((await d.read(d.guest)).leaderboard,prior);
  assert.equal((await d.act({...reveal,show:false},d.guest)).status,403);
  assert.equal((await d.act(reveal)).status,200);
  assert.ok((await display()).podium.at>=first.at);
  await d.act({...reveal,show:false});
  assert.equal((await display()).podium,null);
  assert.equal((await display()).board,null);
  await d.act(reveal);
  await d.act({type:'leaderboardVisibility',visibility:'off'});
  assert.equal((await display()).podium,null);
  assert.equal((await d.act(reveal)).status,400);
 }finally{d.DB.raw.close();}
});

test('manual podium holds places, keeps bottom ties private and cannot skip a prize',async()=>{
 const d=await setup(8,{leaderboardVisibility:'full_blur',leaderboardFields:{record:true,strength:false,blur:{top:3,bottom:1}}});
 const read=async()=> (await d.call(d.guest,d.path+'/display')).display.podium;
 const start={type:'podium',show:true,manual:true};
 try{
  await d.act({type:'round'});
  for(const m of d.view.rounds[0].matches)await d.act({type:'submit',matchId:m.id,matchVersion:1,score:[11,m.court]});
  await d.act({type:'end'});
  const original=(await d.read(d.guest)).leaderboard;
  assert.equal((await d.act({...start,manual:'true'})).status,400);
  assert.equal((await d.act(start)).status,200);
  const first=await read();
  assert.equal(first.step,0);
  assert.equal(first.hidden,2);
  assert.deepEqual(first.ranks,[3,1]);
  assert.deepEqual(first.entries.map((r:any)=>r.rank),[5,5]);
  const advance={type:'podiumNext',rank:3,at:first.at};
  assert.equal((await d.act(advance,d.guest)).status,403);
  assert.equal((await d.act({...advance,rank:1})).status,409);
  assert.equal((await d.act(advance)).status,200);
  assert.equal((await d.act(advance)).status,409);
  const bronze=await read();
  assert.equal(bronze.step,1);
  assert.deepEqual(bronze.entries.map((r:any)=>r.rank),[3,3,5,5]);
  assert.equal((await d.act({...advance,rank:1})).status,200);
  assert.equal((await read()).step,2);
  assert.equal((await d.act({...advance,rank:1})).status,409);
  await d.act({...start,showStandings:false,unblurBottom:true});
  const only=await read();
  assert.equal(only.step,0);
  assert.equal(only.hidden,0);
  assert.deepEqual(only.entries,[]);
  assert.equal((await d.act({...advance,at:only.at-1})).status,409);
  await d.act({...advance,at:only.at});
  assert.deepEqual((await read()).entries.map((r:any)=>r.rank),[3,3]);
  await d.act({...start,unblurBottom:true});
  assert.deepEqual((await read()).entries.map((r:any)=>r.rank),[5,5,7,7]);
  assert.deepEqual((await d.read(d.guest)).leaderboard,original);
  await d.act({...start,manual:false});
  assert.equal((await d.act(advance)).status,409);
  assert.deepEqual((await read()).entries.map((r:any)=>r.rank),[1,1,3,3,5,5]);
  await d.act({type:'podium',show:false});
  assert.equal((await read()),null);
  assert.deepEqual((await d.call(d.guest,d.path+'/display')).display.board,original);
 }finally{d.DB.raw.close();}
});

test('podium uses total points, honors shared places and ends on score corrections',async()=>{
 const d=await setup(5,{mode:'americano',scoring:'fixed',leaderboardVisibility:'none'});
 try{
  await d.act({type:'round'});
  const m=d.view.rounds[0].matches[0];
  await d.act({type:'submit',matchId:m.id,matchVersion:1,score:[10,6]});
  await d.act({type:'end'});
  await d.act({type:'podium',show:true});
  const {podium}= (await d.call(d.guest,d.path+'/display')).display;
  assert.deepEqual(podium.entries.map((e:any)=>e.score),['10','10','9','6','6']);
  assert.equal((await d.read(d.guest)).leaderboard,null);
  await d.act({type:'override',matchId:m.id,matchVersion:d.view.rounds[0].matches[0].version,score:[7,9],note:'Score corrected'});
  assert.equal((await d.call(d.guest,d.path+'/display')).display.podium,null);
 }finally{d.DB.raw.close();}
});

test('a reveal needs confirmed scores and proceeds bronze to gold',async()=>{
 const d=await setup(4,{leaderboardVisibility:'full'});
 try{
  await d.act({type:'end'});
  assert.equal((await d.act({type:'podium',show:true})).status,400);
  const groups=podiumGroups([1,2,3,3,5].map((rank,i)=>({rank,id:String(i),score:'50%'})));
  assert.deepEqual(groups.map(g=>g.rank),[3,2,1]);
  assert.equal(groups[0].players.length,2);
  assert.ok(revealTime(0)>3000&&revealTime(2)>revealTime(1)&&revealTime(1)>revealTime(0));
 }finally{d.DB.raw.close();}
});

test('public record and estimate options apply after the cutoff and never change rank or roster privacy',async()=>{
 for(const mode of ['balanced','jumble','auto_skill']){
  const d=await setup(8,{mode,recordScores:true,leaderboardVisibility:'top_n',leaderboardLimit:3,leaderboardFields:{record:true,strength:false}});
  try{
   await d.act({type:'round'});
   for(const m of d.view.rounds[0].matches)await d.act({type:'override',matchId:m.id,matchVersion:m.version,score:[11,m.court],note:'Entered'});
   const before=(await d.read(d.guest)).leaderboard.entries;
   assert.equal(before.length,2);
   assert.equal(before[0].wins,1);
   assert.equal(before[0].estimate,undefined);
   const update={type:'leaderboardVisibility',visibility:'top_n',limit:3,fields:{record:false,strength:true}};
   assert.equal((await d.act(update,d.guest)).status,403);
   assert.equal((await d.act({...update,fields:{record:1,strength:true}})).status,400);
   assert.equal((await d.act(update)).status,200);
   const publicSession=await d.read(d.guest);
   const display=(await d.call(d.host,d.path+'/display')).display;
   assert.deepEqual(display.board,publicSession.leaderboard);
   assert.deepEqual(display.board.entries.map((r:any)=>r.playerId),before.map((r:any)=>r.playerId));
   assert.ok(display.players.every((p:any)=>p.skill===undefined&&p.estimate===undefined));
   assert.ok(publicSession.players.every((p:any)=>p.skill===undefined&&p.estimate===undefined));
   for(const r of display.board.entries){
    assert.equal(r.estimate,Number(d.view.players.find((p:any)=>p.id===r.playerId).skill.toFixed(2)));
    assert.equal(r.wins,undefined);assert.equal(r.losses,undefined);
   }
   assert.ok(d.view.leaderboard.entries.every((r:any)=>typeof r.wins==='number'));
   await d.act({...update,visibility:'full'});
   assert.ok((await d.read(d.guest)).leaderboard.entries.every((r:any)=>typeof r.estimate==='number'));
   await d.act({type:'leaderboardVisibility',visibility:'top_half'});
   assert.ok((await d.read(d.guest)).leaderboard.entries.every((r:any)=>r.estimate===undefined));
   await d.act({type:'leaderboardVisibility',visibility:'top_n',limit:3});
   assert.equal((await d.read(d.guest)).leaderboard.entries[0].estimate,undefined);
  }finally{d.DB.raw.close();}
 }
});

test('adaptive Jumble on the API reveals only started courts and keeps host estimates private',async()=>{
 const d=await setup(15,{mode:'balanced',courts:3,scoring:'15'});
 try{
  assert.equal(d.view.totalRounds,12);
  assert.equal(d.view.recordScores,true);
  assert.deepEqual(d.view.upcomingRounds,[]);
  await d.act({type:'round'});
  for(const m of d.view.rounds[0].matches)assert.equal((await d.act({type:'submit',matchVersion:1,matchId:m.id,score:[15,11]},d.guest)).status,200);
  assert.equal((await d.act({type:'round'})).status,200);
  assert.equal(d.view.balance.predictions.length,2);
  assert.ok(d.view.analysis.some((a:any)=>a.strength!==0));
  const guest=await d.read(d.guest);
  assert.equal(guest.rounds.length,2);
  assert.deepEqual(guest.upcomingRounds,[]);
  assert.equal(guest.players[0].skill,undefined);
  assert.equal(guest.analysis,undefined);
  assert.equal(guest.balance,undefined);
  assert.equal(guest.preview,undefined);
  assert.equal(d.view.preview.length,3);
  const display=(await d.call(d.host,d.path+'/display')).display;
  assert.equal(display.total,12);
  assert.equal(display.round.number,2);
  assert.equal(display.analysis,undefined);
 }finally{d.DB.raw.close();}
});

test('score emphasis follows the winning pair in entry order and leaves unscored matches and draws neutral',()=>{
 assert.equal(winningTeam({score:[13,15],status:'confirmed'}),1);
 assert.equal(winningTeam({score:[15,14],status:'confirmed'}),0);
 assert.equal(winningTeam({score:[15,15],status:'confirmed'}),null);
 assert.equal(resultLabel({score:[15,15],status:'confirmed'}),'Draw');
 assert.equal(winningTeam({status:'completed'}),null);
 assert.equal(winningTeam({status:'void',score:[3,8]}),null);
 assert.equal(resultLabel({status:'pending',score:[8,15]}),'Saved');
});

test('name changes keep player identity, all assignments, results and privileges intact',async()=>{
 const d=await setup(9,{mode:'jumble',recordScores:true,leaderboardVisibility:'full'});
 try{
  const invite=await d.call(d.host,d.path+'/claim-link',{revision:d.view.revision});
  const cohost=await d.device();
  await d.call(cohost,d.path+'/claim',{organiserId:invite.organiserId,secret:invite.claim,name:'Sam'});
  await d.act({type:'round'});
  for(const m of d.view.rounds[0].matches)await d.act({type:'override',matchId:m.id,matchVersion:m.version,score:[10,11],note:'Live entry'});
  const before=d.view,id=before.rounds[0].matches[0].teams[1][0];
  const p=before.players.find((p:any)=>p.id===id);
  const change={type:'renamePlayer',playerId:id,previousName:p.name,name:'  New    Name '};
  assert.equal((await d.act({...change,isHost:true},d.guest)).status,403);
  assert.equal((await d.act({...change,name:'  '})).status,400);
  assert.equal((await d.act({...change,name:before.players.find((x:any)=>x.id!==id).name.toUpperCase()})).status,400);
  assert.equal((await d.act(change,cohost)).status,200);
  assert.deepEqual(d.view.players.find((x:any)=>x.id===id),{...p,name:'New Name'});
  assert.deepEqual(d.view.rounds,before.rounds);
  assert.deepEqual(d.view.upcomingRounds,before.upcomingRounds);
  assert.deepEqual(d.view.organisers,before.organisers);
  assert.equal((await d.act(change)).status,409);
  const title='Sunday social at the sports centre · 14 December';
  assert.equal((await d.act({type:'settings',title,courts:2,scoring:'11'})).status,200);
  assert.equal((await d.read(d.guest)).title,title);
  assert.deepEqual(d.view.upcomingRounds,before.upcomingRounds);
  await d.act({type:'end'});
  assert.equal((await d.act({type:'renameSession',title:'Wrong'},d.guest)).status,403);
  assert.equal((await d.act({type:'renameSession',title:'Sunday open play',courts:8})).status,200);
  assert.equal(d.view.title,'Sunday open play');
  assert.equal(d.view.courts,2);
  assert.equal((await d.act({type:'renamePlayer',playerId:id,name:'Corrected'})).status,200);
  assert.equal((await d.read(d.guest)).players.find((x:any)=>x.id===id).name,'Corrected');
 }finally{d.DB.raw.close();}
});

test('display is read-only and always returns participant standings, even with a host cookie',async()=>{
 const d=await setup(9,{mode:'jumble',recordScores:true});
 try{
  const display=async(cookie=d.host)=>(await d.call(cookie,d.path+'/display')).display;
  assert.equal((await display()).round,null);
  assert.equal((await d.call(d.host,d.path+'/display',{type:'round'})).status,404);
  await d.act({type:'round'});
  for(const m of d.view.rounds[0].matches)await d.act({type:'override',matchId:m.id,matchVersion:m.version,score:[m.court,11],note:'Unshared note'});
  await d.act({type:'round'});
  for(const visibility of ['full','top_half','top_n','none','off']){
   await d.act({type:'leaderboardVisibility',visibility,limit:3});
   const v=await display();
   assert.deepEqual(v,await display(d.guest));
   assert.deepEqual(v.board,(await d.read(d.guest)).leaderboard);
   assert.equal(v.round.number,2);
   assert.equal(v.round.resting.length,1);
   if(visibility==='top_n')assert.equal(v.board.entries.length,2);
   if(visibility==='none'||visibility==='off')assert.equal(v.board,null);
   assert.deepEqual(Object.keys(v.players[0]).sort(),['id','name']);
   assert.doesNotMatch(JSON.stringify(v),/Unshared note|skill|seed|audit|cohost|isHost|submittedBy|confirmedBy|upcomingRounds/i);
  }
 }finally{d.DB.raw.close();}
});

test('a code immediately opens a filtered session view without joining; identities and secrets remain private',async()=>{
 const d=await setup();try{const v=await d.read(d.guest);assert.equal(v.players.length,8);assert.equal(v.isHost,false);assert.equal(v.isOwner,false);assert.equal(v.isCohost,false);assert.equal(v.myPlayerId,null);assert.deepEqual(v.claimableIds,[]);assert.equal((await d.read()).players.length,8);
 for(const field of ['recoveryHash','claimHash','claimRole','inviteHash','"actor"','"owner"','submittedBy','confirmedBy'])assert.ok(!JSON.stringify(v).includes(field));assert.equal((await d.act({type:'join',name:'Extra',skill:3},d.guest)).status,403);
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

test('organiser invitations are owner-issued, named, one-use and revocable without roster membership',async()=>{
 const d=await setup(4,{courts:1});try{
 const before=structuredClone(d.view.players);assert.equal((await d.call(d.guest,d.path+'/claim-link',{revision:d.view.revision})).status,403);
 const link=await d.call(d.host,d.path+'/claim-link',{revision:d.view.revision});assert.equal(link.status,200);const id=link.organiserId;assert.ok(id);assert.equal(link.session.pendingCohostInvites.length,1);assert.deepEqual((await d.read(d.guest)).pendingCohostInvites,[]);
 for(const field of ['inviteHash','claimHash','claimRole','"actor"'])assert.ok(!JSON.stringify(link.session).includes(field));
 assert.equal((await d.call(d.guest,d.path+'/claim',{organiserId:id,secret:'fake',name:'Sam'})).status,403);
 for(const name of [undefined,'', '  ', 'x'.repeat(33)])assert.equal((await d.call(d.guest,d.path+'/claim',{organiserId:id,secret:link.claim,name})).status,400);
 assert.equal((await d.call(d.host,d.path+'/claim',{organiserId:id,secret:link.claim,name:'Owner'})).status,409);
 let r=await d.call(d.guest,d.path+'/claim',{organiserId:id,secret:link.claim,name:'  Sam   Organiser '});assert.equal(r.status,200);assert.equal(r.session.isHost,true);assert.equal(r.session.isOwner,false);assert.equal(r.session.isCohost,true);assert.equal(r.session.myPlayerId,null);assert.equal(r.session.myOrganiserId,id);assert.deepEqual(r.session.players,before);assert.equal(r.session.organisers[1].name,'Sam Organiser');assert.equal((await d.read(await d.device())).organisers[1].name,'Sam Organiser');
 assert.equal((await d.call(await d.device(),d.path+'/claim',{organiserId:id,secret:link.claim,name:'Copy'})).status,403);
 assert.equal((await d.call(d.guest,d.path+'/claim-link',{revision:r.session.revision})).status,403);assert.equal((await d.act({type:'revokeCohost',organiserId:id},d.guest)).status,403);
 assert.equal((await d.act({type:'round'},d.guest)).status,200);const m=d.view.rounds[0].matches[0];assert.equal((await d.act({type:'override',matchId:m.id,matchVersion:1,score:[11,10],note:'Co-host score'},d.guest)).status,200);assert.equal((await d.act({type:'end'},d.guest)).status,200);
 assert.equal((await d.act({type:'override',matchId:m.id,matchVersion:2,score:[10,11],note:'Corrected after ending'},d.guest)).status,200);assert.equal((await d.act({type:'revokeCohost',organiserId:id})).status,200);assert.equal((await d.read(d.guest)).isHost,false);assert.equal((await d.read(d.guest)).organisers.length,1);assert.equal((await d.act({type:'override',matchId:m.id,matchVersion:3,score:[11,10],note:'No authority'},d.guest)).status,403);
 }finally{d.DB.raw.close();}
});

test('replacing and cancelling independent co-host invitations invalidates old links',async()=>{
 const d=await setup(0);try{
 let link=await d.call(d.host,d.path+'/claim-link',{revision:d.view.revision});const id=link.organiserId,old=link.claim;
 link=await d.call(d.host,d.path+'/claim-link',{organiserId:id,revision:link.session.revision});assert.equal(link.status,200);assert.equal((await d.call(d.guest,d.path+'/claim',{organiserId:id,secret:old,name:'Sam'})).status,403);
 await d.act({type:'revokeCohost',organiserId:id});assert.equal((await d.call(d.guest,d.path+'/claim',{organiserId:id,secret:link.claim,name:'Sam'})).status,403);assert.equal((await d.read()).players.length,0);
 }finally{d.DB.raw.close();}
});

test('old score corrections change standings without changing later matches or allocation counters, even after ending',async()=>{
 const d=await setup();try{for(let i=0;i<3;i++){await d.act({type:'round'});for(const m of d.view.rounds.at(-1).matches)await d.act({type:'submit',matchId:m.id,matchVersion:m.version,score:[11,10]},d.guest);}await d.act({type:'end'});const before=await d.read(),m=before.rounds[0].matches[0];
 const r=await d.act({type:'override',matchId:m.id,matchVersion:m.version,score:[10,11],note:'Correct first round'});assert.equal(r.status,200);assert.deepEqual(r.session.rounds.slice(1),before.rounds.slice(1));assert.deepEqual(r.session.players.map((p:any)=>[p.played,p.rested,p.credit,p.eligible]),before.players.map((p:any)=>[p.played,p.rested,p.credit,p.eligible]));assert.notDeepEqual(r.session.leaderboard,before.leaderboard);assert.equal(r.session.status,'ended');assert.equal((await d.read(await d.device())).rounds.length,3);
 }finally{d.DB.raw.close();}
});

test('leaderboard visibility filters anonymous views after ending and co-hosts receive management standings',async()=>{
 const d=await setup();try{const link=await d.call(d.host,d.path+'/claim-link',{revision:d.view.revision}),cohost=await d.device();await d.call(cohost,d.path+'/claim',{organiserId:link.organiserId,secret:link.claim,name:'Sam'});await d.act({type:'round'});for(const m of d.view.rounds[0].matches)await d.act({type:'submit',matchId:m.id,matchVersion:1,score:[11,m.court===1?6:10]},d.guest);await d.act({type:'end'});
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
  const link=await d.call(d.host,d.path+'/claim-link',{revision:d.view.revision}),id=link.organiserId,cohost=await d.device();const claimed=await d.call(cohost,d.path+'/claim',{organiserId:id,secret:link.claim,name:'Sam'});assert.ok(claimed.session.players.every((p:any)=>typeof p.skill==='number'));
  await d.act({type:'round'});const m=d.view.rounds[0].matches[0];const submitted=await d.act({type:'submit',matchId:m.id,matchVersion:1,score:[11,10]},d.guest);assert.equal(submitted.status,200);privateView(submitted.session);
  await d.act({type:'end'});const viewer=await d.read(d.guest);privateView(viewer);assert.equal(viewer.leaderboard.entries.length,2);assert.equal(viewer.leaderboardLimit,2);
  await d.act({type:'revokeCohost',organiserId:id});privateView(await d.read(cohost));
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

test('host names are required, public and separate from players; organiser names grant no authority',async()=>{
 const d=await setup(4,{hostName:'  Alex   Host  '});try{
  assert.equal(d.view.hostName,'Alex Host');assert.equal(d.view.players.length,4);assert.equal(d.view.myPlayerId,null);assert.deepEqual((await d.read(d.guest)).organisers,[{id:'host',name:'Alex Host',role:'host'}]);
  for(const hostName of [undefined,'','  ',33,'x'.repeat(33)])assert.equal((await d.call(d.host,'sessions',{courts:1,scoring:'15',hostName})).status,400);
  assert.equal((await d.act({type:'organiserName',name:'Imposter'},d.guest)).status,403);
  const link=await d.call(d.host,d.path+'/claim-link',{revision:(await d.read()).revision});await d.call(d.guest,d.path+'/claim',{organiserId:link.organiserId,secret:link.claim,name:'Alex Host'});
  assert.equal((await d.read(d.guest)).isOwner,false);await d.act({type:'organiserName',name:'Sam Helper',organiserId:'host'},d.guest);let v=await d.read();assert.equal(v.organisers[0].name,'Alex Host');assert.equal(v.organisers[1].name,'Sam Helper');
  await d.act({type:'organiserName',name:'Alex Organiser',organiserId:link.organiserId});v=await d.read(d.guest);assert.equal(v.organisers[0].name,'Alex Organiser');assert.equal(v.organisers[1].name,'Sam Helper');assert.equal(v.players.length,4);
  await d.act({type:'end'});assert.equal((await d.act({type:'organiserName',name:'Sam Updated'},d.guest)).status,200);
 }finally{d.DB.raw.close();}
});

test('legacy co-hosts and explicit invitations migrate without changing roster or match history',async()=>{
 const d=await setup(4,{mode:'jumble',totalRounds:3});try{
  await d.act({type:'round'});const row=await d.DB.prepare('SELECT code,state,revision FROM sessions WHERE code = ?').bind(d.view.code).first(),s=JSON.parse(row.state);
  delete s.cohosts;delete s.hostName;s.players[0].owner=s.host;s.players[1].owner=await hash(d.guest.split('=')[1]);s.players[1].cohost=true;s.players[2].claimHash=await hash('legacy-cohost-secret');s.players[2].claimRole='cohost';s.players[3].claimHash=await hash('ordinary-player-secret');
  await d.DB.prepare('UPDATE sessions SET state = ?, revision = revision + 1 WHERE code = ? AND revision = ?').bind(JSON.stringify(s),s.code,row.revision).run();
  const migrated=await d.read(d.guest);assert.equal(migrated.isCohost,true);assert.equal(migrated.organisers[0].name,s.players[0].name);assert.equal(migrated.organisers[1].name,s.players[1].name);assert.deepEqual(migrated.rounds,s.rounds);assert.deepEqual(migrated.upcomingRounds,s.upcomingRounds);assert.equal(migrated.players.length,4);
  const newDevice=await d.device();assert.equal((await d.call(newDevice,d.path+'/claim',{playerId:s.players[3].id,secret:'ordinary-player-secret',name:'No access'})).status,403);
  const accepted=await d.call(newDevice,d.path+'/claim',{playerId:s.players[2].id,secret:'legacy-cohost-secret',name:'New helper'});assert.equal(accepted.status,200);assert.equal(accepted.session.isCohost,true);assert.equal(accepted.session.myPlayerId,null);
  await d.act({type:'revokeCohost',organiserId:s.players[1].id});assert.equal((await d.read(d.guest)).isHost,false);await d.act({type:'organiserName',name:'New host name'});assert.equal((await d.read(d.guest)).isHost,false);
  const saved=await d.DB.prepare('SELECT code,state,revision FROM sessions WHERE code = ?').bind(s.code).first(),stored=JSON.parse(saved.state);assert.ok(stored.players.every((p:any)=>!p.cohost&&!p.claimHash&&!p.claimRole));assert.deepEqual(stored.rounds,s.rounds);assert.deepEqual(stored.upcomingRounds,s.upcomingRounds);
 }finally{d.DB.raw.close();}
});

test('unnamed legacy hosts can add their name; owner recovery preserves names and removes duplicate co-host role',async()=>{
 const d=await setup(0);try{
  let row=await d.DB.prepare('SELECT code,state,revision FROM sessions WHERE code = ?').bind(d.view.code).first(),s=JSON.parse(row.state);delete s.hostName;delete s.cohosts;await d.DB.prepare('UPDATE sessions SET state = ?, revision = revision + 1 WHERE code = ? AND revision = ?').bind(JSON.stringify(s),s.code,row.revision).run();
  assert.equal((await d.read()).organisers[0].name,'');await d.act({type:'organiserName',name:'Club organiser'});
  const link=await d.call(d.host,d.path+'/claim-link',{revision:(await d.read()).revision});await d.call(d.guest,d.path+'/claim',{organiserId:link.organiserId,secret:link.claim,name:'Helper'});
  const recovered=await d.call(d.guest,d.path+'/recover',{secret:d.created.recovery});assert.equal(recovered.session.isOwner,true);assert.equal(recovered.session.organisers.length,1);assert.equal(recovered.session.hostName,'Club organiser');assert.equal((await d.read(d.host)).isHost,false);
 }finally{d.DB.raw.close();}
});

test('competing invitations and claims commit once; extra organiser grants are bounded',async()=>{
 const d=await setup(0);try{
  const revision=d.view.revision,issued=await Promise.all([d.call(d.host,d.path+'/claim-link',{revision}),d.call(d.host,d.path+'/claim-link',{revision})]);assert.deepEqual(issued.map(x=>x.status).sort(),[200,409]);const link=issued.find(x=>x.status===200)!;
  const second=await d.device(),claim={organiserId:link.organiserId,secret:link.claim,name:'Helper'},race=await Promise.all([d.call(d.guest,d.path+'/claim',claim),d.call(second,d.path+'/claim',claim)]);assert.equal(race.filter(x=>x.status===200).length,1);assert.ok(race.some(x=>[403,409].includes(x.status)));assert.equal((await d.read()).organisers.length,2);
  const winner=race[0].status===200?d.guest:second;const next=await d.call(d.host,d.path+'/claim-link',{revision:(await d.read()).revision});assert.equal((await d.call(winner,d.path+'/claim',{organiserId:next.organiserId,secret:next.claim,name:'Duplicate'})).status,409);
  for(let i=2;i<20;i++)assert.equal((await d.call(d.host,d.path+'/claim-link',{revision:(await d.read()).revision})).status,200);assert.equal((await d.call(d.host,d.path+'/claim-link',{revision:(await d.read()).revision})).status,429);
 }finally{d.DB.raw.close();}
});

test('Auto Skill Match ranking persists, respects public privacy and is restricted to hosts',async()=>{
 const d=await setup(8,{mode:'auto_skill',ranking:'strength',leaderboardVisibility:'full'});
 try{
  assert.equal(d.view.ranking,'strength');
  await d.act({type:'round'});
  for(const m of d.view.rounds[0].matches)await d.act({type:'override',matchId:m.id,matchVersion:m.version,score:[11,m.court],note:'Entered'});
  const guest=await d.read(d.guest);
  assert.equal(guest.leaderboard.ranking,'strength');
  assert.ok(guest.leaderboard.entries.every((r:any)=>r.estimate===undefined));
  assert.deepEqual((await d.call(d.guest,d.path+'/display')).display.board,guest.leaderboard);
  const change={type:'leaderboardVisibility',visibility:'top_n',limit:2,fields:{record:false,strength:true}};
  assert.equal((await d.act({...change,ranking:'win_percentage'},d.guest)).status,403);
  assert.equal((await d.act({...change,ranking:'unknown'})).status,400);
  await d.act(change);
  const board=(await d.read(d.guest)).leaderboard;
  assert.equal(board.ranking,'strength');
  assert.equal(board.entries.length,2);
  assert.ok(board.entries.every((row:any)=>row.estimate>3&&row.wins===undefined));
  await d.act({...change,ranking:'win_percentage'});
  assert.equal((await d.read()).ranking,'win_percentage');
 }finally{d.DB.raw.close();}
});

test('strength ranking ignores roster and arrival estimates even when submitted directly',async()=>{
 const d=await setup(4,{ranking:'strength',roster:[1,2,5,6].map((skill,i)=>({name:'Player '+i,skill}))});
 try{
  assert.ok(d.view.players.every((p:any)=>p.initialSkill===3&&p.skill===3));
  await d.act({type:'round'});
  assert.equal((await d.act({type:'addPlayer',name:'Late',skill:5.5})).status,200);
  assert.equal(d.view.players.at(-1).initialSkill,3);
  assert.equal(d.view.players.at(-1).skill,3);
  await d.act({type:'leaderboardVisibility',visibility:'full',ranking:'win_percentage'});
  assert.ok(d.view.players.every((p:any)=>p.initialSkill===3));
 }finally{d.DB.raw.close();}
});

test('changing ranking replays results from equal starts and restores pre-existing seeds privately',async()=>{
 const d=await setup(4,{ranking:'win_percentage',roster:[1,2,5,6].map((skill,i)=>({name:'Player '+i,skill}))});
 try{
  await d.act({type:'round'});
  const m=d.view.rounds[0].matches[0];
  await d.act({type:'override',matchId:m.id,matchVersion:m.version,score:[11,0],note:'Entered'});
  const before=d.view;
  const change={type:'leaderboardVisibility',visibility:'full',ranking:'strength'};
  assert.equal((await d.act(change)).status,200);
  assert.deepEqual(d.view.rounds,before.rounds);
  for(const p of d.view.players){
   assert.equal(p.initialSkill,3);
   assert.equal(p.skill,m.teams[0].includes(p.id)?3.12:2.88);
  }
  assert.ok(!(JSON.stringify(await d.read(d.guest))).includes('savedStartingSkill'));
  await d.act({type:'leaderboardVisibility',visibility:'off'});
  assert.deepEqual(d.view.players.map((p:any)=>p.initialSkill),[3,3,3,3]);
  await d.act({...change,ranking:'win_percentage'});
  assert.deepEqual(d.view.players,before.players);
  assert.deepEqual(d.view.rounds,before.rounds);
 }finally{d.DB.raw.close();}
});

test('court display can hide and reveal the board independently during play and after ending',async()=>{
 const d=await setup(8,{leaderboardVisibility:'top_n',leaderboardLimit:2,leaderboardFields:{record:true,strength:true}});
 const display=async()=> (await d.call(d.guest,d.path+'/display')).display;
 const toggle=(show:boolean)=>({type:'displayLeaderboard',show});
 try{
  await d.act({type:'round'});
  for(const m of d.view.rounds[0].matches)await d.act({type:'override',matchId:m.id,matchVersion:m.version,score:[11,m.court],note:'Recorded'});
  const visible=await display();
  assert.equal(visible.board.entries.length,2);
  assert.equal((await d.act(toggle(false),d.guest)).status,403);
  assert.equal((await d.act({type:'displayLeaderboard',show:'false'})).status,400);
  assert.equal((await d.act(toggle(false))).status,200);
  assert.deepEqual(await display(),{...visible,board:null});
  assert.deepEqual((await d.read(d.guest)).leaderboard,visible.board);
  assert.equal((await d.read()).leaderboard.entries.length,8);
  await d.act(toggle(true));
  assert.deepEqual(await display(),visible);
  await d.act(toggle(false));
  await d.act({type:'end'});
  assert.equal(d.view.status,'ended');
  assert.equal((await display()).board,null);
  assert.equal((await d.act(toggle(true))).status,200);
  assert.deepEqual((await display()).board,visible.board);
  await d.act({type:'leaderboardVisibility',visibility:'none'});
  assert.equal((await display()).board,null);
 }finally{d.DB.raw.close();}
});

test('court display can start hidden without hiding participant results',async()=>{
 const d=await setup(8,{displayLeaderboard:false,leaderboardVisibility:'full'});
 try{
  assert.equal((await d.call(d.host,d.path+'/display')).display.board,null);
  assert.ok((await d.read(d.guest)).leaderboard);
 }finally{d.DB.raw.close();}
});

test('full leaderboard blur withholds ranked data on display and player views, with host reveal',async()=>{
 const d=await setup(12,{courts:3,leaderboardVisibility:'full_blur'});
 try{
  assert.deepEqual(d.view.leaderboardFields.blur,{top:3,bottom:3});
  await d.act({type:'round'});
  for(const m of d.view.rounds[0].matches)await d.act({type:'override',matchId:m.id,matchVersion:m.version,score:[11,m.court],note:'Recorded'});
  const original=d.view.leaderboard.entries;
  assert.equal(original.length,12);
  const publicBoard=async()=> (await d.read(d.guest)).leaderboard;
  const display=async()=> (await d.call(d.host,d.path+'/display')).display.board;
  const board=await publicBoard();
  assert.deepEqual(board.entries,original.slice(4,8));
  assert.deepEqual(await display(),board);
  const change=(top:number,bottom:number)=>({type:'leaderboardVisibility',visibility:'full_blur',fields:{record:false,strength:false,blur:{top,bottom}}});
  assert.equal((await d.act(change(2,0),d.guest)).status,403);
  for(const counts of [[-1,2],[1,201],[0,0],[1.2,3]])assert.equal((await d.act(change(counts[0],counts[1]))).status,400);
  assert.equal((await d.act(change(2,0))).status,200);
  const updated=await publicBoard();
  assert.equal(updated.entries.length,10);
  assert.equal(updated.entries[0].wins,undefined);
  assert.deepEqual(await display(),updated);
  await d.act({type:'end'});
  await d.act({type:'leaderboardVisibility',visibility:'full'});
  assert.equal((await display()).entries.length,12);
  assert.equal((await publicBoard()).blur,undefined);
  assert.deepEqual(d.view.leaderboard.entries,original);
 }finally{d.DB.raw.close();}
});

for(const mode of ['americano','mexicano']){
 test(mode+' awards scheduled rests once, after validation, including in final standings',async()=>{
  const d=await setup(5,{mode,courts:1,scoring:'fixed',leaderboardVisibility:'full',totalRounds:2});
  try{
   assert.equal(d.view.fixedPoints,16);
   assert.equal(d.view.restPoints,9);
   assert.equal(d.view.upcomingRounds.length,mode==='americano'?2:0);
   await d.act({type:'round'});
   const first=d.view.rounds[0],m=first.matches[0],bye=first.resting[0];
   const submit={type:'submit',matchId:m.id,matchVersion:1};
   assert.equal((await d.act({...submit,score:[10,7]},d.guest)).status,400);
   assert.equal((await d.act({...submit,score:[10,6]},d.guest)).status,200);
   assert.equal(d.view.leaderboard.entries.length,0);
   const settings={type:'settings',title:'Social',mode,scoring:'fixed',courts:1,totalRounds:2};
   assert.equal((await d.act({...settings,restPoints:8})).status,400);
   assert.equal((await d.act({...settings,scoring:'15'})).status,400);
   await d.act({type:'round'});
   const rows=d.view.leaderboard.entries;
   assert.deepEqual(rows.map((e:any)=>e.totalPoints),[10,10,9,6,6]);
   assert.equal(rows[2].playerId,bye);
   assert.equal(rows[2].games,0);
   assert.equal(rows[2].restCredit,9);
   assert.ok(d.view.leaderboard.points);
   assert.deepEqual((await d.call(d.guest,d.path+'/display')).display.board,(await d.read(d.guest)).leaderboard);
   const second=d.view.rounds[1];
   assert.notEqual(second.resting[0],bye);
   assert.equal((await d.act({type:'override',matchId:m.id,matchVersion:d.view.rounds[0].matches[0].version,score:[8,8],note:'Correct tie'})).status,200);
   assert.deepEqual(d.view.rounds[1],second);
   assert.deepEqual(d.view.leaderboard.entries.map((e:any)=>e.totalPoints),[9,8,8,8,8]);
   await d.act({...submit,matchId:second.matches[0].id,score:[15,1]},d.guest);
   assert.equal((await d.act({type:'round'})).status,400);
   assert.equal((await d.act({type:'end'})).status,200);
   assert.equal(d.view.leaderboard.entries.reduce((n:number,row:any)=>n+row.totalPoints,0),82);
   assert.ok(summaryRows(d.view)[0].includes('Rest points'));
  }finally{d.DB.raw.close();}
 });
 test(mode+' supports first to 15, custom rest credit and no credit for breaks',async()=>{
  const d=await setup(6,{mode,courts:1,scoring:'15',restPoints:7,leaderboardVisibility:'full'});
  try{
   const absent=d.view.players[0].id;
   await d.act({type:'availability',playerId:absent,status:'break'});
   await d.act({type:'round'});
   const match=d.view.rounds[0].matches[0];
   const save={type:'override',matchId:match.id,matchVersion:1,note:'Recorded score'};
   for(const score of [[14,13],[15,15],[16,14]])assert.equal((await d.act({...save,score})).status,400);
   assert.equal((await d.act({...save,score:[14,15]})).status,200);
   await d.act({type:'addPlayer',name:'Late'});
   assert.deepEqual(d.view.leaderboard.entries.map((e:any)=>e.totalPoints),[15,15,14,14,7]);
   assert.ok(!d.view.leaderboard.entries.some((e:any)=>e.playerId===absent));
   await d.act({...save,type:'void',matchVersion:2,note:'Entire round cancelled'});
   assert.equal(d.view.leaderboard.entries.length,0);
  }finally{d.DB.raw.close();}
 });
}
