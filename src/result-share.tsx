import {useState} from 'react';
import {Copy,MessageCircle} from 'lucide-react';
import type {View} from './engine/types';
import {resultMessage} from './result-message';

export function ResultShare({view}:{view:View}){
 const [announce,setAnnounce]=useState(false);
 const [feedback,setFeedback]=useState('');
 const {text,restricted}=resultMessage(view,location.origin,announce);
 async function copy(){
  try{await navigator.clipboard.writeText(text);setFeedback('Message copied.');}
  catch{setFeedback('Select the preview text above to copy it manually.');}
 }
 return <div className="result-share">
  {restricted&&<label><input type="checkbox" checked={announce} onChange={e=>{setAnnounce(e.target.checked);setFeedback('');}}/>
   <span>Include hidden podium places<small>This reveals the top three places in this message only, including ties.</small></span>
  </label>}
  <div className="message-preview" aria-label="Message preview">{text}</div>
  <a className="button primary full" href={'https://wa.me/?text='+encodeURIComponent(text)} target="_blank" rel="noopener noreferrer"><MessageCircle size={19}/>Open WhatsApp</a>
  <button className="button outline full" onClick={copy}><Copy size={18}/>Copy message</button>
  <p role="status">{feedback||'Choose the chat and send the message in WhatsApp.'}</p>
 </div>;
}
