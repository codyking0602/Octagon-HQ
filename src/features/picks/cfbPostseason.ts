export type Contest = "bowl" | "cfp";
export type PostseasonPicks = Record<string,string>;
export type PostseasonGame = {id:string;contest:Contest;position:number;label:string;kickoff_at:string;team_a:string|null;team_b:string|null;from_a:string|null;from_b:string|null;points:number;winner:string|null};
export const CFP_LOCK_AT = Date.parse("2026-12-19T01:00:00Z");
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
