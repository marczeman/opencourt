import {applyAction,AppError,cleanName,makePlayer,publicView,settings,leaderboardVisibility,playOptions} from '../src/engine/session';
import {refreshPlan} from '../src/engine/plan';
import type {Session,Action} from '../src/engine/types';
export interface Statement {bind(...values:unknown[]):Statement;first<T>():Promise<T|null>;run():Promise<{meta:{changes:number}}>}
export interface Database {prepare(sql:string):Statement}
type Row={code:string;state:string;revision:number};
const json=(v:unknown,status=200,extra:Record<string,string>={})=>new Response(JSON.stringify(v),{status,headers:{'content-type':'application/json','cache-control':'no-store','x-content-type-options':'nosniff',...extra}});
function token(){const bytes=crypto.getRandomValues(new Uint8Array(32));return Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');}
export async function hash(s:string){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),v=>v.toString(16).padStart(2,'0')).join('');}
const cookieName='oc_identity';
export async function api(request:Request,env:{DB:Database}):Promise<Response>{
 try{
  const url=new URL(request.url),path=url.pathname;
  if(request.method!=='GET'&&request.method!=='POST')throw new AppError('Method not allowed.',405);
  if(request.method==='POST'){
   if(request.headers.get('x-open-court')!=='1')throw new AppError('Missing request protection.',403);
   const origin=request.headers.get('origin');if(origin&&origin!==url.origin)throw new AppError('Cross-site requests are not allowed.',403);
  }
  const existing=request.headers.get('cookie')?.split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='))?.slice(cookieName.length+1);
  if(path==='/api/identity'&&request.method==='POST'){
   const secret=existing&&/^[a-f0-9]{64}$/.test(existing)?existing:token();
   return json({ok:true},200,{'set-cookie':`${cookieName}=${secret}; Path=/; HttpOnly; SameSite=Lax; Max-Age=15552000${url.protocol==='https:'?'; Secure':''}`});
  }
  if(!existing||!/^[a-f0-9]{64}$/.test(existing))throw new AppError('Please reload to reconnect your device.',401);
  const actor=await hash(existing);
  if(!env.DB)throw new AppError('The session database is not connected yet.',503);
  let body:any={};
  if(request.method==='POST'){const raw=await request.text();if(raw.length>24000)throw new AppError('This request is too large.',413);try{body=JSON.parse(raw);}catch{throw new AppError('Invalid request.');}if(!body||typeof body!=='object'||Array.isArray(body))throw new AppError('Invalid request.');}
  if(path==='/api/sessions'&&request.method==='POST'){
   const options=playOptions(body as Action),config={...settings(body as Action),...options,leaderboardVisibility:leaderboardVisibility(options.recordScores?(body.leaderboardVisibility??'top_half'):'off')},title=cleanName(body.title||'Open play'),now=Date.now(),recovery=token();
   const count=await env.DB.prepare("SELECT COUNT(*) AS n FROM sessions WHERE created_at > ? AND json_extract(state, '$.host') = ?").bind(now-86400000,actor).first<{n:number}>();
   if((count?.n||0)>=20)throw new AppError('You can create up to 20 sessions a day.',429);
   if(body.roster&&!Array.isArray(body.roster))throw new AppError('Invalid roster.');
   const roster=body.roster||[];if(roster.length>199)throw new AppError('Use up to 200 players.');
   const players=roster.map((p:any)=>makePlayer(p.name,p.skill,1,now));
   if(body.hostName)players.unshift(makePlayer(body.hostName,body.hostSkill||3,1,now,actor));
   if(new Set(players.map((p:any)=>p.name.toLowerCase())).size!==players.length)throw new AppError('Use a different display name for each player.');
   const seed=String(body.seed||token().slice(0,12)).slice(0,80);
   for(let attempt=0;attempt<5;attempt++){
    const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789',bytes=crypto.getRandomValues(new Uint8Array(6)),code=Array.from(bytes,b=>alphabet[b%32]).join('');
    const s:Session={code,title,host:actor,recoveryHash:await hash(recovery),...config,seed,status:'lobby',players,rounds:[],audit:[{at:now,action:'created',detail:'Session created'}],createdAt:now};
    refreshPlan(s,now);
    const result=await env.DB.prepare('INSERT OR IGNORE INTO sessions (code,state,revision,created_at) VALUES (?,?,1,?)').bind(code,JSON.stringify(s),now).run();
    if(result.meta.changes)return json({session:publicView(s,actor,1),recovery},201);
   }
   throw new AppError('Could not create a unique join code. Please try again.',503);
  }
  const match=/^\/api\/sessions\/([A-Z2-9]{6})(?:\/(action|claim-link|claim|recover))?$/.exec(path);
  if(!match)throw new AppError('Not found.',404);
  const [,code,operation]=match;
  async function read(){const row=await env.DB.prepare('SELECT code,state,revision FROM sessions WHERE code = ?').bind(code).first<Row>();if(!row)throw new AppError('No session found. Check the six-character code.',404);return{row,s:JSON.parse(row.state) as Session};}
  let{row,s}=await read();
  if(request.method==='GET'){
   if(operation)throw new AppError('Not found.',404);
   const member=s.host===actor||s.players.some(p=>p.owner===actor);
   if(!member)return json({lobby:{code,title:s.title,count:s.players.length,status:s.status}});
   return json({session:publicView(s,actor,row.revision)});
  }
  if(!operation)throw new AppError('Not found.',404);
  let extra:Record<string,string>={};
  if(operation==='action'){
   if(body.type!=='join'&&body.revision!==row.revision)throw new AppError('The session has updated. Review the latest view and try again.',409);
   // Joins may retry after a competing join. Commands with visible side effects never silently retry.
   for(let attempt=0;attempt<5;attempt++){
    const next=applyAction(s,actor,body);
    const result=await env.DB.prepare('UPDATE sessions SET state = ?, revision = revision + 1 WHERE code = ? AND revision = ?').bind(JSON.stringify(next),code,row.revision).run();
    if(result.meta.changes)return json({session:publicView(next,actor,row.revision+1)});
    if(body.type!=='join')throw new AppError('Another device updated this session. Review the latest view and try again.',409);
    ({row,s}=await read());
   }
   throw new AppError('The session is busy. Please try joining again.',409);
  }else if(operation==='claim-link'){
   if(s.host!==actor)throw new AppError('Only the host can create player links.',403);
   if(body.revision!==row.revision)throw new AppError('The roster has changed. Try again.',409);
   if(s.status==='ended')throw new AppError('This session has ended.');
   const player=s.players.find(p=>p.id===body.playerId);if(!player||player.owner)throw new AppError('This player already has a connected device, or is not on the roster.',409);
   const secret=token();player.claimHash=await hash(secret);extra={claim:secret,playerId:player.id};
  }else if(operation==='claim'){
   if(s.status==='ended')throw new AppError('This session has ended.');
   if(s.players.some(p=>p.owner===actor))throw new AppError('This device already belongs to a player in this session.',409);
   const player=s.players.find(p=>p.id===body.playerId),digest=await hash(String(body.secret||''));
   if(!player||player.owner||!player.claimHash||digest!==player.claimHash)throw new AppError('This player link is invalid or has already been used.',403);
   player.owner=actor;delete player.claimHash;
  }else if(operation==='recover'){
   if(await hash(String(body.secret||''))!==s.recoveryHash)throw new AppError('That host recovery link is not valid.',403);s.host=actor;s.audit.push({at:Date.now(),action:'recovery',detail:'Host access restored on a device'});
  }
  const changed=await env.DB.prepare('UPDATE sessions SET state = ?, revision = revision + 1 WHERE code = ? AND revision = ?').bind(JSON.stringify(s),code,row.revision).run();
  if(!changed.meta.changes)throw new AppError('The session changed. Please try again.',409);
  return json({session:publicView(s,actor,row.revision+1),...extra});
 }catch(error){if(error instanceof AppError)return json({error:error.message},error.status);console.error('Session request failed',error);return json({error:'Something went wrong saving this change. Please try again.'},500);}
}
