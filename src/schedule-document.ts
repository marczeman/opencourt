import type {Round,View} from './engine/types';

const SITE_ORIGIN='https://open-court-play.marczeman.chatgpt.site';
const graphemes=typeof Intl.Segmenter==='function'?new Intl.Segmenter(undefined,{granularity:'grapheme'}):null;
export interface ScheduleDocument {
 americano?:boolean;title:string;code:string;joinUrl:string;stamp:string;revision:number;
 players:{number:number;name:string}[];courts:number[];
 rounds:{number:number;current:boolean;matches:Record<number,string>;resting:string}[];
}
export type TextMeasure=(text:string,size:number,bold?:boolean)=>number;
export type PrintItem=
 |{kind:'text';text:string;x:number;y:number;size:number;bold?:boolean;color?:string}
 |{kind:'rect';x:number;y:number;width:number;height:number;fill:string;stroke?:string};
export interface ScheduleLayout {width:number;height:number;fontSize:number;items:PrintItem[];bottom:number;qr:{x:number;y:number;size:number}}

export function sessionJoinUrl(code:string,origin:string):string {
 if(!/^[A-Z0-9]{6}$/.test(code))throw new Error('A valid session code is needed to export the schedule.');
 const base=new URL(origin);
 if(!['https:','http:'].includes(base.protocol))throw new Error('Open the session in your browser before exporting.');
 const local=base.hostname==='localhost'||base.hostname==='[::1]'||/^127\./.test(base.hostname);
 // Only the origin and public session code are used, never invitation/recovery fragments.
 const url=new URL('/',local?SITE_ORIGIN:base.origin);url.searchParams.set('join',code);return url.href;
}

export function compactNumbers(values:number[]):string {
 const numbers=[...new Set(values)].sort((a,b)=>a-b),groups:string[]=[];
 for(let i=0;i<numbers.length;i++){
  const start=numbers[i];let end=start;
  while(numbers[i+1]===end+1)end=numbers[++i];
  groups.push(end-start>=2?`${start}-${end}`:end>start?`${start}, ${end}`:String(start));
 }
 return groups.join(', ')||'-';
}

export function scheduleDocument(view:View,origin:string,now=new Date()):ScheduleDocument {
 if(view.mode!=='jumble'&&view.mode!=='americano')throw new Error('Schedule PDF export is available for Jumble doubles and Americano.');
 const numbers=new Map(view.players.map((p,i)=>[p.id,i+1]));
 const number=(id:string)=>{const n=numbers.get(id);if(!n)throw new Error('The roster changed. Refresh the session and export again.');return n;};
 // A started round wins over any stale planned copy. Never regenerate pairings for export.
 const byRound=new Map<number,Round>();
 for(const r of view.upcomingRounds??[])byRound.set(r.number,r);
 for(const r of view.rounds)byRound.set(r.number,r);
 const rounds=[...byRound.values()].sort((a,b)=>a.number-b.number);
 if(!rounds.length)throw new Error('There are no scheduled rounds to export yet.');
 const current=view.status==='live'?view.rounds.at(-1)?.number:undefined;
 return {
  americano:view.mode==='americano',title:view.title,code:view.code,joinUrl:sessionJoinUrl(view.code,origin),revision:view.revision,
  stamp:new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeStyle:'short'}).format(now),
  players:view.players.map((p,i)=>({number:i+1,name:p.name})),
  courts:[...new Set(rounds.flatMap(r=>r.matches.map(m=>m.court)))].sort((a,b)=>a-b),
  rounds:rounds.map(r=>({number:r.number,current:r.number===current,
   matches:Object.fromEntries(r.matches.map(m=>[m.court,`${m.teams[0].map(number).join(' & ')} vs ${m.teams[1].map(number).join(' & ')}${m.status==='void'?' (void)':''}`])),
   resting:compactNumbers(r.resting.map(number))})),
 };
}

export function wrapPrintText(text:string,width:number,size:number,measure:TextMeasure,bold=false):string[] {
 const result:string[]=[];let line='';
 for(const word of text.split(/\s+/u)){
  if(line&&measure(`${line} ${word}`,size,bold)<=width){line+=` ${word}`;continue;}
  if(line)result.push(line);line='';
  if(measure(word,size,bold)<=width){line=word;continue;}
  // Break long names at grapheme boundaries, preserving accents and emoji sequences.
  const segments=graphemes?Array.from(graphemes.segment(word),part=>part.segment):Array.from(word);
  for(const part of segments){if(line&&measure(line+part,size,bold)>width){result.push(line);line='';}line+=part;}
 }
 if(line||!result.length)result.push(line);return result;
}

