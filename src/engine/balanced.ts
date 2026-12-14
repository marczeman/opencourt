import {random,schedule} from './scheduler';
import type {Round,Session} from './types';

export const defaults={
 ridge:12,scale:4,temperature:3.5,iterations:3000,ms:Infinity,
 advantage:.4,exposure:.2,partner:.5,opponent:.2,competition:.04,next:.015,
 worst:.5,advUnit:.1,spreadFloor:1,band:.2,blowoutUnit:.15,
 finish:[.25,.5,.25]
};
type Options=Partial<typeof defaults>;
const mean=(xs:number[])=>xs.reduce((a,b)=>a+b,0)/(xs.length||1);
const slots=(r:Round)=>r.matches.flatMap(m=>m.teams.flat());
const indices=(s:Session)=>new Map(s.players.map((p,i)=>[p.id,i]));

// Solve the positive definite normal equations by elimination and back substitution.
export function fit(s:Session,options:Options={}){
 const {ridge,scale}={...defaults,...options},n=s.players.length,ids=indices(s);
 const center=mean(s.players.filter(p=>!p.unseeded).map(p=>p.initialSkill));
 const b=s.players.map(p=>p.unseeded?0:(p.initialSkill-center)*scale*ridge);
 const a=b.map((_,i)=>{const row=new Float64Array(n);row[i]=ridge;return row;});
 for(const r of s.rounds)for(const m of r.matches){
  if(m.status!=='confirmed'||!m.score)continue;
  const q=m.teams.flat().map(id=>ids.get(id)!);
  for(let i=0;i<4;i++){
   b[q[i]]+=(i<2?1:-1)*(m.score[0]-m.score[1]);
   for(let j=0;j<4;j++)a[q[i]][q[j]]+=(i<2)===(j<2)?1:-1;
  }
 }
 for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){
  const f=a[j][i]/a[i][i];if(!f)continue;
  b[j]-=f*b[i];for(let k=i+1;k<n;k++)a[j][k]-=f*a[i][k];
 }
 for(let i=n-1;i>=0;i--){
  for(let j=i+1;j<n;j++)b[i]-=a[i][j]*b[j];
  b[i]/=a[i][i];
 }
 return b;
}

export function predictionModel(x:number[],temperature=3.5){
 const n=x.length,base=x.map(()=>0),rng=random('baseline');
 const cache=n<=24?new Float64Array(n**4):null;
 const idx=(a:number,b:number,c:number,d:number)=>((a*n+b)*n+c)*n+d;
 const predict=(a:number,b:number,c:number,d:number)=>1/(1+Math.exp(-(x[a]+x[b]-x[c]-x[d])/temperature));
 if(cache){
  for(let a=0;a<n;a++)for(let b=0;b<n;b++)if(a!==b)
   for(let c=0;c<n;c++)if(c!==a&&c!==b)
    for(let d=c+1;d<n;d++)if(d!==a&&d!==b){
     const p=predict(a,b,c,d);
     cache[idx(a,b,c,d)]=cache[idx(a,b,d,c)]=p;
     base[a]+=p/((n-1)*(n-2)*(n-3)/2);
    }
 }else{
  // Bounded reproducible sampling for large rosters avoids O(n^4) memory.
  const draw=()=>Math.floor(rng()*n);
  for(let i=0;i<n;i++)for(let k=0;k<1024;){
   const b=draw(),c=draw(),d=draw();
   if(i===b||i===c||i===d||b===c||b===d||c===d)continue;
   base[i]+=predict(i,b,c,d)/1024;k++;
  }
 }
 return {base,prob:cache?(a:number,b:number,c:number,d:number)=>cache[idx(a,b,c,d)]:predict};
}

export function objective(x:number[],options:Options={}){
 const cfg={...defaults,...options},n=x.length,avg=mean(x);
 const spread=Math.max(cfg.spreadFloor,Math.sqrt(mean(x.map(v=>(v-avg)**2))));
 const ref=x.map(v=>(avg*n-v)/Math.max(1,n-1));
 const {base,prob}=predictionModel(x,cfg.temperature);
 const games=new Int32Array(n),win=new Float64Array(n),partners=new Float64Array(n),opponents=new Float64Array(n);
 const P=new Int16Array(n*n),O=new Int16Array(n*n);
 const cost={advantage:0,exposure:0,partner:0,opponent:0,competition:0,next:0};
 const pair=(i:number,j:number)=>i<j?i*n+j:j*n+i;
 function evaluate(rows:number[][],done:number){
  games.fill(0);win.fill(0);partners.fill(0);opponents.fill(0);P.fill(0);O.fill(0);
  let rp=0,ro=0,matches=0,comp=0,next=0,value=0,weights=0;
  for(const key of Object.keys(cost) as (keyof typeof cost)[])cost[key]=0;
  for(let r=0;r<rows.length;r++){
   const q=rows[r];
   for(let j=0;j<q.length;j+=4){
    const a=q[j],b=q[j+1],c=q[j+2],d=q[j+3],p=prob(a,b,c,d);
    const penalty=(Math.max(0,Math.abs(p-.5)-cfg.band)/cfg.blowoutUnit)**2;
    matches++;comp+=penalty;if(r===done)next+=penalty/(q.length/4);
    rp+=P[pair(a,b)]++ + P[pair(c,d)]++;
    ro+=O[pair(a,c)]++ + O[pair(a,d)]++ + O[pair(b,c)]++ + O[pair(b,d)]++;
    for(let k=j;k<j+4;k++){
     const i=q[k];games[i]++;win[i]+=(k%4<2?p:1-p);
     partners[i]+=x[q[k^1]];opponents[i]+=(x[q[k^2]]+x[q[k^3]])/2;
    }
   }
   const remaining=rows.length-r-1;
   if(remaining>2||r<done&&r!==rows.length-1||!matches)continue;
   const weight=cfg.finish[2-remaining];
   let advantage=0,worst=0,exposure=0,count=0;
   for(let i=0;i<n;i++)if(games[i]){
    count++;const delta=((win[i]/games[i]-base[i])/cfg.advUnit)**2;
    advantage+=delta;worst=Math.max(worst,delta);
    exposure+=((partners[i]/games[i]-ref[i])**2+(opponents[i]/games[i]-ref[i])**2)/(2*spread**2);
   }
   weights+=weight;
   cost.advantage+=weight*(advantage/count+cfg.worst*worst);
   cost.exposure+=weight*exposure/count;
   cost.partner+=weight*rp/(2*matches);cost.opponent+=weight*ro/(4*matches);
   cost.competition+=weight*comp/matches;cost.next+=weight*next;
  }
  for(const key of Object.keys(cost) as (keyof typeof cost)[]){
   cost[key]/=weights||1;value+=cfg[key]*cost[key];
  }
  return value;
 }
 function diagnostics(){
  return x.map((strength,i)=>{
   let uniquePartners=0,uniqueOpponents=0;
   for(let j=0;j<n;j++){if(P[pair(i,j)])uniquePartners++;if(O[pair(i,j)])uniqueOpponents++;}
   return {strength,uniquePartners,uniqueOpponents,repeats:games[i]-uniquePartners,
    partner:partners[i]/(games[i]||1),opponent:opponents[i]/(games[i]||1),baseline:base[i],
    scheduled:games[i]?win[i]/games[i]:base[i],games:games[i]};
  });
 }
 return {evaluate,diagnostics,cost,prob};
}

