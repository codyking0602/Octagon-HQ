import {describe,it,expect} from "vitest";
import {CUP_GROUP_WINNERS,cupCorrectGroups,cupGroupsFinal,CUP_BRACKET_LOCK_AT,validCupBracket,changeCupBracket} from "./nbaCup2026";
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
