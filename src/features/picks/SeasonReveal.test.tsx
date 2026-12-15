import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SeasonReveal } from "./SeasonReveal";
import { canonicalDestinationPath } from "../../app/canonicalDestinations";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("../../lib/supabase", () => ({ getSupabaseClient: () => ({ rpc }) }));
const player = { id:"one",name:"Player",wins:3,podiums:4,entered:6 };
const edition = {
  season:2028, official:6,total:9,start:"2028-01-01",
  standings:[{...player,rank:1,score:387},{...player,name:"Other",id:"two",rank:1,score:387}],
  members:[{...player,entered:8,correct:18,incorrect:6,hits:2,locks:5,perfect:1,upset:null},
    {...player,id:"two",name:"Other",correct:20,incorrect:5,hits:0,locks:0,perfect:0,upset:null}],
};
beforeEach(() => {
  rpc.mockReset();
  HTMLDialogElement.prototype.showModal = function() { this.open=true; };
  HTMLDialogElement.prototype.close = function() { this.open=false; };
  vi.spyOn(HTMLCanvasElement.prototype,"getContext").mockReturnValue(null);
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
function mount(owner: boolean, published: boolean, member?:number) {
  rpc.mockResolvedValueOnce({data:{edition,published,token:published ? undefined : "preview"}});
  render(<MemoryRouter initialEntries={[canonicalDestinationPath({kind:"ufc-season",season:2028,member})]}>
    <SeasonReveal year={2028} viewer="one" owner={owner} />
  </MemoryRouter>);
}
const next=() => fireEvent.click(screen.getByText(/Next/));
it("never shows a private edition to a non-owner even on a replay URL",async () => {
  mount(false,false);
  await vi.waitFor(() => expect(rpc).toHaveBeenCalledOnce());
  expect(screen.queryByRole("button")).toBeNull();
});
it("requires explicit preview, all chapters and a separate publish confirmation",async () => {
  mount(true,false);
  fireEvent.click(await screen.findByText(/Preview 2028/));
  expect(screen.getByText(/6 Championship events from/)).toBeVisible();
  next(); next();
  expect(screen.getByText("Sharpshooter")).toBeVisible();
  expect(screen.getByText("80.0% · 20/25 picks")).toBeVisible();
  next(); next();
  expect(screen.getAllByText("Co-champion")).toHaveLength(2);
  next();
  expect(screen.getByText(/Full year · 8 of 9/)).toBeVisible();
  expect(screen.getByText("18 correct · 6 wrong")).toBeVisible();
  expect(screen.getByRole("combobox")).toHaveValue("one");
  fireEvent.change(screen.getByRole("combobox"),{target:{value:"two"}});
  expect(screen.getByText("20 correct · 5 wrong")).toBeVisible();
  fireEvent.click(screen.getByText("Publish recap"));
  expect(rpc).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByText("Cancel"));
  expect(rpc).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByText("Publish recap"));
  rpc.mockResolvedValueOnce({data:true});
  fireEvent.click(screen.getByText("Confirm publish"));
  expect(await screen.findByText("Published")).toBeVisible();
  expect(rpc).toHaveBeenLastCalledWith("publish_ufc_picks_reveal",{p_season:2028,p_token:"preview"});
  expect(screen.queryByText("Publish recap")).toBeNull();
});
it("replays without sending again",async () => {
  mount(false,true);
  expect(await screen.findByText("REPLAY")).toBeVisible();
  fireEvent.click(screen.getByLabelText("Close recap"));
  fireEvent.click(screen.getByText(/Replay 2028/));
  expect(rpc).toHaveBeenCalledOnce();
});

it("opens the shared member in the sealed year and shares the new selection without an account ID",async()=>{
  const share=vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("navigator",{share});
  mount(false,true,2);
  const select=await screen.findByRole("combobox");
  expect(select).toHaveValue("two");
  fireEvent.change(select,{target:{value:"one"}});
  expect(screen.getByText("18 correct · 6 wrong")).toBeVisible();
  expect(screen.queryByText("20 correct · 5 wrong")).toBeNull();
  fireEvent.click(screen.getByText("Share member recap"));
  await vi.waitFor(()=>expect(share).toHaveBeenCalledOnce());
  expect(share.mock.calls[0][0].url).toContain("/championship/ufc?season=2028&reveal=1&member=1&share=");
  expect(screen.queryByText("Publish recap")).toBeNull();
  expect(rpc).toHaveBeenCalledOnce();
});

it("advances through five timed chapters, pauses and leaves the sixth open",async()=>{
  vi.useFakeTimers();
  await act(async()=>mount(false,true));
  const advance=(ms:number)=>act(()=>{vi.advanceTimersByTime(ms);});
  const scene=(name:string)=>expect(screen.getByRole("main",{name})).toBeVisible();
  fireEvent.click(screen.getByText("Pause"));
  advance(30000);
  scene("Season opener");
  fireEvent.click(screen.getByText("Resume"));
  advance(8600); scene("The year in numbers");
  fireEvent.click(screen.getByText("Back")); scene("Season opener");
  next(); advance(12600); scene("Season awards");
  advance(17600); scene("The Championship race");
  advance(6100); scene("Championship finale");
  advance(12200); scene("Your season");
  advance(600000); scene("Your season");
  expect(screen.queryByText(/Next/)).toBeNull();
  expect(rpc).toHaveBeenCalledOnce();
});

it("starts paused for reduced motion and ignores invalid member slots",async()=>{
  vi.stubGlobal("matchMedia",()=>({matches:true}));
  mount(false,true,99);
  expect(await screen.findByText("Resume")).toBeVisible();
  next();
  expect(screen.getByRole("main",{name:"The year in numbers"})).toHaveTextContent("77.6");
});