export type BalanceState={
 predictions:number[][];
 penalties?:ReturnType<typeof objective>['cost'];
};
export function analyse(s:Session){
 const x=fit(s),model=objective(x),ids=indices(s),prior=fit({...s,rounds:[]});
 const rows=s.rounds.map(r=>r.matches.filter(m=>m.status!=='void').flatMap(m=>m.teams.flat().map(id=>ids.get(id)!)));
 model.evaluate(rows,rows.length);
 return model.diagnostics().map((row,i)=>({...row,prior:prior[i]}));
}

// Only permute slots inside a future round. No mutation can change a bye.
export function optimise(s:Session,now:number,options:Options={}){
 const cfg={...defaults,...options},done=s.rounds.length;
 const ids=indices(s),people=structuredClone(s.players);
 const rounds:Round[]=[],history=[...s.rounds],rng=random(s.seed+':balance:'+done);
 for(let r=done;r<(s.totalRounds??12);r++){
  const round=schedule(people,s.courts,history,s.seed,now+r,'balanced');
  round.scoring=s.scoring;round.recordScores=true;round.startedAt=0;
  rounds.push(round);history.push(round);
 }
 const rows=history.map((r,i)=>{
  if(i<done)return r.matches.filter(m=>m.status!=='void').flatMap(m=>m.teams.flat().map(id=>ids.get(id)!));
  const active=slots(r),old=s.upcomingRounds?.[i-done];
  const warm=old&&slots(old);
  if(warm&&warm.length===active.length&&warm.every(id=>active.includes(id)))return warm.map(id=>ids.get(id)!);
  for(let k=active.length-1;k>0;k--){const j=Math.floor(rng()*(k+1));[active[k],active[j]]=[active[j],active[k]];}
  return active.map(id=>ids.get(id)!);
 });
 const model=objective(fit(s,cfg),cfg),copy=()=>rows.slice(done).map(q=>q.slice());
 let current=model.evaluate(rows,done),minimum=current,best=copy(),scale=0;
 const steps=Math.max(0,Math.floor(cfg.iterations)),start=Date.now();
 for(let step=0;step<steps&&rounds.length;step++){
  if(Number.isFinite(cfg.ms)&&step%64===0&&Date.now()-start>=cfg.ms)break;
  const q=rows[done+Math.floor(rng()*rounds.length)];
  const a=Math.floor(rng()*q.length);
  let b=step%4===0?a^2:Math.floor(rng()*q.length);
  if(b===a||b===(a^1))b=a^3;
  [q[a],q[b]]=[q[b],q[a]];
  const candidate=model.evaluate(rows,done),change=candidate-current;
  if(step<64)scale+=Math.abs(change)/64;
  const heat=Math.max(.00001,scale)*Math.pow(.001,step/steps);
  if(change<=0||rng()<Math.exp(-change/heat)){
   current=candidate;
   if(current<minimum){minimum=current;best=copy();}
  }else [q[a],q[b]]=[q[b],q[a]];
 }
 const predictions=best.map((q,i)=>rounds[i].matches.map((m,j)=>{
  const [a,b,c,d]=q.slice(j*4,j*4+4);
  m.teams=[[s.players[a].id,s.players[b].id],[s.players[c].id,s.players[d].id]];
  return model.prob(a,b,c,d);
 }));
 model.evaluate([...rows.slice(0,done),...best],done);
 return {rounds,predictions,penalties:model.cost};
}

export function prepareBalanced(s:Session,now:number){
 const left=(s.totalRounds??12)-s.rounds.length;
 if(left<=0||s.players.filter(p=>p.status==='ready').length<4){s.upcomingRounds=[];return;}
 const work=Math.max(1,(s.totalRounds??12)*s.courts,s.players.length**2/6);
 const result=optimise(s,now,{iterations:Math.min(defaults.iterations,Math.ceil(120000/work))});
 s.upcomingRounds=result.rounds;
 s.balance={predictions:[...(s.balance?.predictions.slice(0,s.rounds.length)??[]),...result.predictions],penalties:result.penalties};
}
