import {optimise,objective,fit} from '../src/engine/balanced';
import {makePlayer} from '../src/engine/session';
import {allocateRound,random} from '../src/engine/scheduler';
import {calculateLeaderboard} from '../src/engine/leaderboard';
import type {Session,Round} from '../src/engine/types';
const runs=Number(process.argv[2]??1),iterations=Number(process.argv[3]??3000);
const rows=[] as Record<string,any>[];
const avg=(v:number[])=>v.reduce((a,b)=>a+b,0)/v.length;
for(const n of [14,15])for(const scenario of ['similar','wide','inaccurate','unknown','star','novice'])
for(let run=0;run<runs;run++){
 const seed=[n,scenario,run].join('/'),rng=random(seed);
 const x=Array.from({length:n},(_,i)=>scenario==='star'&&i===0?6:scenario==='novice'&&i===0?-6:(rng()-.5)*(scenario==='similar'?1.5:6));
 const players=x.map((v,i)=>({...makePlayer('P'+i,3+(scenario==='inaccurate'?(rng()-.5)*6:v)/4,1,1),id:String(i),unseeded:scenario==='unknown'}));
 const best=x.indexOf(Math.max(...x)),top=x.map((_,i)=>i).sort((i,j)=>x[j]-x[i]).slice(0,3);
 for(const noise of [1,1.8])for(const mode of ['random','greedy','static','adaptive','original']){
  const s:Session={code:'TEST23',seed,mode:'balanced',players:structuredClone(players),courts:3,totalRounds:12,host:'test',recoveryHash:'',createdAt:1,title:'Test',scoring:'15',rounds:[],audit:[],status:'live'};
  const times:number[]=[];
  for(let r=1;r<=11;r++){
   const start=performance.now();
   if(r===1||mode==='adaptive'||mode==='original')s.upcomingRounds=optimise(s,r,{iterations:mode==='random'||mode==='greedy'?0:iterations,...(mode==='original'?{ridge:4,partner:.2,opponent:.1,competition:.10,next:.05}:{})}).rounds;
   const round:Round=s.upcomingRounds!.shift()!;
   if(mode==='greedy'){
    const est=fit(s),ids=round.matches.flatMap(m=>m.teams.flat()).sort((a,b)=>est[+a]-est[+b]);
    round.matches.forEach((m,i)=>{const [a,b,c,d]=ids.slice(i*4,i*4+4);m.teams=[[a,d],[b,c]];});
   }
   times.push(performance.now()-start);
   allocateRound(s.players,round,r);s.rounds.push(round);
   for(const m of round.matches){
    const [a,b,c,d]=m.teams.flat().map(Number),p=1/(1+Math.exp(-(x[a]+x[b]-x[c]-x[d])/(14*noise)));
    const rand=random(seed+'/'+r+'/'+m.court),score:[number,number]=[0,0];
    while(Math.max(...score)<15)score[rand()<p?0:1]++;
    m.status='confirmed';m.score=score;
   }
   if(r<9)continue;
   const board=calculateLeaderboard(s),rank=x.map((_,i)=>board.find(p=>p.playerId===String(i))!.rank);
   let concordance=0;
   x.forEach((v,i)=>{for(let j=0;j<i;j++)concordance+=Math.sign((v-x[j])*(rank[j]-rank[i]));});
   const model=objective(x),slots=s.rounds.map(t=>t.matches.flatMap(m=>m.teams.flat().map(Number)));
   model.evaluate(slots,slots.length);
   const stats=model.diagnostics(),gaps=stats.map(a=>Math.abs(a.scheduled-a.baseline)*100),games=players.map((_,i)=>s.players[i].played);
   const margins=s.rounds.flatMap(t=>t.matches.map(m=>{
    const [a,b,c,d]=m.teams.flat().map(Number);return Math.abs(model.prob(a,b,c,d)-.5)>.3?1:0;
   }));
   rows.push({mode,n,scenario,run,noise,r,kendall:2*concordance/n/(n-1),winner:Number(rank[best]===1),
    top3:top.filter(i=>rank[i]<=3).length/3,meanGap:avg(gaps),worstGap:Math.max(...gaps),
    pointsGap:avg(stats.map((a,i)=>Math.abs(a.partner-2*a.opponent+(avg(x)*n-x[i])/(n-1)))),
    partners:avg(stats.map(a=>a.uniquePartners)),opponents:avg(stats.map(a=>a.uniqueOpponents)),
    blowouts:avg(margins),disparity:Math.max(...games)-Math.min(...games),ms:avg(times)});
  }
 }
}
if(process.argv.includes('--json'))console.log(JSON.stringify(rows));
else console.table(['random','greedy','static','adaptive','original'].map(mode=>{
 const selected=rows.filter(r=>r.mode===mode);
 return {mode,...Object.fromEntries(Object.keys(rows[0]).slice(6).map(k=>[k,Number(avg(selected.map(r=>r[k])).toFixed(3))]))};
}));
