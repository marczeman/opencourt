import test from 'node:test';
import assert from 'node:assert/strict';
import {makePlayer} from '../src/engine/session';
import {schedule} from '../src/engine/scheduler';
import {pointTotals} from '../src/engine/points';
import type {Round} from '../src/engine/types';

const roster=(n:number)=>Array.from({length:n},(_,i)=>({...makePlayer('Player '+i,3,1,0),id:String(i)}));
test('Americano pairs everyone exactly once in a full rotation',()=>{
 for(const n of [4,8,12,16,20,24,28,32]){
  const players=roster(n),rounds:Round[]=[],pairs=new Set<string>();
  for(let i=1;i<n;i++){
   const r=schedule(players,n/4,rounds,'cycle',i,'americano');
   for(const m of r.matches)for(const t of m.teams)pairs.add([...t].sort().join('/'));
   rounds.push(r);
  }
  assert.equal(pairs.size,n*(n-1)/2);
 }
});
for(const mode of ['mexicano','americano'] as const)test(mode+' keeps court time fair across varied group sizes and scores',()=>{
 for(let n=4;n<=40;n++)for(let courts=1;courts<=8;courts++){
  const players=roster(n),rounds:Round[]=[];
  for(let i=0;i<12;i++){
   const r=schedule(players,courts,rounds,'social',i,mode);
   const ids=r.matches.flatMap(m=>m.teams.flat());
   assert.equal(ids.length,Math.min(Math.floor(n/4),courts)*4);
   assert.equal(new Set([...ids,...r.resting]).size,n);
   assert.equal(ids.length+r.resting.length,n);
   if(mode==='mexicano'){
    const points=pointTotals(rounds);
    const sequence=r.matches.flatMap(({teams:[a,b]})=>[a[0],b[0],a[1],b[1]]).map(id=>points.get(id)?.totalPoints??0);
    assert.deepEqual(sequence,[...sequence].sort((a,b)=>b-a));
   }
   for(const m of r.matches){m.status='confirmed';m.score=[8+m.court,8-m.court];}
   rounds.push(r);
   const games=players.map(p=>p.played);
   assert.ok(Math.max(...games)-Math.min(...games)<=1);
  }
 }
});
