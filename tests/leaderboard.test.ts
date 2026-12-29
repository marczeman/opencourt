import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateLeaderboard,leaderboardView} from '../src/engine/leaderboard';
import {makePlayer,applyAction,publicView} from '../src/engine/session';
import type {Match,Session} from '../src/engine/types';

function fixture(matches:{teams:[string[],string[]];score:[number,number];status?:Match['status']}[],names='abcdefgh'):Session{
 return {code:'ABC234',title:'Standings',host:'host',recoveryHash:'secret',courts:2,scoring:'timed',leaderboardVisibility:'top_half',seed:'rank',status:'live',createdAt:1000,audit:[],players:[...names].map(id=>({...makePlayer(id,3,1,1000,id),id})),rounds:matches.map((m,i)=>({number:i+1,startedAt:1000+i,scoring:'timed',matches:[{id:'m'+i,court:1,version:1,status:'confirmed',...m}],resting:[],eligible:m.teams.flat()}))};
}
const game=(a:string,b:string,score:[number,number],status:Match['status']='confirmed')=>({teams:[[...a],[...b]] as [string[],string[]],score,status});

test('Leaderboard standings use win percentage before average point difference, with shared ranks',()=>{
 const s=fixture([game('ab','cd',[11,10]),game('ae','cf',[11,6]),game('be','df',[11,1]),game('gh','ac',[11,10])]);
 const rows=calculateLeaderboard(s),at=(id:string)=>rows.find(r=>r.playerId===id)!;
 assert.deepEqual(rows.map(r=>r.playerId),['e','b','g','h','a','c','d','f']);
 assert.equal(at('a').wins,2);assert.equal(at('a').games,3);assert.ok(at('g').rank<at('a').rank,'one win from one game outranks two from three');
 assert.equal(at('e').averagePointDifference,7.5);assert.equal(at('b').averagePointDifference,5.5);
 assert.equal(at('g').rank,3);assert.equal(at('h').rank,3);assert.equal(at('a').rank,5);
 assert.equal(at('a').pointsFor,32);assert.equal(at('a').pointsAgainst,27);
});

test('point difference is averaged across games; equal ratios share a rank with unequal game counts',()=>{
 const s=fixture([game('ab','cd',[11,6]),game('ef','gh',[11,7]),game('ef','gh',[11,7])]);
 let rows=calculateLeaderboard(s);assert.deepEqual(rows.slice(0,4).map(r=>r.playerId),['a','b','e','f']);
 assert.equal(rows[0].games,1);assert.equal(rows[2].games,2);assert.equal(rows[0].averagePointDifference,5);assert.equal(rows[2].averagePointDifference,4);
 s.rounds[2].matches[0].score=[11,5];rows=calculateLeaderboard(s);assert.ok(rows.slice(0,4).every(r=>r.rank===1&&r.averagePointDifference===5));
});

test('pending, disputed, voided games and unplayed roster members do not create ranks; timed draws do',()=>{
 const s=fixture([game('ab','cd',[8,8]),game('ef','gh',[11,2],'pending'),game('ef','gh',[11,2],'disputed'),game('ef','gh',[11,2],'void')]);
 const rows=calculateLeaderboard(s);assert.equal(rows.length,4);
 assert.ok(rows.every(r=>r.games===1&&r.draws===1&&r.wins===0&&r.losses===0&&r.winPercentage===0&&r.rank===1));
 s.players.forEach(p=>{p.played=30;p.rested=5;p.status='left';});assert.deepEqual(calculateLeaderboard(s),rows,'availability and allocation counts do not alter confirmed results');
});

test('top half never reveals lower rows or splits a rank group; odd ranked counts round up',()=>{
 const s=fixture([game('ab','cd',[11,6]),game('ef','gh',[11,10])]);
 assert.deepEqual(leaderboardView(s,false)!.entries.map(r=>r.playerId),['a','b','e','f']);
 assert.equal(leaderboardView(s,true)!.entries.length,8);
 const tie=fixture([game('ab','cd',[8,8]),game('ef','gh',[8,8])]);
 assert.deepEqual(leaderboardView(tie,false),{entries:[],hasResults:true,cutoffTied:true});
 const odd=fixture([game('ab','cd',[11,6]),game('ae','bc',[11,10])],'abcde');
 const board=leaderboardView(odd,false)!;assert.equal(board.entries.length,3);assert.deepEqual(board.entries.map(r=>r.playerId),['a','e','b']);
});

test('no results stays empty, hidden boards are omitted, and legacy sessions default to hidden',()=>{
 const s=fixture([]);assert.deepEqual(leaderboardView(s,false),{entries:[],hasResults:false,cutoffTied:false});
 s.leaderboardVisibility='none';assert.equal(publicView(s,'a',1).leaderboard,null);assert.ok(publicView(s,'host',1).leaderboard);
 delete s.leaderboardVisibility;assert.equal(publicView(s,'a',1).leaderboard,null);assert.equal(publicView(s,'host',1).leaderboardVisibility,'none');
});

