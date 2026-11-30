import {describe,it,expect} from "vitest";
import {CUP_GROUP_WINNERS,cupCorrectGroups,cupGroupsFinal,CUP_BRACKET_LOCK_AT,cupBracketPoints,normalizeCupKnockoutResults,validCupBracket,changeCupBracket} from "./nbaCup2026";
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
