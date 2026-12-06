import {describe,it,expect} from "vitest";
import {CUP_GROUP_WINNERS,cupGroupPoints,cupWildcardCount,cupGroupOutcome,cupRankLabel,CUP_BRACKET_DISPLAY_SLOTS,cupCorrectGroups,cupGroupsFinal,CUP_BRACKET_LOCK_AT,cupBracketPoints,normalizeCupKnockoutResults,validCupBracket,changeCupBracket} from "./nbaCup2026";
describe("NBA Cup official settlement and bracket",()=>{
  it("settles official winners, not point differential or wildcard teams",()=>{
    expect(cupGroupsFinal(Date.parse("2026-11-27T12:00:00Z"))).toBe(false);
    expect(cupGroupsFinal(Date.parse("2026-11-30T12:00:00Z"))).toBe(true);
    expect(cupCorrectGroups(CUP_GROUP_WINNERS)).toBe(6);
    expect(cupCorrectGroups({EA:"DET",EB:"PHI",EC:"BOS",WC:"SAS"})).toBe(2);
  });
  it("validates a coherent seven-pick bracket and invalidates descendants",()=>{
    const picks={E1:"DET",E2:"ATL",W1:"DAL",W2:"POR",ES:"DET",WS:"DAL",F:"DET"} as const;
    expect(validCupBracket(picks)).toBe(true);
    expect(validCupBracket({...picks,F:"BOS"})).toBe(false);
    expect(changeCupBracket(picks,"E1","BOS")).toEqual({E1:"BOS",E2:"ATL",W1:"DAL",W2:"POR",WS:"DAL"});
    expect(CUP_BRACKET_LOCK_AT).toBe(Date.parse("2026-12-05T00:00:00Z"));
  });
});

import {parseOfficialNbaCupKnockout} from "../../../worker/nbaCupNbaSchedule";
it("settles only official final games and advancing teams, with the approved knockout point allocation",()=>{
  const game=(day:string,away:string,home:string,a:number,h:number,status=3)=>({gameCode:day+"/"+away+home,gameStatus:status,awayTeam:{teamTricode:away,score:a},homeTeam:{teamTricode:home,score:h}});
  const data={leagueSchedule:{seasonYear:"2026-27",gameDates:[{games:[
    game("20261204","PHI","ATL",100,110),game("20261204","SAS","DAL",100,110),
    game("20261205","BOS","DET",100,110),game("20261205","MEM","POR",100,110),
    game("20261208","ATL","DET",100,110),game("20261209","POR","DAL",100,110),
    game("20261211","DAL","DET",100,110),game("20261208","PHI","BOS",90,100),
  ]}]}};
  const results=parseOfficialNbaCupKnockout(data);
  expect(results).toEqual({E1:"DET",E2:"ATL",W1:"DAL",W2:"POR",ES:"DET",WS:"DAL",F:"DET"});
  expect(cupBracketPoints(results,results)).toBe(70);
  expect(normalizeCupKnockoutResults({...results,F:"BOS"}).F).toBeUndefined();
  expect(parseOfficialNbaCupKnockout({...data,leagueSchedule:{...data.leagueSchedule,seasonYear:"2025-26"}})).toEqual({});
});

it("awards two points only for an official wildcard, preserves five for group winners, and ranks ties by total points",()=>{
  const picks={EA:"DET",EB:"PHI",EC:"BOS",WA:"HOU",WB:"OKC",WC:"SAS"} as const;
  expect(cupCorrectGroups(picks)).toBe(2);
  expect(cupWildcardCount(picks)).toBe(2);
  expect(cupGroupPoints(picks)).toBe(14);
  expect(cupGroupPoints(CUP_GROUP_WINNERS)).toBe(30);
  expect(cupGroupOutcome("WA","HOU")).toBe("eliminated");
  expect(cupGroupOutcome("EA")).toBe("missing");
  expect(cupRankLabel(14,[14,14,2])).toBe("T-1");
  expect(cupRankLabel(2,[14,14,2])).toBe("3");
  expect(CUP_BRACKET_DISPLAY_SLOTS).toEqual(["E2","W1","E1","W2","ES","WS","F"]);
});

import {mergeCupKnockoutResults} from "../../../worker/nbaCupScoreboard";
it("preserves all four verified quarterfinal finals during feed gaps without settling unplayed semifinals",()=>{
  const finals={E1:"BOS",E2:"ATL",W1:"SAS",W2:"MEM"} as const;
  expect(mergeCupKnockoutResults({})).toEqual(finals);
  expect(mergeCupKnockoutResults({E1:"DET"}).E1).toBe("DET");
  expect(mergeCupKnockoutResults({WS:"POR"}).WS).toBeUndefined();
  expect(mergeCupKnockoutResults({WS:"SAS"})).toEqual({...finals,WS:"SAS"});
  expect(cupBracketPoints(finals,mergeCupKnockoutResults({}))).toBe(20);
  expect(cupBracketPoints({...finals,W2:"POR"},mergeCupKnockoutResults({}))).toBe(15);
});
