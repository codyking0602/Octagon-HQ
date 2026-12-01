import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { IdentityProvider } from "../identity/IdentityProvider";
import type { IdentityGateway } from "../identity/identityGateway";
import type { PickSetupDraft, PickSetupFootballWeekPreview } from "./pickSetupModel";
import FootballPicksSetupPage from "./FootballPicksSetupPage";
import type { PickSetupRepository } from "./pickSetupRepository";

const owner = { id: "11111111-1111-4111-8111-111111111111", displayName: "CODY", initials: "CK" };

function gateway(): IdentityGateway {
  return {
    getSession: async () => ({ userId: owner.id }), subscribe: () => () => undefined,
    loadProfile: async () => owner, signIn: async () => undefined, createProfile: async () => undefined, signOut: async () => undefined,
  };
}

const footballDraft: PickSetupDraft = {
  draftId: "football-draft", source: "espn+the-odds-api", sourceEventKey: "football-slate:2099-09-08",
  sourceUrl: "https://www.espn.com/football/", eventId: "football-picks-2099-09-08",
  sport: "football", league: "mixed", eventKind: "slate", name: "Football Picks · Week of Sep 08",
  subtitle: "Weekly ATS slate", venue: "Multiple venues", location: "NFL + College Football",
  startsAt: "2099-09-10T00:00:00.000Z", locksAt: "2099-09-10T00:00:00.000Z", season: 2099,
  state: "staged", syncedAt: "2099-09-01T12:00:00.000Z", updatedAt: "2099-09-01T12:00:00.000Z",
  warnings: [], canPublish: true, spotlights: [],
  bouts: [{
    boutId: "football-nfl-401", position: 1, weightClass: "NFL ATS",
    redFighterSlug: "home-one", redFighterName: "Home One", blueFighterSlug: "away-one", blueFighterName: "Away One", included: true,
    kickoffAt: "2099-09-10T00:00:00.000Z", homeTeamSlug: "home-one", awayTeamSlug: "away-one",
    spreadHome: -3.5, spreadSource: "the-odds-api", spreadUpdatedAt: "2099-09-09T20:00:00.000Z",
  }, {
    boutId: "football-college-football-402", position: 2, weightClass: "COLLEGE-FOOTBALL ATS",
    redFighterSlug: "home-two", redFighterName: "Home Two", blueFighterSlug: "away-two", blueFighterName: "Away Two", included: true,
    kickoffAt: "2099-09-12T19:30:00.000Z", homeTeamSlug: "home-two", awayTeamSlug: "away-two",
    spreadHome: 2.5, spreadSource: "the-odds-api", spreadUpdatedAt: "2099-09-11T20:00:00.000Z",
  }],
};

const collegeGames = Array.from({ length: 22 }, (_, index) => ({
  espnEventId: `5${String(index + 1).padStart(2, "0")}`,
  league: "college-football" as const,
  name: `College ${index + 1}`,
  kickoffAt: new Date(Date.UTC(2026, 8, 12, 12 + index)).toISOString(),
  homeTeamName: `College Home ${index + 1}`,
  awayTeamName: `College Away ${index + 1}`,
  homeRank: index < 4 ? index + 1 : null,
  awayRank: null,
}));

const weekPreview: PickSetupFootballWeekPreview = {
  weekStart: "2026-09-08",
  weekEnd: "2026-09-14",
  recommendedCollegeCount: 8,
  nflGames: [{
    espnEventId: "401", league: "nfl", name: "NFL One", kickoffAt: "2026-09-10T00:00:00.000Z",
    homeTeamName: "NFL Home One", awayTeamName: "NFL Away One", homeRank: null, awayRank: null,
  }, {
    espnEventId: "402", league: "nfl", name: "NFL Two", kickoffAt: "2026-09-13T17:00:00.000Z",
    homeTeamName: "NFL Home Two", awayTeamName: "NFL Away Two", homeRank: null, awayRank: null,
  }],
  collegeCandidates: collegeGames.slice(0, 20).map((game, index) => ({ ...game, candidateRank: index + 1 })),
  collegeGames,
};

