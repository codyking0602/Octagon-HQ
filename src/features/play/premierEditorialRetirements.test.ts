import { it,expect } from "vitest";
import { PREMIER_BAR_TRIVIA_RETIRED_IDS as bar, PREMIER_SPORTS_FEUD_RETIRED_IDS as feud, omitEditorialRetirements} from "./premierEditorialRetirements";
import {BAR_TRIVIA_QUESTION_BANK} from "./barTriviaQuestionBank";
import {NBA_BAR_TRIVIA_QUESTION_BANK} from "../nba/nbaBarTriviaQuestionBank";
import {buildBarTriviaRun} from "../games/barTriviaEngine";
import {buildSportsFeudCasualPack} from "./sportsFeudDailyBanks";
import {buildNbaSportsFeudCasualPack,NBA_SPORTS_FEUD_MAIN,NBA_SPORTS_FEUD_FAST} from "../nba/nbaSportsFeudBank";
import {NFL_FEUD_REBUILD_CANDIDATES,CFB_FEUD_REBUILD_CANDIDATES} from "./footballSportsFeudRebuildCandidates";
import {UFC_V2_APPROVED_MAIN_IDS,UFC_V2_APPROVED_FAST_IDS} from "./ufcSportsFeudV2EditorialReleaseGate";
import {buildApprovedSportsFeudWeeklySetup} from "./familyFeudDailyCore";
import {buildApprovedBarTriviaWeeklyRun} from "./barTriviaDailyRuntime";

it("excludes the 93 audited retirements from forward selection while retaining authored and historical evidence",()=>{
 expect(bar.size).toBe(11);expect(feud.size).toBe(82);
 const eligible=[...BAR_TRIVIA_QUESTION_BANK,...NBA_BAR_TRIVIA_QUESTION_BANK];
 const retiredInBar=eligible.filter(q=>bar.has(q.id)).map(q=>q.id);
 const sources={
  nfl:[...NFL_FEUD_REBUILD_CANDIDATES.main,...NFL_FEUD_REBUILD_CANDIDATES.fast].map(q=>q.id),
  cfb:[...CFB_FEUD_REBUILD_CANDIDATES.main,...CFB_FEUD_REBUILD_CANDIDATES.fast].map(q=>q.id),
  ufc:[...UFC_V2_APPROVED_MAIN_IDS,...UFC_V2_APPROVED_FAST_IDS],
  nba:[...NBA_SPORTS_FEUD_MAIN,...NBA_SPORTS_FEUD_FAST].map(q=>"nba-feud-"+q.id)
 };
 const exposures=Object.fromEntries(Object.entries(sources).map(([league,ids])=>[league,ids.filter(id=>feud.has(id))]));
 expect(retiredInBar).toHaveLength(11);
 expect(Object.values(exposures).flat()).toHaveLength(82);
 const draws:Record<string,number>={};
 for(const league of ["nfl","cfb","ufc","nba"] as const){
  for(let i=0;i<250;i++){
   const seed="premier-editorial-retirement-test:"+league+":"+i;
   const pack=league==="nba"?buildNbaSportsFeudCasualPack(seed):buildSportsFeudCasualPack(league,seed);
   const qs=[...pack.mainBoards,...pack.fastMoney];
   expect(qs).toHaveLength(7);
   expect(qs.some(q=>feud.has(q.id))).toBe(false);
   const b=buildBarTriviaRun(omitEditorialRetirements(eligible,bar),league,{now:new Date("2050-01-03T12:00:00Z"),currentEventTarget:0,random:()=>((i*379+127)%1000)/1000});
   expect(b).toHaveLength(10);expect(b.some(q=>bar.has(q.id))).toBe(false);
   draws[league]=(draws[league]??0)+17;
  }
 }
 // Exact forbidden row cannot enter a future Weekly board even if otherwise structurally accepted.
 const ids=buildBarTriviaRun(eligible,"ufc",{now:new Date("2050-01-03T12:00:00Z"),currentEventTarget:0,random:()=>.31}).map(q=>q.id);
 expect(()=>buildApprovedBarTriviaWeeklyRun(eligible,"ufc","2050-01-03","ufc-weekly-premier-v1",[...ids.slice(0,9),"ufc-r1-eight-sides"])).toThrow();
 const pack=buildSportsFeudCasualPack("nfl","premier-retirement-rejection");
 const blocked="nfl-feud-r2-fast-watch-a-game";
 const rejected={...pack,fastMoney:[{...pack.fastMoney[0]!,id:blocked},...pack.fastMoney.slice(1)]};
 expect(()=>buildApprovedSportsFeudWeeklySetup("nfl","2050-01-03","football-weekly-premier-v1",{
  pack:rejected,main:rejected.mainBoards.map(q=>q.id),fast:rejected.fastMoney.map(q=>q.id),
 })).toThrow(/descriptor or content binding/);
 expect(Object.values(draws).reduce((a,b)=>a+b,0)).toBe(17000);
 // Raw content remains intact; only new Casual/Weekly selection is filtered.

});
