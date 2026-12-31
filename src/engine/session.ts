import type {Action,Player,Session,View,Scoring,LeaderboardVisibility,PlayMode} from './types';
import {pointsMode,planned} from './points';
import {schedule,recalculateSkills,allocateRound} from './scheduler';
import {leaderboardView} from './leaderboard';
import {podiumRanks} from './display';
import {analyse,prepareBalanced} from './balanced';
import {refreshPlan} from './plan';
export class AppError extends Error {constructor(message:string,public status=400){super(message);}}
function assert(condition:unknown,message:string,status=400):asserts condition{if(!condition)throw new AppError(message,status);}
export function cleanName(value:unknown){assert(typeof value==='string','Please enter a display name.');const name=value.trim().replace(/\s+/g,' ');assert(name.length>=1&&name.length<=32,'Names must be between 1 and 32 characters.');return name;}
export function cleanTitle(value:unknown){
 assert(typeof value==='string','Please enter a session name.');
 const title=value.trim().replace(/\s+/g,' ');
 assert(title.length>=1&&title.length<=80,'Session names must be between 1 and 80 characters.');
 return title;
}
export function skillValue(value:unknown){const skill=Number(value);assert(Number.isFinite(skill)&&skill>=1&&skill<=6,'Choose a skill estimate between 1.0 and 6.0.');return skill;}
export function makePlayer(name:unknown,skill:unknown,round:number,now:number,owner?:string):Player{return{id:crypto.randomUUID(),name:cleanName(name),owner,initialSkill:skillValue(skill),skill:skillValue(skill),status:'ready',joinedRound:round,played:0,rested:0,eligible:0,credit:0,consecutiveRests:0,lastPlayed:round-1,waitingSince:now};}
export function settings(a:Action,current?:Session){const courts=Number(a.courts);assert(Number.isInteger(courts)&&courts>=1&&courts<=8,'Choose between 1 and 8 courts.');
 if(pointsMode((a.mode??current?.mode) as PlayMode)){
  const scoring=a.scoring??current?.scoring??'fixed';
  const fixedPoints=a.fixedPoints??current?.fixedPoints??16;
  const restPoints=a.restPoints??current?.restPoints??9;
  assert(scoring==='15'||scoring==='fixed','Choose fixed total points or first to 15.');
  assert(typeof fixedPoints==='number'&&Number.isInteger(fixedPoints)&&fixedPoints>=4&&fixedPoints<=96&&fixedPoints%4===0,'Choose a multiple of four from 4 to 96.');
  assert(typeof restPoints==='number'&&Number.isInteger(restPoints)&&restPoints>=0&&restPoints<=(scoring==='15'?15:fixedPoints),'Rest points must be between zero and the game limit.');
  if(current?.rounds.length)assert(scoring===current.scoring&&fixedPoints===current.fixedPoints&&restPoints===current.restPoints,'Scoring and rest points are fixed once play starts.');
  return {courts,scoring:scoring as Scoring,fixedPoints,restPoints};
 }
 assert(['11','15','21','timed'].includes(String(a.scoring)),'Choose a scoring format.');return{courts,scoring:a.scoring as Scoring};}