test('host corrections and voids recompute rankings without mutating session data',()=>{
 const s=fixture([game('ab','cd',[11,10])]);const before=structuredClone(s);calculateLeaderboard(s);assert.deepEqual(s,before);
 const corrected=applyAction(s,'host',{type:'override',matchId:'m0',matchVersion:1,score:[10,11],note:'Corrected score'});
 assert.deepEqual(calculateLeaderboard(corrected).slice(0,2).map(r=>r.playerId),['c','d']);
 const voided=applyAction(corrected,'host',{type:'void',matchId:'m0',matchVersion:2,note:'Game not completed'});assert.deepEqual(calculateLeaderboard(voided),[]);
});

test('visibility is host-only, validates values and can change after the session ends without changing results',()=>{
 const s=fixture([game('ab','cd',[11,10])]);s.status='ended';
 assert.throws(()=>applyAction(s,'a',{type:'leaderboardVisibility',visibility:'full',isHost:true}),/Only the host/);
 assert.throws(()=>applyAction(s,'host',{type:'leaderboardVisibility',visibility:'secret'}),/Choose a leaderboard/);
 const changed=applyAction(s,'host',{type:'leaderboardVisibility',visibility:'none'});
 assert.deepEqual(changed.rounds,s.rounds);assert.equal(changed.status,'ended');assert.equal(publicView(changed,'a',2).leaderboard,null);
 assert.equal(publicView(changed,'host',2).leaderboard!.entries.length,4);
});

test('Top N caps visible players without splitting tied groups and keeps full management standings',()=>{
 const s=fixture([game('ab','cd',[11,6]),game('ef','gh',[11,10])]);s.leaderboardVisibility='top_n';
 for(const [limit,expected] of [[1,0],[2,2],[3,2],[4,4],[7,6],[8,8],[200,8]]){
  s.leaderboardLimit=limit;const board=leaderboardView(s,false)!;assert.equal(board.entries.length,expected);assert.ok(board.entries.length<=limit);assert.equal(board.cutoffTied,expected<Math.min(limit,8));assert.equal(leaderboardView(s,true)!.entries.length,8);
 }
 s.leaderboardLimit=3;assert.deepEqual(leaderboardView(s,false)!.entries.map(r=>r.playerId),['a','b']);
 s.rounds=[];assert.deepEqual(leaderboardView(s,false),{entries:[],hasResults:false,cutoffTied:false});
});

test('Top N settings validate bounds and persist after ending without changing historical data',()=>{
 const s=fixture([game('ab','cd',[11,10])]);s.status='ended';
 for(const limit of [0,201,1.5,NaN,'4',null])assert.throws(()=>applyAction(s,'host',{type:'leaderboardVisibility',visibility:'top_n',limit:limit===null?'':limit}));
 const changed=applyAction(s,'host',{type:'leaderboardVisibility',visibility:'top_n',limit:2});assert.equal(changed.leaderboardLimit,2);assert.deepEqual(changed.rounds,s.rounds);assert.equal(publicView(changed,'a',2).leaderboard!.entries.length,2);
 assert.throws(()=>applyAction(s,'a',{type:'leaderboardVisibility',visibility:'top_n',limit:200,isHost:true}),/Only the host/);
});

test('strength ranks by displayed hundredths, then win percentage and average margin before clipping',()=>{
 const s=fixture([game('ab','cd',[15,10]),game('ef','gh',[15,14])]);
 s.mode='auto_skill';
 s.players[2].skill=3.3;
 s.players[3].skill=3.003;
 s.players[4].skill=3.004;
 const before=structuredClone(s);
 const ranked=applyAction(s,'host',{type:'leaderboardVisibility',visibility:'top_n',limit:3,ranking:'strength'},1200);
 assert.deepEqual(leaderboardView(ranked,false)?.entries.map(r=>[r.playerId,r.rank]),[['c',1],['a',2],['b',2]]);
 assert.deepEqual(ranked.rounds,before.rounds);
 assert.deepEqual(ranked.players,before.players);
 assert.equal(calculateLeaderboard(s)[0].playerId,'a');
 assert.throws(()=>applyAction({...s,mode:'jumble'},'host',{type:'leaderboardVisibility',visibility:'full',ranking:'strength'},1200));
});

test('blur masks whole tied groups, never duplicates overlapping rows and supports a single end',()=>{
 const s=fixture([game('ab','cd',[15,5]),game('ef','gh',[15,10])]);
 s.leaderboardVisibility='full_blur';
 function board(top:number,bottom:number){
  s.leaderboardFields={record:true,strength:false,blur:{top,bottom}};
  return leaderboardView(s,false)!;
 }
 const middle=board(1,1);
 assert.deepEqual(middle.blur,{top:2,bottom:2});
 assert.deepEqual(middle.entries.map(r=>[r.playerId,r.rank]),[['e',3],['f',3],['g',5],['h',5]]);
 assert.equal(board(0,3).entries.length,4);
 assert.equal(board(3,0).entries.length,4);
 const overlap=board(7,6);
 assert.equal(overlap.entries.length,0);
 assert.equal(overlap.blur!.top+overlap.blur!.bottom,8);
 assert.ok(overlap.hasResults);
 assert.equal(leaderboardView(s,true)?.entries.length,8);
 assert.equal(leaderboardView(s,true)?.blur,undefined);
});