function repository(
  loadDraft = vi.fn().mockResolvedValue(footballDraft),
  previewFootballWeek = vi.fn().mockResolvedValue(weekPreview),
): PickSetupRepository {
  return {
    loadDraft,
    syncNextEvent: vi.fn().mockResolvedValue(undefined),
    syncFootballGame: vi.fn().mockResolvedValue(undefined),
    previewFootballWeek,
    stageFootballWeek: vi.fn().mockResolvedValue(undefined),
    previewSource: vi.fn(), applySourcePreview: vi.fn().mockResolvedValue(undefined),
    updateMetadata: vi.fn().mockResolvedValue(undefined), saveBout: vi.fn().mockResolvedValue(undefined),
    removeBout: vi.fn().mockResolvedValue(undefined), reorderBouts: vi.fn().mockResolvedValue(undefined),
    publishDraft: vi.fn().mockResolvedValue(undefined), discardDraft: vi.fn().mockResolvedValue(undefined),
    resetCurrentFootballSlate: vi.fn().mockResolvedValue(undefined),
  };
}

function renderPage(repo: PickSetupRepository) {
  return render(<MemoryRouter><IdentityProvider gateway={gateway()}><FootballPicksSetupPage repository={repo} /></IdentityProvider></MemoryRouter>);
}

