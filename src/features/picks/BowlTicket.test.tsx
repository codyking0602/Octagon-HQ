import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { bowlTicket } from "./bowlScorecard";
import { BowlTicket } from "./BowlTicket";
import type { PostseasonGame, PostseasonPicks } from "./cfbPostseason";
import type { PostseasonStanding } from "./cfbPostseasonRepository";

const now = Date.parse("2026-12-17T02:00:00Z");
const games:PostseasonGame[] = Array.from({length:36},(_,i) => ({
  contest:"bowl", id:"b"+i, position:i+1, label:"Bowl "+(i+1), points:1,
  team_a:"A",team_b:"B",from_a:null,from_b:null,winner:"A",
  kickoff_at:new Date(now-(36-i)*3600000).toISOString(),
}));
const picks = Object.fromEntries(games.map(g=>[g.id,"A"]));
const entry = (id:string, points:number, revealed_picks:PostseasonPicks):PostseasonStanding => ({
  contest:"bowl",profile_id:id,display_name:id,points,settled:0,revealed_picks,
});
describe("Bowl Mania season ticket",()=>{
  it("marks missed entries separately, counts consecutive wins and gives all champions credit",()=>{
    const partial:PostseasonPicks = {...picks,b4:"B"};
    delete partial.b20;
    const t = bowlTicket(games,partial,[entry("me",34,partial),entry("rival",34,partial)],"me",now);
    expect(t).toMatchObject({wins:34,losses:1,longest:15,finished:true,remaining:0,rank:1,tied:true,gap:0});
    expect(t.leaders).toHaveLength(2);
    expect(t.slots[20].status).toBe("empty");
    expect(bowlTicket(games.slice(1),picks,[],"me",now).finished).toBe(false);
  });
  it("keeps a postponed game pending, uses Central days and ignores even accidentally supplied future choices",()=>{
    const field = games.map((g,i)=>i===34 ? {...g,winner:null} : i===35 ?
      {...g,kickoff_at:new Date(now+1000).toISOString(),winner:null} : g);
    const rows = [entry("me",33,picks),entry("leader",34,{...picks,b34:"B",b35:"B"})];
    const t = bowlTicket(field,picks,rows,"me",now);
    expect(t).toMatchObject({rank:2,gap:1,finished:false,remaining:2,leaders:[]});
    expect(t.date).toContain("Dec 16");
    expect(t.slate.at(-1)).toMatchObject({total:0,same:0,against:0,status:"pending"});
    expect(t.slate.at(-2)).toMatchObject({total:2,same:1,against:1});
    expect(bowlTicket(field,picks,rows,"me",now+1000).slate.at(-1)?.against).toBe(1);
  });
  it("picks only verified upsets, including reversed lines, never mistakes missing odds for an upset",()=>{
    const odds = {source:"the-odds-api",book:"Book",event_id:"event",observed_at:games[0].kickoff_at,
      team_a:"B",team_b:"A",moneyline_a:null,moneyline_b:null,spread_a:-7,spread_b:7};
    const field = games.map((g,i)=>({...g,odds_snapshot:i===0?odds:i===1?{...odds,team_a:"C"}:
      i===2?{...odds,observed_at:new Date(now).toISOString()}:null}));
    expect(bowlTicket(field,picks,[],"guest",now).upsets.map(u=>u.margin)).toEqual([7]);
    expect(bowlTicket(games,{},[],"guest",now)).toMatchObject({wins:0,losses:0,rank:null,gap:null,leaders:[],upsets:[]});
  });
  it("shows a verified winner score in the daily slate without inventing missing scores",()=>{
    const field=games.map((g,i)=>i===34?{...g,winner:null}:i===35?{...g,winner_score:31,loser_score:0}:g);
    render(<BowlTicket snapshot={{games:field,picks,standings:[],server_now:new Date(now).toISOString()}} profileId="me"/>);
    expect(screen.getByText(/A won 31–0 · Correct/)).toBeVisible();
    expect(screen.getAllByText(/A won · Correct/).length).toBeGreaterThan(0);
  });
  it("navigates to the original matchup and replays the final without changing the saved picks",()=>{
    const snapshot={games,picks:Object.freeze(picks),standings:[entry("me",36,picks)],server_now:new Date(now).toISOString()};
    render(<><BowlTicket snapshot={snapshot} profileId="me"/><article id="bowl-game-b35" tabIndex={-1}/></>);
    const game=document.getElementById("bowl-game-b35")!;
    game.scrollIntoView=vi.fn();
    fireEvent.click(screen.getByRole("button",{name:/36\. Bowl 36/}));
    expect(game).toHaveFocus();
    fireEvent.click(screen.getByRole("button",{name:/Replay finish/}));
    expect(screen.getByText("36 PTS")).toBeVisible();
  });
});
