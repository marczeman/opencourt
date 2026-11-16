import {schedule} from '../src/engine/scheduler';
import {makePlayer} from '../src/engine/session';
import type {Round} from '../src/engine/types';
const count=Number(process.argv[2]||17),courts=Number(process.argv[3]||3),roundCount=Number(process.argv[4]||20),seed=process.argv[5]||'simulation';
if(!Number.isInteger(count)||count<4||count>200||!Number.isInteger(courts)||courts<1||courts>8||!Number.isInteger(roundCount)||roundCount<1||roundCount>300)throw new Error('Use: pnpm simulate <players 4–200> <courts 1–8> <rounds 1–300> [seed]');
const players=Array.from({length:count},(_,i)=>({...makePlayer(`Player ${i+1}`,2+(i%7)*.5,1,0),id:`p${i}`})),history:Round[]=[];
for(let r=0;r<roundCount;r++)history.push(schedule(players,courts,history,seed,r*60000));
console.table(players.map(p=>({player:p.name,skill:p.skill,played:p.played,rested:p.rested,eligible:p.eligible,opportunityDebt:Number(p.credit.toFixed(3))})));
console.log(`${roundCount} rounds, ${count} players, ${courts} courts. Game spread: ${Math.max(...players.map(p=>p.played))-Math.min(...players.map(p=>p.played))}. Seed: ${seed}`);
