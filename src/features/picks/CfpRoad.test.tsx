import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CfbPostseason } from "./CfbPostseason";
import { CfpRoad } from "./CfpRoad";
import { CFP_LOCK_AT, postseasonPoints, type PostseasonGame, type PostseasonPicks } from "./cfbPostseason";
import { loadPostseason, savePostseason, type PostseasonSnapshot } from "./cfbPostseasonRepository";

vi.mock("../identity/IdentityProvider",()=>({useIdentity:()=>({profile:{id:"A"},openDialog:vi.fn()})}));
vi.mock("./cfbPostseasonRepository",()=>({loadPostseason:vi.fn(),savePostseason:vi.fn()}));

const schedule=[
  ["Texas Longhorns","Boise State Broncos"],["BYU Cougars","Indiana Hoosiers"],
  ["Tennessee Volunteers","Iowa Hawkeyes"],["Miami Hurricanes","Texas Tech Red Raiders"],
  ["Wake Forest Demon Deacons",0],["Georgia Bulldogs",1],["Notre Dame Fighting Irish",2],
  ["Utah Utes",3],[4,5],[6,7],[8,9],
] as const;
const key=(i:number)=>"game"+i;
function snapshot(n:number):PostseasonSnapshot {
  const actual:PostseasonPicks={};
  const games=schedule.map(([a,b],i):PostseasonGame=>{
    const team=typeof a==="string"?a:actual[key(a)];
    actual[key(i)]=i===0?"Boise State Broncos":team;
    return {
      id:key(i),label:i===4?"Rose Bowl":"Game "+i,contest:"cfp",position:i+1,
      kickoff_at:new Date(CFP_LOCK_AT).toISOString(),points:[1,1,1,1,2,2,2,2,4,4,8][i],
      team_a:typeof a==="string"?a:null,team_b:typeof b==="string"?b:null,
      from_a:typeof a==="number"?key(a):null,from_b:typeof b==="number"?key(b):null,
      winner:i<n?actual[key(i)]:null,
    };
  });
  const mine={...actual,game0:"Texas Longhorns"};
  const group:Record<string,PostseasonPicks>={
    A:mine,B:mine,C:{...actual,game10:"Notre Dame Fighting Irish"},D:{game0:"Boise State Broncos"},
  };
  return {server_now:new Date(CFP_LOCK_AT).toISOString(),games,picks:mine,
    standings:Object.entries(group).map(([id,picks])=>({
      contest:"cfp",profile_id:id,display_name:"Player "+id,points:postseasonPoints(games,picks),
      settled:n,completed:Object.keys(picks).length,revealed_picks:picks,
    }))};
}

const click=(name:string|RegExp)=>fireEvent.click(screen.getByRole("button",{name}));
function road(data:PostseasonSnapshot,profileId="A") {
  return <CfpRoad snapshot={data} profileId={profileId} visible stale={false} retry={vi.fn()}/>;
}

describe("Post-lock CFP broadcasts",()=>{
  beforeEach(()=>vi.resetAllMocks());
  it("keeps the original entry page until a server-confirmed lock, then opens no show automatically",async()=>{
    const before=snapshot(0);
    before.server_now=new Date(CFP_LOCK_AT-1).toISOString();
    before.standings.forEach(s=>{s.revealed_picks={};});
    vi.mocked(loadPostseason).mockResolvedValueOnce(before).mockResolvedValueOnce(snapshot(0));
    const {unmount}=render(<CfbPostseason tab="cfp"/>);
    await screen.findByText("GROUP PICKS");
    click(/Player C/);
    expect(screen.getByText("PICKS ARE PRIVATE")).toBeInTheDocument();
    expect(screen.queryByText("Title picks")).toBeNull();
    unmount();
    render(<CfbPostseason tab="cfp"/>);
    expect(await screen.findByText("Picks reveal")).toBeInTheDocument();
    expect(screen.getByText("3 of 4 brackets")).toBeInTheDocument();
    expect(screen.getByText("Biggest split")).toBeInTheDocument();
    click("Show members who picked Wake Forest");
    expect(within(screen.getByLabelText("National champion predictions")).getByText("Player A · Player B")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(savePostseason).not.toHaveBeenCalled();
  });
  it("waits on a postponed game and preserves the original matchup once the round closes",()=>{
    const delayed=snapshot(3);
    delayed.server_now="2027-01-04T12:00:00Z";
    const {rerender}=render(road(delayed));
    click("Replays");
    expect(screen.queryByText("First round recap")).toBeNull();
    const closed=snapshot(4);
    rerender(road(closed));
    expect(screen.getAllByText("First round recap").length).toBeGreaterThan(0);
    click("Bracket");
    const rose=screen.getByText("Rose Bowl").closest("article")!;
    expect(within(rose).getByText("Boise State")).toBeInTheDocument();
    expect(rose).toHaveTextContent("Your matchup · Wake Forest vs Texas");
    expect(rose).toHaveTextContent("Your pick · Wake Forest");
    expect(closed).toEqual(snapshot(4));
  });
  it("keeps partial entries, distinguishes shared paths and archives all results",()=>{
    const {rerender}=render(road(snapshot(10)));
    expect(screen.getByText("Player A + Player B · 27 pts · Shared title")).toBeInTheDocument();
    expect(screen.getByText("Player C · 28 pts")).toBeInTheDocument();
    const standings=within(screen.getByLabelText("CFP standings"));
    expect(standings.getAllByText("Tie only")).toHaveLength(2);
    fireEvent.click(standings.getByRole("button",{name:/Player D/}));
    expect(screen.getByText(/No remaining combination/)).toBeInTheDocument();
    rerender(road(snapshot(11)));
    expect(standings.getAllByText("Co-champion")).toHaveLength(2);
    click("Replays");
    expect(screen.getByText("Group picks reveal")).toBeInTheDocument();
    expect(screen.getByText("Championship recap")).toBeInTheDocument();
    expect(screen.getByText("The road ends here")).toBeInTheDocument();
  });
  it("supports spectators and does not guess when pick details are missing",()=>{
    const data=snapshot(0);
    const {rerender}=render(road({...data,picks:{},standings:[]},"spectator"));
    expect(screen.getByText("No title picks submitted.")).toBeInTheDocument();
    data.standings[0].revealed_picks={};
    rerender(road(data));
    expect(screen.getByRole("status")).toHaveTextContent("Waiting for verified");
    expect(screen.queryByText("Title picks")).toBeNull();
  });
});