export function rankingMethod(value:unknown,mode:PlayMode){
 if(value===undefined&&mode==='auto_skill')return 'strength' as const;
 if(value===undefined||value==='win_percentage')return 'win_percentage' as const;
 assert(mode==='auto_skill'&&value==='strength','Choose a valid leaderboard ranking for this mode.');
 return 'strength' as const;
}
export function leaderboardVisibility(value:unknown):LeaderboardVisibility{assert(['full','full_blur','top_half','top_n','none','off'].includes(String(value)),'Choose a leaderboard visibility.');return value as LeaderboardVisibility;}
export function leaderboardFields(value:unknown,visibility:LeaderboardVisibility){
 if(value===undefined)value={record:true,strength:false};
 assert(value&&typeof value==='object'&&'record' in value&&typeof value.record==='boolean'&&'strength' in value&&typeof value.strength==='boolean','Choose which leaderboard details to show.');
 const fields={record:value.record,strength:visibility!=='off'&&visibility!=='none'&&value.strength};
 if(visibility!=='full_blur')return fields;
 const blur='blur' in value?value.blur:{top:3,bottom:3};
 const valid=(n:unknown):n is number=>typeof n==='number'&&Number.isInteger(n)&&n>=0&&n<=200;
 assert(blur&&typeof blur==='object'&&'top' in blur&&'bottom' in blur&&valid(blur.top)&&valid(blur.bottom)&&blur.top+blur.bottom>0,'Choose 0 to 200 rows at each end and blur at least one row.');
 return {...fields,blur:{top:blur.top,bottom:blur.bottom}};
}
export function leaderboardLimit(value:unknown):number{assert(typeof value==='number'&&Number.isInteger(value)&&value>=1&&value<=200,'Choose a whole number of players from 1 to 200.');return value;}
export const isManager=(s:Session,actor:string)=>s.host===actor||!!s.cohosts?.some(c=>c.actor===actor);
// Preserve only estimates supplied before switching from win percentage.
// Replaying results never rewrites the courts, partners or scores in earlier rounds.
function syncStartingSkills(s:Session){
 const equal=s.mode==='auto_skill'&&s.ranking==='strength';
 let changed=false;
 for(const p of s.players){
  if(equal&&p.initialSkill!==3){
   p.savedStartingSkill=p.initialSkill;
   p.initialSkill=3;
   changed=true;
  }else if(!equal&&p.savedStartingSkill!==undefined){
   p.initialSkill=p.savedStartingSkill;
   delete p.savedStartingSkill;
   changed=true;
  }
 }
 if(changed)recalculateSkills(s.players,s.rounds);
}
// Keep saved sessions compatible; previously started unscored rounds retain their policy.
export function normaliseSession(original:Session):Session{
 const s=structuredClone(original);if(!pointsMode(s.mode)&&s.mode!=='jumble'&&s.mode!=='balanced'){s.mode='auto_skill';s.recordScores=true;}
 syncStartingSkills(s);
 s.hostName??=s.players.find(p=>p.owner===s.host)?.name??'';
 if(!s.cohosts){
  s.cohosts=[];
  for(const p of s.players){
   if(p.cohost&&p.owner&&p.owner!==s.host&&!s.cohosts.some(c=>c.actor===p.owner))s.cohosts.push({id:p.id,name:p.name,actor:p.owner});
   else if(p.claimHash&&p.claimRole==='cohost')s.cohosts.push({id:p.id,name:p.name,inviteHash:p.claimHash});
  }
 }
 // Legacy roster associations may personalise views, but never grant organiser access.
 for(const p of s.players){delete p.cohost;delete p.claimHash;delete p.claimRole;}
 return s;
}
export function playOptions(a:Action,current?:Session):{mode:PlayMode;recordScores:boolean;totalRounds:number;mixedRounds?:number}{
 const requested=a.mode??current?.mode??'auto_skill',mode=requested==='gauntlet'?'auto_skill':requested;assert(mode==='auto_skill'||mode==='jumble'||mode==='balanced'||mode==='americano'||mode==='mexicano','Choose a play mode.');
 const recordScores=a.recordScores??(mode!=='jumble'?true:current?.recordScores??false);assert(typeof recordScores==='boolean','Choose whether to record scores.');assert(!pointsMode(mode)||recordScores,'This format requires scores.');assert(mode!=='balanced'||recordScores,'Balanced Jumble requires score recording.');assert(mode!=='auto_skill'||recordScores,'Auto Skill Match requires score recording.');
 const totalRounds=Number(a.totalRounds??current?.totalRounds??(mode==='balanced'?12:8));assert(Number.isInteger(totalRounds)&&totalRounds>=1&&totalRounds<=50,'Choose between 1 and 50 scheduled rounds.');
 if(current?.rounds.length){assert(mode===(current.mode??'auto_skill'),'Choose the mode before starting the first round.');if(mode!=='auto_skill')assert(totalRounds>=current.rounds.length,'The schedule cannot remove rounds already started.');}
 const mixedRounds=mode==='auto_skill'?(a.mixedRounds===undefined?current?.mixedRounds??0:a.mixedRounds):0;
 assert(typeof mixedRounds==='number'&&Number.isInteger(mixedRounds)&&mixedRounds>=0&&mixedRounds<=50,'Choose between 0 and 50 mixed rounds.');
 if(current?.rounds.length)assert(mixedRounds===(current.mixedRounds??0),'Choose mixed rounds before starting play.');
 return{mode,recordScores,totalRounds,...(mixedRounds?{mixedRounds}:{})};
}
export function validateScore(value:unknown,format:Scoring,fixedPoints=16,points=false):[number,number]{assert(Array.isArray(value)&&value.length===2,'Enter both scores.');const [a,b]=value;assert(Number.isInteger(a)&&Number.isInteger(b)&&a>=0&&b>=0&&a<=99&&b<=99,'Scores must be whole numbers from 0 to 99.');if(format==='fixed'){
 assert(a+b===fixedPoints,'The team scores must add up to '+fixedPoints+'.');
 }else if(points){
 assert(Math.max(a,b)===15&&a!==b,'One team must reach 15 and the other must score less than 15.');
 }else if(format!=='timed'){const target=Number(format),hi=Math.max(a,b),lo=Math.min(a,b);assert(hi>=target&&hi>lo,`Play to ${target}. Please enter a completed score with a winning team.`);}return[a,b];}
