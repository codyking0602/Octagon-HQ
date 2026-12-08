import {describe,it,expect,vi} from "vitest";
import {matchupOdds,championshipOdds,matchupPreview,postseasonPreviewDates,loadPostseasonPreviewEvents,type FeedGame} from "../../../supabase/functions/sync-next-football-event/cfbPostseasonFeed";
import {americanOdds,impliedWin,postseasonLine} from "./PostseasonMarket";
const start="2026-12-19T01:00:00Z",now=Date.parse("2026-12-08T01:00:00Z"),updated=new Date(now).toISOString();
const g:FeedGame={id:"r1",contest:"cfp",kickoff_at:start,team_a:"Texas Longhorns",team_b:"Boise State Broncos",from_a:null,from_b:null,winner:null};
const event={id:"odds-1",commence_time:start,home_team:g.team_b,away_team:g.team_a,bookmakers:[{key:"draftkings",title:"DraftKings",last_update:updated,markets:[{key:"h2h",outcomes:[{name:g.team_b,price:175},{name:g.team_a,price:-210}]},{key:"spreads",outcomes:[{name:g.team_b,point:4.5},{name:g.team_a,point:-4.5}]}]}]};
describe("CFB postseason information",()=>{
 it("matches both teams and preserves the side at neutral venues",()=>{
  expect(matchupOdds(g,[g],[event],now)).toMatchObject({moneyline_a:-210,moneyline_b:175,spread_a:-4.5,spread_b:4.5});
  expect(matchupOdds(g,[g],[{...event,home_team:"Other School"}],now)).toBeNull();
  expect(matchupOdds(g,[g],[event,event],now)).toBeNull();
  expect(matchupOdds(g,[g],[event],Date.parse(start))).toBeNull();
  expect(impliedWin(-200)).toBe(67);expect(impliedWin(200)).toBe(33);expect(americanOdds(150)).toBe("+150");
 });
 it("never shows odds for a hypothetical advancement",()=>{
  const q={...g,id:"q1",team_a:null,from_a:"r1"};
  expect(matchupOdds(q,[g,q],[event],now)).toBeNull();
 });
 it("uses only the championship event and eligible teams",()=>{
  const final={...g,id:"f",team_a:null,team_b:null};
  const futures={...event,bookmakers:[{...event.bookmakers[0],markets:[{key:"outrights",outcomes:[{name:g.team_a,price:200},{name:g.team_b,price:450},{name:"Other School",price:100}]}]}]};
  expect(championshipOdds([g,final],[futures],now)?.offers.map(o=>o.team)).toEqual([g.team_a,g.team_b]);
  expect(championshipOdds([g,final],[{...futures,commence_time:"2027-01-01T00:00:00Z"}],now)).toBeNull();
 });
 it("requires exact ESPN game timing and both team identities for previews",()=>{
  const espn={id:"123",competitions:[{date:start,venue:{fullName:"Stadium"},competitors:[{team:{displayName:g.team_a},records:[{type:"total",summary:"10-2"}]},{team:{displayName:g.team_b}}]}]};
  expect(matchupPreview(g,[g],[espn])).toMatchObject({event_id:"123",record_a:"10-2",record_b:null,venue:"Stadium"});
  expect(matchupPreview(g,[g],[{...espn,id:"wrong"}])).toBeNull();
 });
});

describe("CFB single-date preview retry",()=>{
 it("queries actual scheduled dates in both Eastern and UTC and keeps partial successes",async()=>{
  const second={...g,id:"r2",kickoff_at:"2026-12-19T19:30:00Z"};
  const far={...g,id:"q1",kickoff_at:"2027-01-03T01:00:00Z"};
  const unknown={...g,id:"q2",team_a:null,from_a:"r1"};
  expect(postseasonPreviewDates([g,second,far,unknown],now)).toEqual(["20261218","20261219"]);
  const fetchDate=vi.fn(async(date:string)=>{if(date==="20261218")throw new Error("provider unavailable");return [{id:"123"}];});
  const result=await loadPostseasonPreviewEvents([g,second,far,unknown],now,fetchDate);
  expect(result).toEqual({events:[{id:"123"}],attempted:2,failed:1});
  expect(fetchDate.mock.calls.map(x=>x[0])).toEqual(["20261218","20261219"]);
 });
});

describe("Compact postseason lines",()=>{
 it("retains the last pregame spread after kickoff and rejects mismatched or stale open lines",()=>{
  const line=matchupOdds(g,[g],[event],now)!;
  const game={...g,label:"First round",position:1,points:1,contest:"cfp" as const,odds_snapshot:line};
  expect(postseasonLine(game,[g.team_a,g.team_b],now)).toBe("Texas -4.5");
  expect(postseasonLine(game,[g.team_a,g.team_b],Date.parse(start)+86400000*3)).toBe("Texas -4.5");
  expect(postseasonLine(game,[g.team_a,"Other"],now)).toBeNull();
  expect(postseasonLine(game,[g.team_a,g.team_b],now+86400000*3)).toBeNull();
 });
 it("does not replace a spread with a moneyline-only market",()=>{
  expect(matchupOdds(g,[g],[{...event,bookmakers:[{...event.bookmakers[0],markets:[event.bookmakers[0].markets[0]]}]}],now)).toBeNull();
 });
});
