import {type PostseasonGame,type PostseasonPicks,postseasonOptions} from "./cfbPostseason";

export const CFP_SEEDS:Record<string,number>={"Georgia Bulldogs":1,"Utah Utes":2,"Notre Dame Fighting Irish":3,"Wake Forest Demon Deacons":4,"Texas Longhorns":5,"Tennessee Volunteers":6,"Miami Hurricanes":7,"BYU Cougars":8,"Indiana Hoosiers":9,"Texas Tech Red Raiders":10,"Iowa Hawkeyes":11,"Boise State Broncos":12};
export const CFP_ROUNDS=[
 {id:"first",label:"First round",short:"1st round",points:1},
 {id:"quarter",label:"Quarterfinals",short:"Quarters",points:2},
 {id:"semi",label:"Semifinals",short:"Semis",points:4},
 {id:"final",label:"Championship",short:"Final",points:8},
] as const;
export type CfpRoundId=(typeof CFP_ROUNDS)[number]["id"];
export function cfpRoundGames(games:readonly PostseasonGame[],round:CfpRoundId){
 const points=CFP_ROUNDS.find(r=>r.id===round)?.points;
 return games.filter(g=>g.contest==="cfp"&&g.points===points).sort((a,b)=>a.position-b.position);
}
export function cfpValidPick(game:PostseasonGame,picks:PostseasonPicks){
 const teams=postseasonOptions(game,picks);
 return teams.length===2&&teams.includes(picks[game.id]);
}
export function cfpInitialRound(games:readonly PostseasonGame[],picks:PostseasonPicks,locked:boolean):CfpRoundId{
 return CFP_ROUNDS.find(round=>cfpRoundGames(games,round.id).some(g=>locked?!g.winner:!cfpValidPick(g,picks)))?.id??"final";
}
export function cfpSourceLabel(game:PostseasonGame){
 if(game.points===1){
  const a=CFP_SEEDS[game.team_a??""];const b=CFP_SEEDS[game.team_b??""];
  return a&&b?`No. ${a} vs No. ${b}`:"First round";
 }
 return game.label;
}
export function cfpSlots(game:PostseasonGame,games:readonly PostseasonGame[],picks:PostseasonPicks){
 return [{team:game.team_a,source:game.from_a},{team:game.team_b,source:game.from_b}].map(slot=>{
  const previous=games.find(g=>g.id===slot.source);
  return {team:slot.team??(previous?picks[previous.id]??previous.winner??null:null),from:previous?cfpSourceLabel(previous):null,actualTeam:slot.team??previous?.winner??null};
 });
}
export function cfpAdvanceLabel(game:PostseasonGame,games:readonly PostseasonGame[]){
 return games.find(next=>next.from_a===game.id||next.from_b===game.id)?.label??"National champion";
}
