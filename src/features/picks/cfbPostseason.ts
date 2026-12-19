export type PostseasonOdds={source:string;book:string;observed_at:string;event_id:string;team_a:string;team_b:string;moneyline_a:number|null;moneyline_b:number|null;spread_a:number|null;spread_b:number|null};
export type ChampionshipOdds={source:string;book:string;observed_at:string;offers:{team:string;moneyline:number}[]};
export type PostseasonPreview={source:string;event_id:string;team_a:string;team_b:string;record_a:string|null;record_b:string|null;venue:string|null;neutral_site:boolean;url:string};
export type Contest = "bowl" | "cfp";
export type PostseasonPicks = Record<string,string>;
export type PostseasonGame = {id:string;contest:Contest;position:number;label:string;kickoff_at:string;team_a:string|null;team_b:string|null;from_a:string|null;from_b:string|null;points:number;winner:string|null;winner_score?:number|null;loser_score?:number|null;odds_snapshot?:PostseasonOdds|null;preview_snapshot?:PostseasonPreview|null};
export const CFP_LOCK_AT = Date.parse("2026-12-19T01:00:00Z");
// One-time outage recovery: new entrants only, before the next afternoon kickoff.
export const CFP_LATE_ENTRY_END = Date.parse("2026-12-19T20:30:00Z");
export function cfpLateEntryAllowed(now:number,games:PostseasonGame[],saved:PostseasonPicks){return now>=CFP_LOCK_AT&&now<CFP_LATE_ENTRY_END&&games.some(g=>g.contest==="cfp")&&!games.some(g=>g.contest==="cfp"&&!!saved[g.id]);}
export function cfpLateEntryStarted(game:PostseasonGame,now:number){return !!game.winner||now>=Date.parse(game.kickoff_at);}

export function postseasonOptions(game:PostseasonGame,picks:PostseasonPicks):string[]{
 return [game.team_a??picks[game.from_a??""],game.team_b??picks[game.from_b??""]].filter((team):team is string=>!!team);
}
export function changeBracket(games:PostseasonGame[],picks:PostseasonPicks,id:string,team:string){
 const game=games.find(g=>g.id===id);
 if(!game||!postseasonOptions(game,picks).includes(team))return picks;
 const next={...picks,[id]:team};
 for(const g of games.slice().sort((a,b)=>a.position-b.position))if(next[g.id]&&!postseasonOptions(g,next).includes(next[g.id]))delete next[g.id];
 return next;
}
export function completeBracket(games:PostseasonGame[],picks:PostseasonPicks){
 return games.length===11&&games.every(g=>postseasonOptions(g,picks).length===2&&postseasonOptions(g,picks).includes(picks[g.id]));
}
export function postseasonPoints(games:PostseasonGame[],picks:PostseasonPicks){
 return games.reduce((n,g)=>n+(g.winner&&g.winner===picks[g.id]?g.points:0),0);
}

// The settlement feed stores scores in winner/loser order, including neutral-site games.
export function postseasonFinalScore(game:PostseasonGame):string|null {
 const {winner,winner_score:w,loser_score:l}=game;
 return winner && typeof w==="number" && typeof l==="number" && Number.isInteger(w) && Number.isInteger(l) && w>l && l>=0 ? `${w}–${l}` : null;
}
