export type Availability='ready'|'break'|'left';
export type Scoring='11'|'15'|'21'|'timed';
export interface Player {id:string;name:string;owner?:string;claimHash?:string;initialSkill:number;skill:number;status:Availability;joinedRound:number;played:number;rested:number;eligible:number;credit:number;consecutiveRests:number;lastPlayed:number;waitingSince:number}
export interface Match {id:string;court:number;teams:[string[],string[]];status:'playing'|'pending'|'disputed'|'confirmed'|'void';score?:[number,number];submittedBy?:string;submittedTeam?:number;confirmedBy?:string;version:number;note?:string}
export interface Round {number:number;startedAt:number;scoring?:Scoring;matches:Match[];resting:string[];eligible:string[]}
export interface Audit {at:number;action:string;detail:string}
export interface Session {code:string;title:string;host:string;recoveryHash:string;courts:number;scoring:Scoring;seed:string;status:'lobby'|'live'|'ended';players:Player[];rounds:Round[];audit:Audit[];createdAt:number}
export interface View extends Omit<Session,'host'|'recoveryHash'|'players'> {players:Omit<Player,'owner'|'claimHash'>[];revision:number;isHost:boolean;myPlayerId:string|null;claimableIds:string[]}
export interface Action {type:string;[key:string]:unknown}
