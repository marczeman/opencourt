import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {makePlayer} from '../src/engine/session';
import type {Match,Round} from '../src/engine/types';
import {PlayerSummary} from '../src/player-summary';

const players=['Alex','Morgan','Taylor','Sam','Robin'].map(name=>({...makePlayer(name,3,1,0),id:name}));
function round(number:number,status:Match['status'],score?:Match['score']):Round{
 return {number,startedAt:0,eligible:players.map(p=>p.id),resting:['Robin'],matches:[
  {id:String(number),court:1,teams:[['Taylor','Sam'],['Alex','Morgan']],status,version:0,score}
 ]};
}
function summary(rounds:Round[],isHost=true,player=players[0]){
 return renderToStaticMarkup(createElement(PlayerSummary,{view:{players,rounds,isHost,leaderboard:null},player}));
}
test('player history puts own score first, groups partners and counts only confirmed games',()=>{
 const rounds=[round(1,'confirmed',[8,15]),round(2,'pending',[15,11])];
 const html=summary(rounds);
 assert.match(html,/Morgan ×2/);
 assert.match(html,/Round 2.*11–15.*Saved.*Round 1.*15–8.*Win/);
 assert.match(html,/1W · 0L/);
 assert.doesNotMatch(summary(rounds,false),/1W · 0L/);
 assert.match(summary(rounds,true,players[2]),/0W · 1L.*8–15.*Loss/);
 assert.match(summary(rounds,true,players[4]),/No games yet/);
});
test('unscored games show pairings without a win or loss',()=>{
 assert.match(summary([round(1,'completed')]),/With Morgan.*Taylor &amp; Sam.*Played/);
});