beforeEach(() => vi.spyOn(window, "confirm").mockReturnValue(true));
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("Football weekly slate owner setup", () => {
  it("auto-loads every NFL game and allows staging fewer than the recommended eight college games", async () => {
    const loadDraft = vi.fn().mockResolvedValueOnce(null).mockResolvedValue(footballDraft);
    const previewFootballWeek = vi.fn().mockResolvedValue(weekPreview);
    const repo = repository(loadDraft, previewFootballWeek);
    renderPage(repo);

    expect(await screen.findByRole("region", { name: "Football weekly builder" })).toBeInTheDocument();
    await waitFor(() => expect(previewFootballWeek).toHaveBeenCalled());
    expect(screen.queryByLabelText("ESPN event ID")).not.toBeInTheDocument();
    expect(screen.getByText("2/2")).toBeInTheDocument();
    expect(screen.getByText("0 SELECTED")).toBeInTheDocument();
    expect(screen.getByText(/Top 20 recommendations/)).toBeInTheDocument();

    const recommendationButtons = screen.getAllByRole("button", { pressed: false });
    recommendationButtons.slice(0, 3).forEach((button) => fireEvent.click(button));
    fireEvent.click(screen.getByRole("button", { name: "STAGE 5-GAME SLATE" }));

    await waitFor(() => expect(repo.stageFootballWeek).toHaveBeenCalledWith(
      "2026-09-08",
      ["501", "502", "503"],
    ));
    await waitFor(() => expect(loadDraft).toHaveBeenLastCalledWith("football"));
    expect(repo.syncFootballGame).not.toHaveBeenCalled();
  });

  it("opens the full FBS week and allows more than eight college selections, including games outside the recommendations", async () => {
    const loadDraft = vi.fn().mockResolvedValueOnce(null).mockResolvedValue(footballDraft);
    const repo = repository(loadDraft);
    renderPage(repo);

    expect(await screen.findByRole("button", { name: "VIEW ALL FBS GAMES (22)" })).toBeInTheDocument();
    const recommendationButtons = screen.getAllByRole("button", { pressed: false });
    recommendationButtons.slice(0, 8).forEach((button) => fireEvent.click(button));
    fireEvent.click(screen.getByRole("button", { name: "VIEW ALL FBS GAMES (22)" }));
    expect(screen.getByText("All FBS games")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /College Away 21\b/ }));
    fireEvent.click(screen.getByRole("button", { name: /College Away 22\b/ }));
    expect(screen.getByText("10 SELECTED")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "STAGE 12-GAME SLATE" }));
    await waitFor(() => expect(repo.stageFootballWeek).toHaveBeenCalledWith(
      "2026-09-08",
      ["501", "502", "503", "504", "505", "506", "507", "508", "521", "522"],
    ));
  });

  it("reviews the staged weekly slate with kickoff, league, source, and ATS line", async () => {
    renderPage(repository());
    expect(await screen.findByRole("region", { name: "Football slate review" })).toBeInTheDocument();
    expect(screen.getByText(/Away One/)).toBeInTheDocument();
    expect(screen.getByText(/Away Two/)).toBeInTheDocument();
    expect(screen.getByText("-3.5")).toBeInTheDocument();
    expect(screen.getByText("+2.5")).toBeInTheDocument();
    expect(screen.getAllByText("NFL")).not.toHaveLength(0);
    expect(screen.getByText("COLLEGE FOOTBALL")).toBeInTheDocument();
    expect(screen.getAllByText(/the-odds-api/)).toHaveLength(2);
  });

  it("shows the secondary provider distinctly on a reviewed line", async () => {
    const fallbackDraft: PickSetupDraft = {
      ...footballDraft,
      bouts: footballDraft.bouts.map((game, index) => index === 0 ? {
        ...game, spreadSource: "espn-draftkings",
      } : game),
    };
    renderPage(repository(vi.fn().mockResolvedValue(fallbackDraft)));
    expect(await screen.findByText(/espn-draftkings/)).toBeInTheDocument();
    expect(screen.getByText("-3.5")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "PUBLISH FOOTBALL SLATE" })).toBeEnabled();
  });

  it("stages pending ATS lines, blocks publish, and refreshes the same weekly slate in place", async () => {
    const pendingDraft: PickSetupDraft = {
      ...footballDraft,
      canPublish: false,
      warnings: ["FOOTBALL GAME DATA NEEDS REVIEW"],
      bouts: footballDraft.bouts.map((game, index) => index === 0 ? {
        ...game,
        spreadHome: null,
        spreadSource: null,
        spreadUpdatedAt: null,
      } : game),
    };
    const loadDraft = vi.fn().mockResolvedValueOnce(pendingDraft).mockResolvedValue(footballDraft);
    const repo = repository(loadDraft);
    renderPage(repo);

    expect(await screen.findByText("NO LINE")).toBeInTheDocument();
    expect(screen.getByText(/WAITING FOR VERIFIED ATS/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "PUBLISH FOOTBALL SLATE" })).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "REFRESH PENDING ATS LINES" }));
    await waitFor(() => expect(repo.stageFootballWeek).toHaveBeenCalledWith("2099-09-08", ["402"]));
    await waitFor(() => expect(loadDraft).toHaveBeenCalledTimes(2));
    expect(screen.getByRole("button", { name: "PUBLISH FOOTBALL SLATE" })).toBeEnabled();
  });

  it("publishes through the existing canonical draft publication method", async () => {
    const repo = repository();
    renderPage(repo);
    fireEvent.click(await screen.findByRole("button", { name: "PUBLISH FOOTBALL SLATE" }));
    await waitFor(() => expect(repo.publishDraft).toHaveBeenCalledWith("football-draft"));
    expect(window.confirm).toHaveBeenCalledWith("Publish this reviewed Football slate? ATS spreads freeze at publication.");
  });

  it("offers an explicit destructive reset only when the current Football slate has picks", async () => {
    const blockedDraft: PickSetupDraft = {
      ...footballDraft,
      canPublish: false,
      warnings: ["THE CURRENT FOOTBALL SLATE ALREADY HAS PICKS"],
    };
    const loadDraft = vi.fn().mockResolvedValueOnce(blockedDraft).mockResolvedValue(footballDraft);
    const repo = repository(loadDraft);
    renderPage(repo);

    const reset = await screen.findByRole("button", { name: "DELETE CURRENT TEST SLATE" });
    expect(screen.getByRole("button", { name: "PUBLISH FOOTBALL SLATE" })).toBeDisabled();
    fireEvent.click(reset);

    await waitFor(() => expect(repo.resetCurrentFootballSlate).toHaveBeenCalledTimes(1));
    expect(window.confirm).toHaveBeenCalledWith(
      "Permanently delete the current Football slate and all picks on it? The staged Football slate will remain.",
    );
    await waitFor(() => expect(loadDraft).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByRole("button", { name: "DELETE CURRENT TEST SLATE" })).not.toBeInTheDocument());
    expect(screen.getByRole("button", { name: "PUBLISH FOOTBALL SLATE" })).toBeEnabled();
  });
});
