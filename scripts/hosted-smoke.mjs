// Optional real-deployment API smoke. Input one JSON line on stdin:
// {"origin":"https://your-site", "accessToken":"optional private Sites service credential"}
// Do not save credentials to files or pass them in command-line arguments.
// Creates a named host and independent co-host, verifies one round, then ends the session.
import {createInterface} from 'node:readline';
console.log('Ready for smoke-test JSON on stdin (input is hidden).');
if(process.stdin.isTTY)process.stdin.setRawMode(true);
const reader=createInterface({input:process.stdin,terminal:false});
const raw=await new Promise(resolve=>reader.once('line',resolve));reader.close();
if(process.stdin.isTTY)process.stdin.setRawMode(false);
const {origin,accessToken}=JSON.parse(raw);
const base=new URL(origin);if(base.protocol!=='https:')throw new Error('Use the deployed HTTPS origin.');
const service=accessToken?{'OAI-Sites-Authorization':'Bearer '+accessToken}:{};
async function request(cookie,path,body){const response=await fetch(origin+'/api/'+path,{method:body===undefined?'GET':'POST',headers:{...service,cookie,'x-open-court':'1','content-type':'application/json',origin},body:body===undefined?undefined:JSON.stringify(body)});let data;try{data=await response.json();}catch{throw new Error('Unexpected response from '+path+': '+response.status);}if(!response.ok)throw new Error(path+': '+response.status+' '+data.error);return{data,response};}
async function identity(){return(await request('','identity',{})).response.headers.get('set-cookie').split(';')[0];}
const host=await identity(),cohost=await identity(),viewer=await identity();let v;
async function action(actor,body){v=(await request(actor,`sessions/${v.code}/action`,{...body,revision:v.revision})).data.session;}
try{
 v=(await request(host,'sessions',{title:'Deployment verification',hostName:'Alex Organiser',courts:1,scoring:'15',seed:'hosted-verification',roster:['Jamie','Morgan','Sam','Casey'].map(name=>({name,skill:3}))})).data.session;
 const path=`sessions/${v.code}`,link=(await request(host,path+'/claim-link',{revision:v.revision})).data;
 v=(await request(cohost,path+'/claim',{organiserId:link.organiserId,secret:link.claim,name:'Robin Helper'})).data.session;
 if(v.players.length!==4||v.myPlayerId!==null||!v.isCohost)throw new Error('Co-host is not independent of roster');
 let guest=(await request(viewer,path)).data.session;
 if(guest.organisers.map(o=>o.name).join(',')!=='Alex Organiser,Robin Helper'||guest.isHost||guest.players.some(p=>'skill' in p)||guest.pendingCohostInvites.length)throw new Error('Public organiser view failed');
 await action(cohost,{type:'round'});const m=v.rounds[0].matches[0];
 await action(viewer,{type:'submit',matchId:m.id,matchVersion:1,score:[15,14]});
 await action(cohost,{type:'end'});if(v.rounds[0].matches[0].status!=='confirmed')throw new Error('Result not confirmed');
 await action(host,{type:'revokeCohost',organiserId:link.organiserId});guest=(await request(cohost,path)).data.session;
 if(guest.isHost||guest.organisers.length!==1)throw new Error('Co-host revocation failed');
 console.log('PASS: named host and co-host, separate roster, public organiser names, private estimates, current score entry, co-host validation and revocation. Verification session ended.');
}finally{
 if(v&&v.status!=='ended'){
  v=(await request(host,`sessions/${v.code}`)).data.session;
  for(const m of v.rounds.at(-1)?.matches??[])if(!m.score&&m.status!=='void')await action(host,{type:'void',matchId:m.id,matchVersion:m.version,note:'Verification cleanup'});
  await action(host,{type:'end'});
 }
}