function candidate(doc:ScheduleDocument,measure:TextMeasure,width:number,height:number,fontSize:number,legendColumns:number):ScheduleLayout {
 const margin=24,usable=width-margin*2,items:PrintItem[]=[],qr={x:width-margin-86,y:22,size:86};
 const text=(value:string,x:number,y:number,size:number,bold=false,color='#203b31')=>items.push({kind:'text',text:value,x,y,size,bold,color});
 const rect=(x:number,y:number,w:number,h:number,fill:string,stroke?:string)=>items.push({kind:'rect',x,y,width:w,height:h,fill,stroke});
 text(doc.americano?'OPEN COURT     /     AMERICANO':'OPEN COURT     /     JUMBLE DOUBLES',margin,35,10,true,'#486244');
 const titleLines=wrapPrintText(doc.title,usable-115,22,measure,true);
 titleLines.forEach((line,i)=>text(line,margin,62+i*25,22,true));
 const headerEnd=97+(titleLines.length-1)*25+17;
 text(`${doc.players.length} players    /    ${doc.courts.length} court${doc.courts.length===1?'':'s'}    /    ${doc.rounds.length} round${doc.rounds.length===1?'':'s'}`,margin,headerEnd-32,11);
 text(`Join code  ${doc.code}`,margin,headerEnd-11,12,true);
 text(new URL(doc.joinUrl).host,margin+135,headerEnd-11,9,false,'#526258');
 text('Scan to join',qr.x+(qr.size-measure('Scan to join',10,true))/2,headerEnd,10,true);
 let y=headerEnd+19;
 text('PLAYER NUMBERS',margin,y,10,true);y+=10;
 const legendGap=12,legendWidth=(usable-legendGap*(legendColumns-1))/legendColumns,lineHeight=fontSize*1.2;
 for(let start=0;start<doc.players.length;start+=legendColumns){
  const cells=doc.players.slice(start,start+legendColumns).map(p=>wrapPrintText(`${p.number}. ${p.name}`,legendWidth,fontSize,measure));
  cells.forEach((lines,i)=>lines.forEach((line,j)=>text(line,margin+i*(legendWidth+legendGap),y+fontSize+j*lineHeight,fontSize)));
  y+=Math.max(...cells.map(c=>c.length))*lineHeight+fontSize*.45;
 }
 y+=14;text('ROUND SCHEDULE',margin,y,10,true);y+=10;
 const roundWidth=Math.max(32,fontSize*3.7);
 const hasRests=doc.rounds.some(r=>r.resting!=='-');
 const restWidth=hasRests?Math.min(usable*.32,Math.max(64,usable*.17,usable- roundWidth-doc.courts.length*fontSize*8.9)):0;
 const courtWidth=(usable-roundWidth-restWidth)/Math.max(1,doc.courts.length);
 const widths=[roundWidth,...doc.courts.map(()=>courtWidth),...(hasRests?[restWidth]:[])];
 const headings=['Round',...doc.courts.map(c=>`Court ${c}`),...(hasRests?['Resting']:[])];
 const padding=Math.max(2,fontSize*.32),headerHeight=fontSize*1.9;
 const longest=Math.max(...doc.rounds.flatMap(r=>Object.values(r.matches).map(m=>measure(m,1))));
 const singleLineSize=(courtWidth-2*padding)/longest;
 const matchSize=singleLineSize>=fontSize*.8?Math.min(fontSize,singleLineSize):fontSize;
 const columnSize=(i:number)=>i>=1&&i<=doc.courts.length?matchSize:fontSize;
 let x=margin;
 headings.forEach((heading,i)=>{rect(x,y,widths[i],headerHeight,'#183e32');text(heading,x+padding,y+fontSize*1.28,fontSize*.83,true,'#ffffff');x+=widths[i];});
 y+=headerHeight;
 const rows=doc.rounds.map(r=>{
  const values=[`${r.number}${r.current?' *':''}`,...doc.courts.map(c=>r.matches[c]??'-'),...(hasRests?[r.resting]:[])];
  return values.map((value,i)=>{
   const available=widths[i]-padding*2;
   if(value.includes(' vs ')&&measure(value,matchSize)>available+.01){
    const [teamA,teamB]=value.split(' vs ');
    return [...wrapPrintText(teamA,available,fontSize,measure),...wrapPrintText(`vs ${teamB}`,available,fontSize,measure)];
   }
   return wrapPrintText(value,available+.01,columnSize(i),measure,i===0);
  });
 });
 const heights=rows.map(lines=>Math.max(...lines.map(c=>c.length))*lineHeight+padding*2);
 const extra=Math.max(0,Math.min(fontSize*1.5,(height-y-68-heights.reduce((sum,h)=>sum+h,0))/rows.length));
 rows.forEach((lines,index)=>{
  const r=doc.rounds[index],rowHeight=heights[index]+extra;
  let x=margin;
  lines.forEach((cell,i)=>{
   rect(x,y,widths[i],rowHeight,r.current?'#e6edcf':index%2?'#f2f5ee':'#ffffff','#d8dfd2');
   const baseline=y+(rowHeight-(cell.length-1)*lineHeight)/2+columnSize(i)*.35;
   cell.forEach((line,j)=>text(line,x+padding,baseline+j*lineHeight,columnSize(i),i===0));x+=widths[i];
  });y+=rowHeight;
 });
 y+=13;
 const notes=[doc.rounds.some(r=>r.current)?'* Current round':'',doc.rounds.some(r=>/\d-\d/.test(r.resting))?'Resting ranges include every number, e.g. 5-8 means 5, 6, 7, 8.':''].filter(Boolean);
 if(notes.length)text(notes.join('     '),margin,y,8,false,'#526258');
 text(`Exported ${doc.stamp}`,margin,height-32,8,false,'#526258');
 text('Plans can change when players or courts change. Scan the QR code for the live session.',margin,height-19,8,false,'#526258');
 return {width,height,fontSize:matchSize,items,bottom:y,qr};
}

export function layoutSchedule(doc:ScheduleDocument,measure:TextMeasure):ScheduleLayout {
 // Choose the largest text that fits one A4 sheet, preferring portrait at equal size.
 for(let size=13;size>=2;size-=.25){
  for(const [width,height] of [[595.276,841.89],[841.89,595.276]]){
   const candidates=[2,3,4,5].map(cols=>candidate(doc,measure,width,height,size,cols)).filter(c=>c.bottom<=height-49);
   if(candidates.length)return candidates.sort((a,b)=>a.bottom-b.bottom)[0];
  }
 }
 throw new Error('This schedule is too large for one A4 page. Reduce the number of planned rounds and export again.');
}
