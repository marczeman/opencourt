export type Availability='ready'|'break'|'left';
export type Scoring='fixed'|'11'|'15'|'21'|'timed';
export type PlayMode='americano'|'mexicano'|'auto_skill'|'jumble'|'balanced';
export type Ranking='win_percentage'|'strength';
export type LeaderboardVisibility='full_blur'|'full'|'top_half'|'top_n'|'none'|'off';
export interface LeaderboardEntry {totalPoints?:number;restCredit?:number;playerId:string;rank:number;games:number;wins:number;losses:number;draws:number;pointsFor:number;pointsAgainst:number;winPercentage:number;averagePointDifference:number}
export type BlurCounts={top:number;bottom:number};
export type LeaderboardFields={blur?:BlurCounts;record:boolean;strength:boolean};
export type VisibleEntry=Omit<LeaderboardEntry,'wins'|'losses'|'draws'>&{wins?:number;losses?:number;draws?:number;estimate?:number};
export interface LeaderboardView {points?:boolean;blur?:BlurCounts;ranking?:Ranking;entries:VisibleEntry[];hasResults:boolean;cutoffTied:boolean}
export interface Player {id:string;name:string;owner?:string;claimHash?:string;claimRole?:'cohost';cohost?:boolean;unseeded?:boolean;savedStartingSkill?:number;initialSkill:number;skill:number;status:Availability;joinedRound:number;played:number;rested:number;eligible:number;credit:number;consecutiveRests:number;lastPlayed:number;waitingSince:number}
export interface Match {id:string;court:number;teams:[string[],string[]];status:'scheduled'|'playing'|'pending'|'disputed'|'confirmed'|'completed'|'void';score?:[number,number];submittedBy?:string;submittedTeam?:number;confirmedBy?:string;version:number;note?:string}
export interface Round {ratingModel?:'responsive';number:number;startedAt:number;scoring?:Scoring;recordScores?:boolean;matches:Match[];resting:string[];eligible:string[]}
export interface Audit {at:number;action:string;detail:string}
export interface Cohost {id:string;name?:string;actor?:string;inviteHash?:string}
export interface OrganiserView {id:string;name:string;role:'host'|'cohost'}
export interface PodiumOptions {manual:boolean;showStandings:boolean;unblurBottom:boolean}
export interface Session {mixedRounds?:number;podiumAt?:number;podiumRun?:PodiumOptions & {step:number;changedAt:number};fixedPoints?:number;restPoints?:number;displayLeaderboard?:boolean;ranking?:Ranking;leaderboardFields?:LeaderboardFields;balance?:import('./balanced').BalanceState;code:string;title:string;host:string;hostName?:string;cohosts?:Cohost[];recoveryHash:string;courts:number;scoring:Scoring;mode?:PlayMode;recordScores?:boolean;totalRounds?:number;upcomingRounds?:Round[];leaderboardVisibility?:LeaderboardVisibility;leaderboardLimit?:number;seed:string;status:'lobby'|'live'|'ended';players:Player[];rounds:Round[];audit:Audit[];createdAt:number}
export type ViewPlayer=Omit<Player,'savedStartingSkill'|'owner'|'claimHash'|'claimRole'|'cohost'|'skill'|'initialSkill'>&Partial<Pick<Player,'skill'|'initialSkill'>>;
export interface View extends Omit<Session,'host'|'recoveryHash'|'players'|'cohosts'> {preview?:{teams:string[][];chance:number;court:number}[];analysis?:ReturnType<typeof import("./balanced").analyse>;players:ViewPlayer[];organisers:OrganiserView[];pendingCohostInvites:{id:string}[];myOrganiserId:string|null;leaderboard:LeaderboardView|null;revision:number;isHost:boolean;isOwner:boolean;isCohost:boolean;myPlayerId:string|null;claimableIds:string[]}
export interface Action {type:string;[key:string]:unknown}
