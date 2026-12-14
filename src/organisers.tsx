import {useState} from 'react';
import {ChevronDown,ShieldCheck} from 'lucide-react';
import type {View} from './engine/types';
import './organisers.css';

export function Organisers({view,busy,onInvite,onRemove,onName}:{view:View;busy:boolean;onInvite:(id?:string)=>void;onRemove:(id:string)=>void;onName:(name:string)=>Promise<boolean>}){
 const me=view.organisers.find(o=>o.id===view.myOrganiserId),[draft,setDraft]=useState<string|null>(null);
 const name=draft??me?.name??'';
 const names=view.organisers.map(o=>o.name||(o.role==='host'?'Host name not added':'Co-host name not added'));
 return <details className="organisers" open={view.isHost&&!me?.name}>
  <summary><ShieldCheck size={19}/><span><strong>Hosts</strong><span>{names.slice(0,2).join(' · ')}{names.length>2?` +${names.length-2}`:''}</span></span><ChevronDown size={18}/></summary>
  <div className="organisers-body"><p>Ask these organisers for help. They can manage players, correct results and move everyone to the next round.</p>
   <ul>{view.organisers.map(o=><li key={o.id}><div><strong>{o.name||'Name not added'}{o.id===view.myOrganiserId?' (you)':''}</strong><span>{o.role==='host'?'Host':'Co-host'}</span></div>{view.isOwner&&o.role==='cohost'&&<button className="button outline small" disabled={busy} onClick={()=>onRemove(o.id)} aria-label={`Remove co-host access for ${o.name}`}>Remove access</button>}</li>)}</ul>
   {view.isHost&&<form className="organiser-name-form" onSubmit={e=>{e.preventDefault();void onName(name).then(ok=>{if(ok)setDraft(current=>current===name?null:current);});}}><label>Your organiser name<input required maxLength={32} value={name} onChange={e=>setDraft(e.target.value)} autoComplete="nickname"/><small>Shown to everyone in this session. Add yourself to the playing roster separately if you’re playing.</small></label><button className="button outline small" disabled={busy||!name.trim()||name.trim()===me?.name}>Save name</button></form>}
   {view.isOwner&&<div className="organiser-invitations"><button className="button outline" disabled={busy} onClick={()=>onInvite()}>Invite co-host</button><p>Send a private, one-use link. They’ll enter their name when accepting. They don’t need to be on the playing roster.</p>{view.pendingCohostInvites.length>0&&<ul aria-label="Pending co-host invitations">{view.pendingCohostInvites.map((invite,i)=><li key={invite.id}><div><strong>Invitation {i+1}</strong><span>Not accepted yet</span></div><div className="invite-actions"><button className="button outline small" disabled={busy} onClick={()=>onInvite(invite.id)} aria-label={`Replace invitation ${i+1}`}>New link</button><button className="button outline small" disabled={busy} onClick={()=>onRemove(invite.id)} aria-label={`Cancel invitation ${i+1}`}>Cancel</button></div></li>)}</ul>}</div>}
  </div>
 </details>;
}

export function CohostAcceptance({sessionName,busy,onAccept}:{sessionName:string;busy:boolean;onAccept:(name:string)=>void}){
 const[name,setName]=useState('');
 return <form onSubmit={e=>{e.preventDefault();onAccept(name);}}><p className="dialog-intro">Help organise <strong>{sessionName}</strong>. Co-hosts can advance rounds, manage players and settings, and correct past results.</p><label>Your name<input required maxLength={32} autoComplete="nickname" value={name} onChange={e=>setName(e.target.value)} placeholder="Name participants will recognise"/></label><p className="fine-print">Your name will appear in Hosts. This does not add you to the playing roster.</p><button className="button primary full" disabled={busy||!name.trim()}>Join as co-host</button></form>;
}
