import type {Action,Player,Session,View,Scoring} from './types';
import {schedule,recalculateSkills} from './scheduler';
export class AppError extends Error {constructor(message:string,public status=400){super(message);}}
function assert(condition:unknown,message:string,status=400):asserts condition{if(!condition)throw new AppError(message,status);}
export function cleanName(value:unknown){assert(typeof value==='string','Please enter a display name.');const name=value.trim().replace(/\s+/g,' ');assert(name.length>=1&&name.length<=32,'Names must be between 1 and 32 characters.');return name;}
export function skillValue(value:unknown){const skill=Number(value);assert(Number.isFinite(skill)&&skill>=1&&skill<=6,'Choose a skill estimate between 1.0 and 6.0.');return skill;}
export function makePlayer(name:unknown,skill:unknown,round:number,now:number,owner?:string):Player{return{id:crypto.randomUUID(),name:cleanName(name),owner,initialSkill:skillValue(skill),skill:skillValue(skill),status:'ready',joinedRound:round,played:0,rested:0,eligible:0,credit:0,consecutiveRests:0,lastPlayed:round-1,waitingSince:now};}
export function settings(a:Action){const courts=Number(a.courts);assert(Number.isInteger(courts)&&courts>=1&&courts<=8,'Choose between 1 and 8 courts.');assert(['11','15','21','timed'].includes(String(a.scoring)),'Choose a scoring format.');return{courts,scoring:a.scoring as Scoring};}
export function validateScore(value:unknown,format:Scoring):[number,number]{assert(Array.isArray(value)&&value.length===2,'Enter both scores.');const [a,b]=value;assert(Number.isInteger(a)&&Number.isInteger(b)&&a>=0&&b>=0&&a<=99&&b<=99,'Scores must be whole numbers from 0 to 99.');if(format!=='timed'){const target=Number(format),hi=Math.max(a,b),lo=Math.min(a,b);assert(hi>=target&&hi-lo>=2&&(hi===target||hi-lo===2),`Play to ${target}, win by 2. Please enter a completed score.`);}return[a,b];}
export function publicView(s:Session,actor:string,revision:number):View {
 const{host,recoveryHash,players,...rest}=s;
 return{...rest,players:players.map(({owner,claimHash,...p})=>p),rounds:s.rounds.map(r=>({...r,matches:r.matches.map(({submittedBy,confirmedBy,...m})=>m)})),revision,isHost:host===actor,myPlayerId:players.find(p=>p.owner===actor)?.id||null,claimableIds:players.filter(p=>!p.owner).map(p=>p.id)};
}
export function applyAction(original:Session,actor:string,a:Action,now=Date.now()):Session {
 const s=structuredClone(original),host=s.host===actor,me=s.players.find(p=>p.owner===actor);
 const hostOnly=()=>assert(host,'Only the host can do that.',403);
 const active=()=>assert(s.status!=='ended','This session has ended.');
 const audit=(action:string,detail:string)=>{s.audit.push({at:now,action,detail});};
 if(a.type==='join'){
  active();assert(!me,'You have already joined this session.',409);assert(s.players.length<200,'This session has reached its 200-player limit.');
  const name=cleanName(a.name);assert(!s.players.some(p=>p.name.toLocaleLowerCase()===name.toLocaleLowerCase()),'That name is already on the roster. Ask the host for your player link, or use a distinct name.',409);
  const p=makePlayer(name,a.skill,s.rounds.length+1,now,actor);s.players.push(p);audit('joined',`${name} joined`);
 }else if(a.type==='addPlayer'){
  hostOnly();active();assert(s.players.length<200,'This session has reached its 200-player limit.');const p=makePlayer(a.name,a.skill,s.rounds.length+1,now);assert(!s.players.some(x=>x.name.toLowerCase()===p.name.toLowerCase()),'That name is already on the roster.');s.players.push(p);
 }else if(a.type==='availability'){
  active();const p=s.players.find(x=>x.id===a.playerId);assert(p,'Player not found.',404);assert(host||p.owner===actor,'You can only change your own availability.',403);assert(['ready','break','left'].includes(String(a.status)),'Invalid availability.');
  if(p.status!=='ready'&&a.status==='ready'){p.waitingSince=now;p.consecutiveRests=0;}p.status=a.status as Player['status'];audit('availability',`${p.name}: ${p.status}`);
 }else if(a.type==='settings'){
  hostOnly();active();Object.assign(s,settings(a));s.title=cleanName(a.title);audit('settings','Session settings updated for the next round');
 }else if(a.type==='round'){
  hostOnly();active();assert(s.rounds.length<300,'This session has reached its 300-round limit. Please start a new session.');assert(!s.rounds.at(-1)?.matches.some(m=>!['confirmed','void'].includes(m.status)),'Finish or resolve every match before starting the next round.',409);
  s.rounds.push({...schedule(s.players,s.courts,s.rounds,s.seed,now),scoring:s.scoring});s.status='live';audit('round',`Round ${s.rounds.length} started`);
 }else if(['submit','confirm','dispute','override','void'].includes(a.type)){
  active();const r=s.rounds.find(r=>r.matches.some(m=>m.id===a.matchId)),m=r?.matches.find(m=>m.id===a.matchId);assert(m&&r,'Match not found.',404);assert(a.matchVersion===m.version,'This result has changed. Review the latest score and try again.',409);
  const team=me?m.teams.findIndex(t=>t.includes(me.id)):-1;
  if(a.type==='submit'){
   assert(team>=0,'Only players in this match can submit a score.',403);assert(m.status==='playing','This match already has a submitted result.',409);m.score=validateScore(a.score,r.scoring||s.scoring);m.submittedBy=actor;m.submittedTeam=team;m.status='pending';
  }else if(a.type==='confirm'||a.type==='dispute'){
   assert(m.status==='pending','This score is no longer awaiting confirmation.',409);assert(team>=0&&team!==m.submittedTeam&&actor!==m.submittedBy,'A player on the opposing team must confirm or dispute the score.',403);m.status=a.type==='confirm'?'confirmed':'disputed';if(a.type==='confirm')m.confirmedBy=actor;
  }else{
   hostOnly();const note=String(a.note||'').trim();assert(note.length>=3&&note.length<=200,'Add a short reason for the host correction.');m.note=note;
   if(a.type==='override'){m.score=validateScore(a.score,r.scoring||s.scoring);m.status='confirmed';m.confirmedBy=actor;}else{m.status='void';m.score=undefined;}
  }
  m.version++;audit(a.type,`Round ${r.number}, court ${m.court}${m.score?`: ${m.score.join('–')}`:''}${m.note?` · ${m.note}`:''}`);recalculateSkills(s.players,s.rounds);
 }else if(a.type==='end'){
  hostOnly();active();assert(!s.rounds.at(-1)?.matches.some(m=>!['confirmed','void'].includes(m.status)),'Resolve the current matches before ending the session.',409);s.status='ended';audit('ended','Session ended');
 }else throw new AppError('Unknown action.');
 return s;
}
