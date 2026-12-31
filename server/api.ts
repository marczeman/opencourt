import {pointsMode} from '../src/engine/points';
import {displayView} from '../src/engine/display';
import {applyAction,AppError,cleanTitle,cleanName,makePlayer,publicView,settings,rankingMethod,leaderboardFields,leaderboardVisibility,leaderboardLimit,playOptions,normaliseSession} from '../src/engine/session';
import {defaultSessionName} from '../src/engine/session-name';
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
   const options=playOptions(body as Action),config={...settings(body as Action),...options,ranking:rankingMethod(body.ranking===undefined&&body.leaderboardVisibility==='off'?'win_percentage':body.ranking,options.mode),leaderboardVisibility:leaderboardVisibility(options.recordScores?(body.leaderboardVisibility??'top_half'):'off'),leaderboardLimit:leaderboardLimit(body.leaderboardLimit??8)},title=cleanTitle(body.title||defaultSessionName()),now=Date.now(),recovery=token();
   const fields=leaderboardFields(body.leaderboardFields,config.leaderboardVisibility);
   if(pointsMode(options.mode))fields.strength=false;
   const count=await env.DB.prepare("SELECT COUNT(*) AS n FROM sessions WHERE created_at > ? AND json_extract(state, '$.host') = ?").bind(now-86400000,actor).first<{n:number}>();
   if((count?.n||0)>=20)throw new AppError('You can create up to 20 sessions a day.',429);
   if(body.roster&&!Array.isArray(body.roster))throw new AppError('Invalid roster.');
   const roster=body.roster||[];if(roster.length>199)throw new AppError('Use up to 200 players.');
   const players=roster.map((p:any)=>({...makePlayer(p.name,pointsMode(options.mode)||config.ranking==='strength'?3:p.skill??3,1,now),unseeded:config.ranking==='strength'||p.skill==null||p.unseeded===true}));
   const hostName=cleanName(body.hostName);
   if(new Set(players.map((p:any)=>p.name.toLowerCase())).size!==players.length)throw new AppError('Use a different display name for each player.');
   const seed=String(body.seed||token().slice(0,12)).slice(0,80);
   for(let attempt=0;attempt<5;attempt++){
    const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789',bytes=crypto.getRandomValues(new Uint8Array(6)),code=Array.from(bytes,b=>alphabet[b%32]).join('');
    const s:Session={code,title,host:actor,hostName,cohosts:[],recoveryHash:await hash(recovery),...config,displayLeaderboard:body.displayLeaderboard!==false,leaderboardFields:fields,seed,status:'lobby',players,rounds:[],audit:[{at:now,action:'created',detail:'Session created'}],createdAt:now};
    refreshPlan(s,now);
    const result=await env.DB.prepare('INSERT OR IGNORE INTO sessions (code,state,revision,created_at) VALUES (?,?,1,?)').bind(code,JSON.stringify(s),now).run();
    if(result.meta.changes)return json({session:publicView(s,actor,1),recovery},201);
   }
   throw new AppError('Could not create a unique join code. Please try again.',503);
  }
  const match=/^\/api\/sessions\/([A-Z2-9]{6})(?:\/(action|claim-link|claim|recover|display))?$/.exec(path);
  if(!match)throw new AppError('Not found.',404);
  const [,code,operation]=match;
  async function read(){const row=await env.DB.prepare('SELECT code,state,revision FROM sessions WHERE code = ?').bind(code).first<Row>();if(!row)throw new AppError('No session found. Check the six-character code.',404);return{row,s:normaliseSession(JSON.parse(row.state) as Session)};}
  let{row,s}=await read();
  if(request.method==='GET'){
   if(operation==='display')return json({display:displayView(s),revision:row.revision});
   if(operation)throw new AppError('Not found.',404);
   return json({session:publicView(s,actor,row.revision)});
  }
  if(!operation||operation==='display')throw new AppError('Not found.',404);
  let extra:Record<string,string>={};
  if(operation==='action'){
   if(body.revision!==row.revision)throw new AppError('The session has updated. Review the latest view and try again.',409);
    const next=applyAction(s,actor,body);
    const result=await env.DB.prepare('UPDATE sessions SET state = ?, revision = revision + 1 WHERE code = ? AND revision = ?').bind(JSON.stringify(next),code,row.revision).run();
    if(result.meta.changes)return json({session:publicView(next,actor,row.revision+1)});
    throw new AppError('Another device updated this session. Review the latest view and try again.',409);
  }else if(operation==='claim-link'){
   if(s.host!==actor)throw new AppError('Only the session owner can create co-host links.',403);
   if(body.revision!==row.revision)throw new AppError('The session has changed. Try again.',409);
   let cohost=body.organiserId?s.cohosts!.find(c=>c.id===body.organiserId):undefined;
   if(body.organiserId&&(!cohost||cohost.actor))throw new AppError('Choose a pending co-host invitation.',409);
   if(body.playerId)throw new AppError('Co-hosts are now invited separately from the roster. Refresh and use Hosts → Invite co-host.');
   if(!cohost){if(s.cohosts!.length>=20)throw new AppError('Use up to 20 co-hosts or pending invitations.',429);cohost={id:crypto.randomUUID()};s.cohosts!.push(cohost);}
   const secret=token();cohost.inviteHash=await hash(secret);extra={claim:secret,organiserId:cohost.id};
  }else if(operation==='claim'){
   const cohost=s.cohosts!.find(c=>c.id===(body.organiserId??body.playerId)),digest=await hash(String(body.secret||''));
   if(!cohost||cohost.actor||!cohost.inviteHash||digest!==cohost.inviteHash)throw new AppError('This co-host link is invalid or already used. Ask the host for a new link.',403);
   if(s.host===actor||s.cohosts!.some(c=>c.actor===actor))throw new AppError('This browser already has organiser access. Open the invitation on the co-host’s device.',409);
   cohost.name=cleanName(body.name);cohost.actor=actor;delete cohost.inviteHash;s.audit.push({at:Date.now(),action:'cohost',detail:`${cohost.name} joined as co-host`});
  }else if(operation==='recover'){
   if(await hash(String(body.secret||''))!==s.recoveryHash)throw new AppError('That host recovery link is not valid.',403);s.host=actor;s.cohosts=s.cohosts!.filter(c=>c.actor!==actor);s.audit.push({at:Date.now(),action:'recovery',detail:'Host access restored on a device'});
  }
  const changed=await env.DB.prepare('UPDATE sessions SET state = ?, revision = revision + 1 WHERE code = ? AND revision = ?').bind(JSON.stringify(s),code,row.revision).run();
  if(!changed.meta.changes)throw new AppError('The session changed. Please try again.',409);
  return json({session:publicView(s,actor,row.revision+1),...extra});
 }catch(error){if(error instanceof AppError)return json({error:error.message},error.status);console.error('Session request failed',error);return json({error:'Something went wrong saving this change. Please try again.'},500);}
}
