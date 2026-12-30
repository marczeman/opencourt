import test from 'node:test';
import assert from 'node:assert/strict';
import {awardCue,sampleRate} from '../src/podium-audio';
import {revealTime} from '../src/engine/display';

test('each podium cue has a drumroll and celebration, with headroom and a quiet ending',()=>{
 for(const rank of [3,2,1]){
  const cue=awardCue(rank);
  const rms=(from:number,to:number)=>{
   const clip=cue.slice(Math.floor(from*sampleRate),Math.floor(to*sampleRate));
   return Math.sqrt(clip.reduce((sum,v)=>sum+v*v,0)/clip.length);
  };
  assert.ok(cue.every(value=>Number.isFinite(value)&&Math.abs(value)<.8));
  assert.ok(rms(.45,.8)>.01);
  assert.ok(rms(1.1,2.1)>.01);
  assert.ok(rms(cue.length/sampleRate-.1,cue.length/sampleRate)<.001);
  if(rank!==1)assert.ok(cue.length/sampleRate*1000<revealTime(1)-revealTime(0));
  else assert.ok(rms(3.1,3.5)>.01);
 }
});