export function publicView(original:Session,actor:string,revision:number):View {
 const s=normaliseSession(original),manager=isManager(s,actor),isOwner=s.host===actor;
 const{host,recoveryHash,players,cohosts,balance,...rest}=s;
 const analysis=manager&&s.mode==='balanced'?analyse(s):undefined;
 if(s.mode==='balanced')rest.upcomingRounds=[];
 return{...rest,...(analysis?{analysis,preview:s.upcomingRounds?.[0]?.matches.map((m,i)=>({court:m.court,teams:m.teams,chance:balance!.predictions[s.rounds.length][i]})),balance:balance&&{...balance,predictions:balance.predictions.slice(0,s.rounds.length)}}:{}),organisers:[{id:'host',name:s.hostName??'',role:'host'},...cohosts!.filter(c=>c.actor&&c.actor!==host).map(c=>({id:c.id,name:c.name??'',role:'cohost' as const}))],pendingCohostInvites:isOwner?cohosts!.filter(c=>!c.actor&&c.inviteHash).map(c=>({id:c.id})):[],myOrganiserId:isOwner?'host':cohosts!.find(c=>c.actor===actor)?.id??null,leaderboardVisibility:s.leaderboardVisibility??'none',leaderboardLimit:s.leaderboardLimit??8,leaderboard:leaderboardView(s,manager),players:players.map(({owner,claimHash,claimRole,cohost,unseeded,savedStartingSkill,skill,initialSkill,...p},i)=>manager?{...p,skill:analysis?3+analysis[i].strength/4:skill,initialSkill:analysis?3+analysis[i].prior/4:initialSkill}:p),rounds:s.rounds.map(r=>({...r,matches:r.matches.map(({submittedBy,confirmedBy,...m})=>m)})),revision,isHost:manager,isOwner,isCohost:manager&&!isOwner,myPlayerId:players.find(p=>p.owner===actor)?.id||null,claimableIds:[]};
}
export function applyAction(original:Session,actor:string,a:Action,now=Date.now()):Session {
 const s=normaliseSession(original),host=isManager(s,actor);
 const hostOnly=()=>assert(host,'Only the host or a co-host can do that.',403);
 const stopPodium=()=>{delete s.podiumAt;delete s.podiumRun;};
 const active=()=>assert(s.status!=='ended','This session has ended.');
 const audit=(action:string,detail:string)=>{s.audit.push({at:now,action,detail});};
 const finishRound=()=>{const round=s.rounds.at(-1);if(!round)return;
  if(round.recordScores===false){for(const m of round.matches)if(m.status==='playing'){m.status='completed';m.version++;}}
  else{assert(round.matches.every(m=>m.status==='void'||(m.score&&['pending','confirmed'].includes(m.status))),'Save a score for every match, or have a host void an unfinished game.',409);for(const m of round.matches)if(m.status==='pending'){m.status='confirmed';m.confirmedBy=actor;m.version++;}audit('validated',`Round ${round.number} results validated`);}
  if(!pointsMode(s.mode)&&s.mode!=='balanced')recalculateSkills(s.players,s.rounds);
 };
 if(a.type==='join'){throw new AppError('Open the session link to view and enter scores. Ask a host to add you to the playing roster.',403);
 }else if(a.type==='revokeCohost'){
  assert(s.host===actor,'Only the session owner can manage co-host access.',403);const c=s.cohosts!.find(c=>c.id===(a.organiserId??a.playerId));assert(c,'Co-host invitation or organiser not found.',404);s.cohosts=s.cohosts!.filter(x=>x!==c);audit('cohost',c.actor?`Co-host access removed for ${c.name}`:'Co-host invitation cancelled');
 }else if(a.type==='organiserName'){
  hostOnly();const name=cleanName(a.name);if(s.host===actor)s.hostName=name;else s.cohosts!.find(c=>c.actor===actor)!.name=name;audit('organiserName',`${s.host===actor?'Host':'Co-host'} display name updated to ${name}`);
 }else if(a.type==='addPlayer'){
  hostOnly();active();assert(s.players.length<200,'This session has reached its 200-player limit.');const equal=pointsMode(s.mode)||s.mode==='auto_skill'&&s.ranking==='strength';const p=makePlayer(a.name,equal?3:a.skill,s.rounds.length+1,now);assert(!s.players.some(x=>x.name.toLowerCase()===p.name.toLowerCase()),'That name is already on the roster.');p.unseeded=equal||a.unseeded===true;s.players.push(p);
 }else if(a.type==='renamePlayer'){
  hostOnly();
  const p=s.players.find(x=>x.id===a.playerId);
  assert(p,'Player not found.',404);
  assert(a.previousName===undefined||a.previousName===p.name,'Another host changed this name. Reopen the player to review it.',409);
  const name=cleanName(a.name);
  assert(!s.players.some(x=>x.id!==p.id&&x.name.toLowerCase()===name.toLowerCase()),'That name is already on the roster.');
  p.name=name;
  audit('renamePlayer','Player name updated to '+name);
 }else if(a.type==='availability'){
  hostOnly();active();const p=s.players.find(x=>x.id===a.playerId);assert(p,'Player not found.',404);assert(['ready','break','left'].includes(String(a.status)),'Invalid availability.');
  if(p.status!=='ready'&&a.status==='ready'){p.waitingSince=now;p.consecutiveRests=0;}p.status=a.status as Player['status'];audit('availability',`${p.name}: ${p.status}`);
 }else if(a.type==='podium'){
  hostOnly();
  assert(s.status==='ended','End the session before revealing the podium.');
  assert(typeof a.show==='boolean','Choose whether to show the podium.');
  if(a.show){
   assert(s.recordScores!==false&&leaderboardView(s,true)?.hasResults,'A leaderboard with confirmed results is required.');
   const {manual=false,showStandings=true,unblurBottom=false}=a;
   assert(typeof manual==='boolean'&&typeof showStandings==='boolean'&&typeof unblurBottom==='boolean','Choose valid podium options.');
   s.podiumAt=now;
   s.podiumRun={manual,showStandings,unblurBottom:showStandings&&unblurBottom,step:0,changedAt:now};
  }else stopPodium();
  audit('podium',a.show?'Podium started on court display':'Court display restored');
 }else if(a.type==='podiumNext'){
  hostOnly();
  const run=s.podiumRun;
  assert(s.status==='ended'&&s.podiumAt!==undefined&&run?.manual,'Start a manual reveal first.',409);
  const rank=podiumRanks(leaderboardView(s,true)?.entries??[])[run.step];
  assert(rank!==undefined&&a.rank===rank&&a.at===s.podiumAt,'The podium has changed. Check the next place.',409);
  run.step++;
  run.changedAt=now;
  audit('podiumNext','Revealed place '+rank+' on court display');
 }else if(a.type==='displayLeaderboard'){
  hostOnly();
  assert(typeof a.show==='boolean','Choose whether to show the leaderboard on the court display.');
  stopPodium();
  s.displayLeaderboard=a.show;
  audit('displayLeaderboard',a.show?'Court display leaderboard enabled':'Court display leaderboard hidden');
 }else if(a.type==='leaderboardVisibility'){
  hostOnly();
  stopPodium();
  if(a.ranking!==undefined)s.ranking=rankingMethod(a.ranking,s.mode??'auto_skill');
  syncStartingSkills(s);
  const visibility=leaderboardVisibility(a.visibility),limit=leaderboardLimit(a.limit??s.leaderboardLimit??8);assert(s.recordScores!==false||visibility==='off','Turn on score recording before enabling the leaderboard.');
  s.leaderboardFields=leaderboardFields(a.fields===undefined?s.leaderboardFields:a.fields,visibility);
  // Changing the audience must not silently widen a previous opt-in.
  if(pointsMode(s.mode)||(a.fields===undefined&&s.leaderboardVisibility!==visibility))s.leaderboardFields.strength=false;
  s.leaderboardVisibility=visibility;s.leaderboardLimit=limit;audit('leaderboardVisibility','Leaderboard settings updated');
 }else if(a.type==='renameSession'){
  hostOnly();s.title=cleanTitle(a.title);audit('renameSession','Session name updated');
 }else if(a.type==='settings'){
  hostOnly();active();
  const opts={...settings(a,s),...playOptions(a,s)};
  const changed=s.courts!==opts.courts||s.scoring!==opts.scoring||s.mode!==opts.mode||s.recordScores!==opts.recordScores||s.totalRounds!==opts.totalRounds;
  if(s.mode!==opts.mode&&opts.mode==='auto_skill'&&s.leaderboardVisibility!=='off')s.ranking='strength';
  Object.assign(s,opts);
  if(!opts.mixedRounds)delete s.mixedRounds;
  if(!pointsMode(s.mode)){delete s.fixedPoints;delete s.restPoints;}
  else s.leaderboardFields={...s.leaderboardFields,record:s.leaderboardFields?.record??true,strength:false};
  if(s.mode!=='auto_skill')delete s.ranking;
  syncStartingSkills(s);
  if(s.recordScores===false){s.leaderboardVisibility='off';s.leaderboardFields=leaderboardFields(s.leaderboardFields,'off');}
  s.title=cleanTitle(a.title);
  if(changed)refreshPlan(s,now);
  audit('settings','Session settings updated');
 }else if(a.type==='round'){
  hostOnly();active();assert(s.rounds.length<300,'This session has reached its 300-round limit. Please start a new session.');finishRound();
  if(pointsMode(s.mode))assert(s.rounds.length<(s.totalRounds??8),'Extend the session in Settings to play more rounds.');
  if(s.mode==='balanced'||planned(s.mode)){
   if(s.mode==='balanced'&&(s.rounds.length||!s.upcomingRounds?.length))prepareBalanced(s,now);
   assert(s.upcomingRounds?.length,'No future round is ready. Add four ready players or extend the schedule in Settings.');
   const next=s.upcomingRounds.shift()!;next.startedAt=now;next.matches.forEach(m=>{m.status='playing';});allocateRound(s.players,next,now);s.rounds.push(next);
  }else s.rounds.push({...schedule(s.players,s.courts,s.rounds,s.seed,now,s.mode,s.restPoints,s.mixedRounds),scoring:s.scoring,recordScores:s.recordScores!==false});
  s.status='live';audit('round',`Round ${s.rounds.length} started`);
 }else if(['submit','confirm','dispute','override','void'].includes(a.type)){
  const r=s.rounds.find(r=>r.matches.some(m=>m.id===a.matchId)),m=r?.matches.find(m=>m.id===a.matchId);assert(m&&r,'Match not found.',404);const current=r.number===s.rounds.length&&s.status!=='ended';assert(host||current,'Only the host or a co-host can edit previous rounds.',403);assert(r.recordScores!==false,'Score recording is turned off for this round.');assert(a.matchVersion===m.version,'This result has changed. Review the latest score and try again.',409);
  if(a.type==='submit'){
   assert(current,'Use a host correction for a previous round.',403);assert(m.status!=='void','Only a host can restore a voided match.',403);m.score=validateScore(a.score,r.scoring||s.scoring,s.fixedPoints,pointsMode(s.mode));m.submittedBy=actor;delete m.submittedTeam;delete m.confirmedBy;delete m.note;m.status='pending';
  }else if(a.type==='confirm'||a.type==='dispute'){
   throw new AppError('Hosts validate saved scores by advancing or ending the round. Correct the score directly if needed.',403);
  }else{
   hostOnly();const note=String(a.note||'').trim();assert(note.length>=3&&note.length<=200,'Add a short reason for the host correction.');m.note=note;
   if(a.type==='override'){m.score=validateScore(a.score,r.scoring||s.scoring,s.fixedPoints,pointsMode(s.mode));m.status='confirmed';m.confirmedBy=actor;}else{m.status='void';m.score=undefined;}
  }
  stopPodium();
  m.version++;audit(a.type,`Round ${r.number}, court ${m.court}${m.score?`: ${m.score.join('–')}`:''}${m.note?` · ${m.note}`:''}`);if(!pointsMode(s.mode)&&s.mode!=='balanced')recalculateSkills(s.players,s.rounds);
 }else if(a.type==='end'){
  hostOnly();active();finishRound();s.status='ended';s.upcomingRounds=[];audit('ended','Session ended');
 }else throw new AppError('Unknown action.');
 if(['join','addPlayer','availability'].includes(a.type))refreshPlan(s,now);
 return s;
}
