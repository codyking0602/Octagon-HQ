import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { CFP_LOCK_AT, type PostseasonGame } from "../picks/cfbPostseason";
import { loadPostseason, type PostseasonSnapshot } from "../picks/cfbPostseasonRepository";
import { footballSeasonalStatus, SeasonalFootballCompetitions } from "./SeasonalFootballCompetitions";

vi.mock("../picks/cfbPostseasonRepository", () => ({ loadPostseason: vi.fn() }));
const open = Date.parse("2026-12-14T16:00:00Z");
const bowl: PostseasonGame = {
  id: "b1", contest: "bowl", points: 1, position: 1, label: "Bowl 1",
  kickoff_at: new Date(CFP_LOCK_AT - 3600_000).toISOString(),
  team_a: "A", team_b: "B", from_a: null, from_b: null, winner: null,
};
const cfp = { ...bowl, id: "c1", contest: "cfp" as const, kickoff_at: new Date(CFP_LOCK_AT).toISOString() };
const laterBowl = { ...bowl, id: "b2", position: 2, kickoff_at: new Date(CFP_LOCK_AT + 3600_000).toISOString() };
const base: PostseasonSnapshot = {
  games: [bowl, cfp, laterBowl], picks: { b1: "A", c1: "B" }, standings: [], server_now: new Date(open).toISOString(),
};
afterEach(() => { cleanup(); vi.resetAllMocks(); });

describe("Football seasonal Home cards", () => {
  it("uses the canonical deadlines and saved pick count", () => {
    expect(footballSeasonalStatus(base, "bowl", "me", open)).toMatchObject({ detail: expect.stringMatching(/^Next lock /), value: "1/2 saved", label: "Picks open" });
    expect(footballSeasonalStatus(base, "cfp", "me", open)).toMatchObject({ detail: expect.stringMatching(/^Locks /), value: "1/1 saved", label: "Bracket open" });
    expect(footballSeasonalStatus(base, "cfp", "me", CFP_LOCK_AT - 1)?.detail).toMatch(/^Locks /);
    expect(footballSeasonalStatus(base, "cfp", "me", CFP_LOCK_AT)).toMatchObject({ detail: "Awaiting final results", label: "Bracket locked" });
  });

  it("shows official points and ties without including unrevealed entries", () => {
    const row = { contest: "bowl" as const, profile_id: "me", display_name: "Me", points: 1, settled: 1, revealed_picks: { b1: "A" } };
    const snapshot = {
      ...base, games: [{ ...bowl, winner: "A" }, laterBowl, cfp],
      standings: [row, { ...row, profile_id: "tie" }, { ...row, profile_id: "private", points: 9, revealed_picks: {} }],
    };
    expect(footballSeasonalStatus(snapshot, "bowl", "me", CFP_LOCK_AT)).toMatchObject({ value: "1 pt", standing: "Rank T-1", label: "In progress" });
  });

  it("hides each completed slate independently and never invents missing data", () => {
    const snapshot = { ...base, games: [bowl, { ...cfp, winner: "B" }] };
    expect(footballSeasonalStatus(snapshot, "cfp", "me", CFP_LOCK_AT)).toBeNull();
    expect(footballSeasonalStatus(snapshot, "bowl", "me", CFP_LOCK_AT)).not.toBeNull();
    expect(footballSeasonalStatus({ ...base, games: [] }, "cfp", "me", open)).toBeNull();
  });

  it("shows destination links in order without fetching private data signed out", () => {
    render(<MemoryRouter><SeasonalFootballCompetitions now={open} /></MemoryRouter>);
    expect(screen.getAllByRole("link").map(link => link.getAttribute("href"))).toEqual([
      "/football/picks?competition=bowl", "/football/picks?competition=cfp",
    ]);
    expect(screen.getByRole("link", { name: /CFP Championship/ }).querySelector("img")).toHaveAttribute("src", expect.stringContaining("cfp-championship.svg"));
    expect(loadPostseason).not.toHaveBeenCalled();
  });

  it("does not start a second loader when Home supplies its shared snapshot", () => {
    const { rerender } = render(<MemoryRouter><SeasonalFootballCompetitions profileId="me" now={open} snapshot={undefined} /></MemoryRouter>);
    expect(loadPostseason).not.toHaveBeenCalled();
    rerender(<MemoryRouter><SeasonalFootballCompetitions profileId="me" now={open} snapshot={base} /></MemoryRouter>);
    expect(screen.getByRole("link", {name: /1\/2 saved/})).toBeTruthy();
    expect(loadPostseason).not.toHaveBeenCalled();
  });

  it("fetches once for both cards and hides the settled contest", async () => {
    vi.mocked(loadPostseason).mockResolvedValue({ ...base, games: [bowl, laterBowl, { ...cfp, winner: "B" }] });
    const { rerender } = render(<MemoryRouter><SeasonalFootballCompetitions profileId="me" now={open} /></MemoryRouter>);
    expect(await screen.findByRole("link", { name: /1\/2 saved/ })).toBeTruthy();
    expect(screen.queryByRole("link", { name: /CFP Championship/ })).toBeNull();
    expect(loadPostseason).toHaveBeenCalledTimes(1);
    rerender(<MemoryRouter><SeasonalFootballCompetitions profileId="me" now={Date.parse("2027-01-27T12:00:00Z")} /></MemoryRouter>);
    expect(screen.queryByRole("link")).toBeNull();
  });
});
