import { cleanup, fireEvent, render, screen } from "@testing-library/react";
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
  members:[{...player,entered:8,correct:18,incorrect:6,hits:2,locks:5,perfect:1,upset:null}],
};
beforeEach(() => {
  rpc.mockReset();
  HTMLDialogElement.prototype.showModal = function() { this.open=true; };
  HTMLDialogElement.prototype.close = function() { this.open=false; };
  vi.spyOn(HTMLCanvasElement.prototype,"getContext").mockReturnValue(null);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
function mount(owner: boolean, published: boolean) {
  rpc.mockResolvedValueOnce({data:{edition,published,token:published ? undefined : "preview"}});
  render(<MemoryRouter initialEntries={[canonicalDestinationPath({kind:"ufc-season",season:2028})]}>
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
  expect(screen.getByText("Player + Other")).toBeVisible();
  next(); next(); next();
  expect(screen.getByText(/Full year · 8 of 9/)).toBeVisible();
  expect(screen.getByText(/18–6 · 75.0%/)).toBeVisible();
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
