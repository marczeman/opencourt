/** Short, local award cues. No recordings, network requests or ongoing audio loop. */
export const sampleRate=24000;
const tau=2*Math.PI;
export function awardCue(rank:number){
 const gold=rank===1;
 const samples=new Float32Array(sampleRate*(gold?4.6:3.2));
 let seed=rank*709;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 function hit(at:number,duration:number,level:number,frequency:number,snare=false){
  const start=Math.round(at*sampleRate);
  let low=0,high=0;
  for(let i=0;i<duration*sampleRate&&start+i<samples.length;i++){
   const t=i/sampleRate,noise=rand()*2-1;
   low+=.11*(noise-low);
   high+=(snare ? .78 : .53)*(noise-high);
   const envelope=Math.min(1,t*900)*Math.exp(-6*t/duration);
   const body=Math.sin(tau*frequency*t)*Math.exp(-12*t/duration);
   samples[start+i]+=level*envelope*((high-low)+(snare ? .55 : .18)*body);
  }
 }
 // Accelerating snare strokes, ending just before the name appears.
 for(let i=0;i<19;i++){
  const p=i/19;
  hit(.03+.81*(1.35*p-.35*p*p),.135,(.055+.24*p)*(i%2 ? .82 : 1),182+rand()*30,true);
 }
 // Layer many independently timed three-part claps, with a short room tail.
 const length=gold?2.85:1.73;
 for(let i=0;i<(gold?550:290);i++){
  const p=rand(),time=.94+length*p,level=(.05+rand()**3*.28)*Math.min(1,p*15,(1-p)*3);
  const f=620+rand()*640;
  hit(time,.064,level,f);
  hit(time+.006,.06,level*.78,f*.91);
  hit(time+.014,.14,level*.51,f*1.12);
 }
 // A short brass figure resolves into a major chord for first place.
 if(gold){
  const note=(at:number,hz:number,length:number,level:number)=>{
   const start=Math.round(at*sampleRate);
   for(let i=0;i<length*sampleRate;i++){
    const t=i/sampleRate,phase=tau*hz*t+.04*Math.sin(t*tau*5);
    const env=Math.min(1,t/.024,(length-t)/.12)*Math.exp(-.8*t);
    samples[start+i]+=level*env*(Math.sin(phase)+.46*Math.sin(2*phase)+.23*Math.sin(3*phase)+.12*Math.sin(4*phase));
   }
  };
  note(.87,392,.26,.14);note(1.08,523.25,.27,.14);note(1.3,659.25,.32,.14);
  for(const hz of [392,523.25,659.25,784])note(1.58,hz,1.28,.085);
 }
 for(let i=0;i<samples.length;i++){
  const wet=samples[i]+.24*(samples[i-1511]||0)+.14*(samples[i-2313]||0);
  samples[i]=Math.tanh(wet*1.3)*.78;
 }
 return samples;
}

export function playAward(context:AudioContext,rank:number){
 const data=awardCue(rank);
 const buffer=context.createBuffer(1,data.length,sampleRate);
 buffer.copyToChannel(data,0);
 const source=context.createBufferSource();
 source.buffer=buffer;
 source.connect(context.destination);
 source.start();
 return ()=>{source.stop();source.disconnect();};
}
