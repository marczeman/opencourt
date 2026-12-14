import test from 'node:test';
import assert from 'node:assert/strict';
import {compactNumbers,layoutSchedule,scheduleDocument,sessionJoinUrl} from '../src/schedule-document';
import {makePlayer,publicView} from '../src/engine/session';
import type {Round,Session} from '../src/engine/types';

function fixture(count=14,courts=3,totalRounds=8){
 const players=Array.from({length:count},(_,i)=>({...makePlayer(`Player ${i+1}`,3,1,0),id:`p${i+1}`}));
 const plan:Round[]=Array.from({length:totalRounds},(_,r)=>{
  const ordered=players.map((_,i)=>players[(i+r*4)%count].id),playing=Math.min(courts,Math.floor(count/4))*4;
  return {number:r+1,startedAt:0,eligible:ordered,resting:ordered.slice(playing),matches:Array.from({length:playing/4},(_,c)=>({id:`r${r}c${c}`,court:c+1,teams:[ordered.slice(c*4,c*4+2),ordered.slice(c*4+2,c*4+4)],status:'scheduled',version:1}))};
 });
 const session:Session={code:'ABC234',title:'Sunday open play',host:'host-secret',hostName:'Private organiser',recoveryHash:'recovery-secret',courts,scoring:'15',mode:'jumble',recordScores:false,totalRounds,seed:'private-seed',status:'lobby',players,rounds:[],upcomingRounds:plan,audit:[],createdAt:0};
 return publicView(session,'host-secret',7);
}

test('export includes past, current and future matches once with a stable numbered roster',()=>{
 const v=fixture();v.status='live';v.rounds=v.upcomingRounds!.slice(0,2);v.rounds.forEach(r=>r.startedAt=1000);
 v.rounds[0].matches[0].teams=[['p1','p4'],['p7','p12']];
 v.upcomingRounds![0]={...v.upcomingRounds![0],matches:[]}; // Stale planned copy must not overwrite played games.
 const original=JSON.stringify(v),doc=scheduleDocument(v,'https://open-court-play.marczeman.chatgpt.site');
 assert.equal(doc.rounds.length,8);assert.equal(doc.rounds[0].matches[1],'1 & 4 vs 7 & 12');
 assert.deepEqual(doc.rounds.filter(r=>r.current).map(r=>r.number),[2]);
 assert.deepEqual(doc.players.map(p=>p.number),Array.from({length:14},(_,i)=>i+1));
 assert.equal(doc.rounds[0].resting,'13, 14');assert.equal(JSON.stringify(v),original);
 for(const secret of ['host-secret','recovery-secret','private-seed','Private organiser','initialSkill','skill'])assert.ok(!JSON.stringify(doc).includes(secret));
});

test('join QR always uses the public entry URL without invitation or recovery credentials',()=>{
 assert.equal(sessionJoinUrl('ABC234','https://example.org/?host=secret#claim=private'),'https://example.org/?join=ABC234');
 assert.equal(sessionJoinUrl('ABC234','http://127.0.0.1:5173/'),'https://open-court-play.marczeman.chatgpt.site/?join=ABC234');
 assert.throws(()=>sessionJoinUrl('ABC234','javascript:alert(1)'),/browser/);
 assert.throws(()=>sessionJoinUrl('invalid','https://example.org'),/session code/);
});

test('departures, late arrivals, changed courts, voids and ended sessions preserve the actual plan',()=>{
 const v=fixture(14,3,8);v.players[1].status='left';v.players[2].status='break';
 v.players.push({...makePlayer('New arrival',4,3,0),id:'late'});
 v.rounds=v.upcomingRounds!.slice(0,2);v.upcomingRounds=v.upcomingRounds!.slice(2);
 v.upcomingRounds.forEach(r=>{r.matches=r.matches.slice(0,1);r.matches[0].teams[0][0]='late';r.resting=['p4','p5','p6'];});
 v.courts=1;v.rounds[0].matches[0].status='void';
 const doc=scheduleDocument(v,'https://example.org');
 assert.equal(doc.players[1].number,2);assert.equal(doc.players.at(-1)?.number,15);
 assert.deepEqual(doc.courts,[1,2,3]);assert.match(doc.rounds[0].matches[1],/\(void\)$/);
 assert.match(doc.rounds[2].matches[1],/^15 & /);assert.equal(doc.rounds[2].resting,'4-6');
 v.status='ended';v.upcomingRounds=[];
 const ended=scheduleDocument(v,'https://example.org');assert.equal(ended.rounds.length,2);assert.ok(ended.rounds.every(r=>!r.current));
});

test('empty and unavailable schedules report a clear error instead of generating a misleading sheet',()=>{
 const v=fixture();v.mode='auto_skill';assert.throws(()=>scheduleDocument(v,'https://example.org'),/Jumble/);
 v.mode='jumble';v.upcomingRounds=[];assert.throws(()=>scheduleDocument(v,'https://example.org'),/no scheduled rounds/);
 const changed=fixture();changed.players.pop();assert.throws(()=>scheduleDocument(changed,'https://example.org'),/roster changed/);
 assert.equal(compactNumbers([8,6,5,7,2,1,2,10]),'1, 2, 5-8, 10');
});

test('A4 layout retains all rounds and name text within the page across supported court counts',()=>{
 const measure=(text:string,size:number)=>Array.from(text).length*size*.62;
 for(const count of [4,9,14,24,40])for(const courts of [1,3,8])for(const rounds of [1,8,20,50]){
  const v=fixture(count,courts,rounds);
  v.players[0].name='Alexandra Catherine Montgomery';v.players[1].name='Zoë 李明';
  const doc=scheduleDocument(v,'https://example.org'),layout=layoutSchedule(doc,measure);
  assert.equal(Math.min(layout.width,layout.height),595.276);assert.equal(Math.max(layout.width,layout.height),841.89);
  assert.ok(layout.bottom<layout.height-40);assert.ok(layout.qr.size>=72);
  const text=layout.items.filter(i=>i.kind==='text');
  assert.ok(text.some(i=>i.text===String(rounds)));assert.ok(text.some(i=>i.text.includes('Zoë')));
  for(const item of layout.items){assert.ok(item.x>=0&&item.y>=0);if(item.kind==='rect'){assert.ok(item.x+item.width<=layout.width);assert.ok(item.y+item.height<=layout.height);}else{assert.ok(item.y<layout.height);assert.ok(item.x+measure(item.text,item.size)<=layout.width+1,`${count}/${courts}/${rounds}: ${item.text}`);}}
 }
});
