import {PDFDocument,StandardFonts,rgb} from 'pdf-lib';
import QRCode from 'qrcode';
import {layoutSchedule,scheduleDocument,type ScheduleDocument} from './schedule-document';
import type {View} from './engine/types';

const ink=(hex:string)=>rgb(...[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255) as [number,number,number]);
const family='Arial, "Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif';

export async function renderSchedulePdf(doc:ScheduleDocument,canvas:HTMLCanvasElement){
 const pdf=await PDFDocument.create();
 pdf.setTitle(`${doc.title} - ${doc.americano?'Americano':'Jumble doubles'} schedule`);pdf.setAuthor('Open Court');
 const regular=pdf.embedStandardFont(StandardFonts.Helvetica),bold=pdf.embedStandardFont(StandardFonts.HelveticaBold);
 const supported=new Set(regular.getCharacterSet());
 const native=(s:string)=>Array.from(s).every(ch=>supported.has(ch.codePointAt(0)!));
 // Measure each string once at a reference size, including during A4 fitting.
 const widths=new Map<string,number>();
 const measure=(s:string,size:number,strong=false)=>{
  const key=Number(strong)+s;
  let width=widths.get(key);
  if(width===undefined){
   if(native(s))width=(strong?bold:regular).widthOfTextAtSize(s,1);
   else{
    const ctx=canvas.getContext('2d')!;
    ctx.font=`${strong?'bold ':''}64px ${family}`;
    width=ctx.measureText(s).width/64;
   }
   widths.set(key,width);
  }
  return width*size;
 };
 const layout=layoutSchedule(doc,measure);
 const page=pdf.addPage([layout.width,layout.height]);
 for(const item of layout.items){
  const {x}=item,y=layout.height-item.y;
  if(item.kind==='rect'){
   page.drawRectangle({x,y:y-item.height,width:item.width,height:item.height,color:ink(item.fill),
    ...(item.stroke?{borderColor:ink(item.stroke),borderWidth:.45}:{})});
  }else if(native(item.text)){
   page.drawText(item.text,{x,y,size:item.size,font:item.bold?bold:regular,color:ink(item.color??'#203b31')});
  }else{
   // Use device fonts only for names outside the built-in PDF font's character set.
   const scale=6;
   canvas.width=Math.ceil((measure(item.text,item.size,item.bold)+4)*scale);
   canvas.height=Math.ceil(item.size*2*scale);
   const ctx=canvas.getContext('2d')!;
   ctx.font=`${item.bold?'bold ':''}${item.size*scale}px ${family}`;
   ctx.fillStyle=item.color??'#203b31';ctx.textAlign='left';
   ctx.fillText(item.text,2*scale,item.size*1.4*scale,canvas.width-4*scale);
   const image=await pdf.embedPng(canvas.toDataURL('image/png'));
   page.drawImage(image,{x:x-2,y:y+item.size*1.4-canvas.height/scale,width:canvas.width/scale,height:canvas.height/scale});
  }
 }
 // Keep the QR itself vector-sharp, including its four-module white quiet zone.
 const qr=QRCode.create(doc.joinUrl,{errorCorrectionLevel:'M'}),cell=layout.qr.size/(qr.modules.size+8);
 for(let row=0;row<qr.modules.size;row++)for(let col=0;col<qr.modules.size;col++)if(qr.modules.get(row,col)){
  page.drawRectangle({x:layout.qr.x+(col+4)*cell,y:layout.height-layout.qr.y-(row+5)*cell,width:cell,height:cell,color:rgb(0,0,0)});
 }
 const bytes=await pdf.save();canvas.width=0;canvas.height=0;
 return {bytes,fontSize:layout.fontSize};
}

export async function exportSchedulePdf(view:View,origin:string){
 const doc=scheduleDocument(view,origin),result=await renderSchedulePdf(doc,document.createElement('canvas'));
 const url=URL.createObjectURL(new Blob([new Uint8Array(result.bytes).buffer],{type:'application/pdf'}));
 const anchor=document.createElement('a');anchor.href=url;anchor.download=`open-court-${view.code}-schedule.pdf`;
 document.body.append(anchor);anchor.click();anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
 return result.fontSize;
}
