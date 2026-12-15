import {render,screen,fireEvent,waitFor} from "@testing-library/react";
import {beforeEach,describe,it,expect,vi} from "vitest";
import {CfbPostseason} from "./CfbPostseason";
import {loadPostseason,savePostseason,type PostseasonSnapshot} from "./cfbPostseasonRepository";
vi.mock("../identity/IdentityProvider",()=>({useIdentity:()=>({profile:{id:"qa"},openDialog:vi.fn()})}));
vi.mock("./cfbPostseasonRepository",()=>({loadPostseason:vi.fn(),savePostseason:vi.fn()}));
const snapshot:PostseasonSnapshot={server_now:"2026-12-08T01:00:00Z",games:[{id:"b1",label:"Salute to Veterans Bowl",contest:"bowl",position:1,points:1,kickoff_at:"2026-12-15T22:30:00Z",team_a:"Kennesaw State Owls",team_b:"Tulsa Golden Hurricane",from_a:null,from_b:null,winner:null,odds_snapshot:{source:"the-odds-api",book:"DraftKings",observed_at:"2026-12-08T00:00:00Z",event_id:"verified",team_a:"Kennesaw State Owls",team_b:"Tulsa Golden Hurricane",moneyline_a:220,moneyline_b:-270,spread_a:7,spread_b:-7}}],picks:{},standings:[]};
describe("Postseason loading and confirmed saving",()=>{
 beforeEach(()=>{vi.resetAllMocks();});
 it("clears a failed initial load after a successful retry, showing only the compact game line",async()=>{
  vi.mocked(loadPostseason).mockRejectedValueOnce(new Error("temporary")).mockResolvedValue(snapshot);
  render(<CfbPostseason tab="bowl"/>);
  expect(await screen.findByText("Could not load postseason.")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button",{name:"RETRY"}));
  expect(await screen.findByText("Tulsa -7")).toBeInTheDocument();
  expect(screen.getByRole("img",{name:/Bowl Mania/})).toHaveAttribute("src","/assets/football/postseason/2026/bowl-mania-owner.jpeg");
  expect(screen.queryByText("Could not load postseason.")).not.toBeInTheDocument();
  expect(screen.queryByText("ML · IMPLIED")).not.toBeInTheDocument();
  expect(screen.queryByText("MATCHUP PREVIEW")).not.toBeInTheDocument();
 });
 it("displays the verified final score next to the winning school",async()=>{
  vi.mocked(loadPostseason).mockResolvedValue({...snapshot,server_now:"2026-12-16T04:00:00Z",games:[{...snapshot.games[0],winner:"Tulsa Golden Hurricane",winner_score:31,loser_score:0}]});
  render(<CfbPostseason tab="bowl"/>);
  expect(await screen.findByText("WINNER · Tulsa · 31–0")).toBeInTheDocument();
 });
 it("does not claim a saved selection on failure, then reflects the confirmed server response",async()=>{
  vi.mocked(loadPostseason).mockResolvedValue(snapshot);
  vi.mocked(savePostseason).mockRejectedValueOnce(new Error("temporary")).mockResolvedValue({...snapshot,picks:{b1:"Tulsa Golden Hurricane"}});
  render(<CfbPostseason tab="bowl"/>);
  const team=await screen.findByRole("button",{name:"Tulsa Golden Hurricane — Salute to Veterans Bowl"});
  fireEvent.click(team);
  expect(await screen.findByRole("alert")).toHaveTextContent("Pick not saved.");
  expect(team).toHaveAttribute("aria-pressed","false");
  fireEvent.click(team);
  await waitFor(()=>expect(team).toHaveAttribute("aria-pressed","true"));
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(vi.mocked(savePostseason)).toHaveBeenLastCalledWith("bowl",{b1:"Tulsa Golden Hurricane"});
 });
});
