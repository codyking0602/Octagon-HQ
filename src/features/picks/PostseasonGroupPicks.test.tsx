import {render,screen,fireEvent,within} from "@testing-library/react";
import {describe,it,expect} from "vitest";
import {PostseasonGroupPicks} from "./PostseasonGroupPicks";
import {CFP_LOCK_AT,type PostseasonGame} from "./cfbPostseason";
import type {PostseasonStanding} from "./cfbPostseasonRepository";
const bowl:PostseasonGame={id:"b1",contest:"bowl",position:1,label:"Salute to Veterans Bowl",team_a:"Kennesaw State Owls",team_b:"Tulsa Golden Hurricane",from_a:null,from_b:null,points:1,kickoff_at:"2026-12-15T22:30:00Z",winner:"Tulsa Golden Hurricane"};
const future:PostseasonGame={...bowl,id:"b2",position:2,label:"Future Bowl",kickoff_at:"2026-12-17T00:00:00Z",winner:null};
const cfp:PostseasonGame={...bowl,id:"f",contest:"cfp",position:11,label:"National Championship",team_a:null,team_b:null,from_a:"s1",from_b:"s2",points:8,kickoff_at:"2027-01-26T00:30:00Z",winner:null};
const shane:PostseasonStanding={contest:"bowl",profile_id:"shane",display_name:"Shane",points:1,settled:1,revealed_picks:{b1:"Tulsa Golden Hurricane",b2:"Kennesaw State Owls"}};
describe("Postseason group pick visibility",()=>{
 it("shows a weekly-style ranked member comparison for locked bowls only",()=>{
  render(<PostseasonGroupPicks tab="bowl" games={[bowl,future]} standings={[shane]} profileId="cody" myPicks={{b1:"Kennesaw State Owls"}} serverNow={Date.parse("2026-12-16T00:00:00Z")}/>);
  fireEvent.click(screen.getByRole("button",{name:/Shane/}));
  const comparison=screen.getByRole("region",{name:"Shane pick comparison"});
  expect(within(comparison).getByText("DIFF")).toBeInTheDocument();
  expect(within(comparison).getByText("+1 PTS")).toBeInTheDocument();
  expect(within(comparison).getByText("1 GAME STILL OPEN")).toBeInTheDocument();
  expect(within(comparison).queryByText(/Future Bowl/)).not.toBeInTheDocument();
 });
 it("reveals the entire saved CFP prediction at the bracket deadline, not individual kickoffs",()=>{
  const entry={...shane,contest:"cfp" as const,points:0,settled:0,revealed_picks:{f:"Georgia Bulldogs"}};
  const {rerender}=render(<PostseasonGroupPicks tab="cfp" games={[cfp]} standings={[entry]} profileId="cody" myPicks={{f:"Georgia Bulldogs"}} serverNow={CFP_LOCK_AT-1}/>);
  expect(screen.queryByRole("button",{name:/Shane/})).not.toBeInTheDocument();
  rerender(<PostseasonGroupPicks tab="cfp" games={[cfp]} standings={[entry]} profileId="cody" myPicks={{f:"Georgia Bulldogs"}} serverNow={CFP_LOCK_AT}/>);
  fireEvent.click(screen.getByRole("button",{name:/Shane/}));
  const comparison=screen.getByRole("region",{name:"Shane pick comparison"});
  expect(within(comparison).getByText("National Championship")).toBeInTheDocument();
  expect(within(comparison).getByText("SAME")).toBeInTheDocument();
  expect(within(comparison).getAllByText("Georgia")).toHaveLength(2);
 });
});
