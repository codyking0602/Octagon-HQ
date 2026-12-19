import {describe,it,expect} from "vitest";
import {changeBracket,postseasonOptions,postseasonPoints,CFP_LOCK_AT,CFP_LATE_ENTRY_END,cfpLateEntryAllowed,cfpLateEntryStarted,type PostseasonGame} from "./cfbPostseason";
const game=(id:string,position:number,team_a:string|null,team_b:string|null,from_a:string|null=null,from_b:string|null=null):PostseasonGame=>({id,position,team_a,team_b,from_a,from_b,contest:"cfp",label:id,kickoff_at:"2026-12-19T01:00:00Z",winner:null,points:position});
describe("CFB postseason bracket",()=>{
 it("clears invalid descendants when a preceding winner changes",()=>{
 const games=[game("r",1,"A","B"),game("q",2,"C",null,null,"r"),game("f",3,"D",null,null,"q")];
 expect(changeBracket(games,{r:"A",q:"A",f:"A"},"r","B")).toEqual({r:"B"});
 expect(postseasonOptions(games[1],{r:"B"})).toEqual(["C","B"]);
 });
 it("scores only verified winners and preserves round weights",()=>{
 expect(postseasonPoints([{...game("r",1,"A","B"),winner:"A"},{...game("q",2,"C","D"),winner:"D"}],{r:"A",q:"C"})).toBe(1);
 expect(new Date(CFP_LOCK_AT).toISOString()).toBe("2026-12-19T01:00:00.000Z");
 });
 it("opens only the one-time late entry window for new entrants",()=>{
  const games=[game("r",1,"A","B"),{...game("b",1,"C","D"),contest:"bowl" as const}];
  expect(cfpLateEntryAllowed(CFP_LOCK_AT-1,games,{})).toBe(false);
  expect(cfpLateEntryAllowed(CFP_LOCK_AT,games,{b:"C"})).toBe(true);
  expect(cfpLateEntryAllowed(CFP_LOCK_AT,games,{r:"A"})).toBe(false);
  expect(new Date(CFP_LATE_ENTRY_END).toISOString()).toBe("2026-12-19T18:50:00.000Z");
   expect(cfpLateEntryAllowed(CFP_LATE_ENTRY_END-1,games,{})).toBe(true);
   expect(cfpLateEntryAllowed(CFP_LATE_ENTRY_END,games,{})).toBe(false);
  expect(cfpLateEntryStarted(games[0],CFP_LOCK_AT)).toBe(true);
  expect(cfpLateEntryStarted(games[0],CFP_LOCK_AT-1)).toBe(false);
  expect(cfpLateEntryStarted({...games[0],winner:"A"},CFP_LOCK_AT-1)).toBe(true);
 });
});
