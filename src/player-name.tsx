import {useState} from 'react';
import {Check} from 'lucide-react';
import type {ViewPlayer} from './engine/types';

export function PlayerNameForm({player,roster,busy,onRename}:{
 player:ViewPlayer;roster:ViewPlayer[];busy:boolean;onRename:(name:string,previousName:string)=>void;
}){
 const [original]=useState(player.name);
 const [draft,setDraft]=useState(original);
 const name=draft.trim().replace(/\s+/g,' ');
 const duplicate=roster.some(other=>other.id!==player.id&&other.name.toLowerCase()===name.toLowerCase());
 const error=player.name!==original?'Another host changed this name. Reopen the player to review it.':
  duplicate?'That name is already on the roster.':'';
 const disabled=!!error||busy||!name||name===original;
 return <form className="player-name-form" onSubmit={e=>{e.preventDefault();if(!disabled)onRename(name,original);}}>
  <label>Player name<input required autoComplete="off" maxLength={32} value={draft} onChange={e=>setDraft(e.target.value)} aria-invalid={!!error} aria-describedby="player-name-help"/></label>
  <p id="player-name-help" className="dialog-intro" role="status">{error||'Updates the name in every round. Pairings and scores stay the same.'}</p>
  <button className="button primary full" type="submit" disabled={disabled}>Save name <Check size={18}/></button>
 </form>;
}
