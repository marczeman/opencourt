// Optional real-deployment API smoke. Input one JSON line on stdin:
// {"origin":"https://your-site", "accessToken":"optional private Sites service credential"}
// Do not save credentials to files or pass them in command-line arguments.
// Creates a clearly labelled four-player verification session, confirms one round, then ends it.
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
const host=await identity();
let v=(await request(host,'sessions',{title:'Deployment verification',courts:1,scoring:'11',seed:'hosted-verification'})).data.session;
const cookies=new Map();for(let i=0;i<4;i++){const cookie=await identity();const s=(await request(cookie,`sessions/${v.code}/action`,{type:'join',name:'Test player '+(i+1),skill:3})).data.session;cookies.set(s.myPlayerId,cookie);}
v=(await request(host,'sessions/'+v.code)).data.session;
v=(await request(host,`sessions/${v.code}/action`,{type:'round',revision:v.revision})).data.session;
const m=v.rounds[0].matches[0];
v=(await request(cookies.get(m.teams[0][0]),`sessions/${v.code}/action`,{type:'submit',revision:v.revision,matchId:m.id,matchVersion:1,score:[11,7]})).data.session;
v=(await request(cookies.get(m.teams[1][0]),`sessions/${v.code}/action`,{type:'confirm',revision:v.revision,matchId:m.id,matchVersion:2})).data.session;
if(v.rounds[0].matches[0].status!=='confirmed')throw new Error('Result not confirmed');
v=(await request(host,`sessions/${v.code}/action`,{type:'end',revision:v.revision})).data.session;
if(v.status!=='ended')throw new Error('Session not ended');
console.log('Hosted API passed: anonymous identities, persisted session, four separate player identities, round generation, opposing-team score confirmation and end-of-session lock. Verification session ended.');
