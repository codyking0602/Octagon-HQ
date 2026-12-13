/** Official 2026 Emirates NBA Cup groups (NBA.com, Oct 27, 2026). */
export type CupGroupId = "EA"|"EB"|"EC"|"WA"|"WB"|"WC";
export type CupGroupPicks = Partial<Record<CupGroupId,string>>;
export const CUP_GROUPS = [
  {id:"EA",conference:"East",name:"East Group A",teams:["DET","TOR","ORL","MIL","BKN"]},
  {id:"EB",conference:"East",name:"East Group B",teams:["NYK","CLE","PHI","MIA","IND"]},
  {id:"EC",conference:"East",name:"East Group C",teams:["BOS","ATL","CHA","CHI","WAS"]},
  {id:"WA",conference:"West",name:"West Group A",teams:["DEN","HOU","PHX","DAL","UTA"]},
  {id:"WB",conference:"West",name:"West Group B",teams:["OKC","MIN","LAC","NOP","MEM"]},
  {id:"WC",conference:"West",name:"West Group C",teams:["SAS","LAL","POR","GSW","SAC"]},
] as const;
export const CUP_POINTS = {groups:30,quarterfinals:20,semifinals:20,champion:30} as const;
export function validCupPicks(value:unknown):value is CupGroupPicks {
  if(!value||typeof value!=="object"||Array.isArray(value))return false;
  return Object.entries(value).every(([group,team])=>{
    const g=CUP_GROUPS.find(x=>x.id===group);
    return !!g && typeof team==="string" && g.teams.some(id=>id===team);
  });
}
export function cupPickCount(picks:CupGroupPicks) {
  return CUP_GROUPS.filter(g=>!!picks[g.id]).length;
}
/** League-confirmed final standings: https://www.nba.com/news/emirates-nba-cup-2026-clinching-scenarios */
export const CUP_GROUP_WINNERS:Readonly<Record<CupGroupId,string>>={EA:"DET",EB:"PHI",EC:"ATL",WA:"DAL",WB:"MEM",WC:"POR"};
/** The two official wild cards earn a bonus, not a group-winner credit. */
export const CUP_WILDCARDS:Partial<Record<CupGroupId,string>>={EC:"BOS",WC:"SAS"};
export const CUP_WILDCARD_BONUS=2;
export function cupGroupOutcome(group:CupGroupId,team?:string):"winner"|"wildcard"|"eliminated"|"missing"{
  if(!team)return "missing";
  return team===CUP_GROUP_WINNERS[group]?"winner":team===CUP_WILDCARDS[group]?"wildcard":"eliminated";
}
export function cupWildcardCount(picks:CupGroupPicks){
  return CUP_GROUPS.filter(g=>cupGroupOutcome(g.id,picks[g.id])==="wildcard").length;
}
export function cupGroupPoints(picks:CupGroupPicks){
  return cupCorrectGroups(picks)*5+cupWildcardCount(picks)*CUP_WILDCARD_BONUS;
}
export function cupRankLabel(points:number,all:readonly number[]){
  const rank=1+all.filter(score=>score>points).length;
  return (all.filter(score=>score===points).length>1?"T-":"")+rank;
}
export const CUP_GROUP_FINAL_AT=Date.parse("2026-11-29T03:04:00Z");
export function cupGroupsFinal(now=Date.now()){return now>=CUP_GROUP_FINAL_AT;}
export function cupCorrectGroups(picks:CupGroupPicks){
  return CUP_GROUPS.filter(g=>picks[g.id]===CUP_GROUP_WINNERS[g.id]).length;
}
export const CUP_QUARTERFINALS=[
  {id:"E1",away:"BOS",home:"DET",startAt:"2026-12-06T00:30:00Z"},
  {id:"E2",away:"PHI",home:"ATL",startAt:"2026-12-05T00:00:00Z"},
  {id:"W1",away:"SAS",home:"DAL",startAt:"2026-12-05T02:30:00Z"},
  {id:"W2",away:"MEM",home:"POR",startAt:"2026-12-06T03:00:00Z"},
] as const;
/** Display order only; preserve stable saved slot IDs and dependency order. */
export const CUP_BRACKET_DISPLAY_SLOTS:readonly CupBracketSlot[]=["E2","W1","E1","W2","ES","WS","F"];
export const CUP_BRACKET_LOCK_AT=Date.parse("2026-12-05T00:00:00Z");
export type CupBracketSlot="E1"|"E2"|"W1"|"W2"|"ES"|"WS"|"F";
export type CupBracketPicks=Partial<Record<CupBracketSlot,string>>;
export function cupBracketOptions(slot:CupBracketSlot,picks:CupBracketPicks):string[]{
  const game=CUP_QUARTERFINALS.find(q=>q.id===slot);
  if(game)return [game.away,game.home];
  const slots:CupBracketSlot[]=slot==="ES"?["E1","E2"]:slot==="WS"?["W1","W2"]:["ES","WS"];
  return slots.map(key=>picks[key]).filter((team):team is string=>!!team);
}
export const CUP_BRACKET_SLOTS:readonly CupBracketSlot[]=["E1","E2","W1","W2","ES","WS","F"];
export function validCupBracket(picks:CupBracketPicks):picks is Required<CupBracketPicks>{
  return Object.keys(picks).length===7&&CUP_BRACKET_SLOTS.every(slot=>!!picks[slot]&&cupBracketOptions(slot,picks).includes(picks[slot]!));
}
export function changeCupBracket(picks:CupBracketPicks,slot:CupBracketSlot,team:string):CupBracketPicks{
  if(!cupBracketOptions(slot,picks).includes(team))return picks;
  const next={...picks,[slot]:team};
  for(const key of CUP_BRACKET_SLOTS)if(next[key]&&!cupBracketOptions(key,next).includes(next[key]!))delete next[key];
  return next;
}

export function normalizeCupKnockoutResults(value:unknown):CupBracketPicks{
  if(!value||typeof value!=="object"||Array.isArray(value))return {};
  const input=value as Record<string,unknown>;
  const results:CupBracketPicks={};
  for(const slot of CUP_BRACKET_SLOTS){
    const team=input[slot];
    const options=cupBracketOptions(slot,results);
    if(typeof team==="string"&&options.length===2&&options.includes(team))results[slot]=team;
  }
  return results;
}
export function cupBracketPoints(picks:CupBracketPicks,results:CupBracketPicks){
  return CUP_BRACKET_SLOTS.reduce((total,slot)=>total+(results[slot]&&picks[slot]===results[slot]?(slot==="F"?30:slot==="ES"||slot==="WS"?10:5):0),0);
}
