import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { SportProvider } from "../../app/SportProvider";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ChallengeProfile } from "../challenges/challengeModel";
import type { PickEvent, PickHistory } from "../picks/picksModel";
import { TodayChallengeRepositoryError } from "../play/todayChallengeRepository";
import HomePage from "./HomePage";

const mocks = vi.hoisted(() => {
  const emptySummary = {
    correct: 0,
    incorrect: 0,
    pending: 0,
    eventsEntered: 0,
    basePoints: 0,
    lockBonus: 0,
    totalPoints: 0,
  };
  const emptyHistory: PickHistory = {
    season: 2026,
    summary: {
      correct: 0,
      incorrect: 0,
      missing: 0,
      excluded: 0,
      basePoints: 0,
      lockBonus: 0,
      totalPoints: 0,
      eventsEntered: 0,
    },
    seasonStandings: [],
    events: [],
  };

  return {
    emptySummary,
    emptyHistory,
    identity: {
      profile: null as (ChallengeProfile & { canControlPicks?: boolean }) | null,
      openDialog: vi.fn(),
    },
    picks: {
      event: null as PickEvent | null,
      selections: {} as Record<string, string>,
      loading: false,
      summary: { ...emptySummary },
      history: { ...emptyHistory },
      error: "",
      footballEvent: null as PickEvent | null,
      footballSelections: {} as Record<string, string>,
      footballSummary: { ...emptySummary },
      footballHistory: { ...emptyHistory },
      footballSummaryError: "",
      footballHomeError: "",
    },
    runtime: vi.fn(),
    overview: vi.fn(),
  };
});

vi.mock("../identity/IdentityProvider", () => ({
  useIdentity: () => mocks.identity,
}));

vi.mock("../picks/PicksProvider", () => ({
  usePicks: () => mocks.picks,
}));

vi.mock("../play/useTodayChallengeRuntime", () => ({
  useTodayChallengeRuntime: (...args: unknown[]) => mocks.runtime(...args),
}));

vi.mock("../play/useTodayChallengeOverview", () => ({
  useTodayChallengeOverview: (...args: unknown[]) => mocks.overview(...args),
}));

const cody: ChallengeProfile = {
  id: "11111111-1111-4111-8111-111111111111",
  displayName: "CODY",
  initials: "CK",
};

const pickEvent: PickEvent = {
  eventId: "ufc-test-event",
  name: "UFC Fight Night",
  subtitle: "Ankalaev vs. Guskov",
  venue: "Etihad Arena",
  location: "Abu Dhabi, United Arab Emirates",
  startsAt: "2099-07-25T16:00:00.000Z",
  locksAt: "2099-07-25T16:00:00.000Z",
  season: 2026,
  status: "upcoming",
  bouts: [
    {
      boutId: "ankalaev-guskov",
      position: 1,
      weightClass: "Light Heavyweight",
      redFighterSlug: "magomed-ankalaev",
      redFighterName: "Magomed Ankalaev",
      blueFighterSlug: "bogdan-guskov",
      blueFighterName: "Bogdan Guskov",
      redAmericanOdds: -180,
      blueAmericanOdds: 155,
      winnerFighterSlug: null,
    },
    {
      boutId: "erceg-temirov",
      position: 2,
      weightClass: "Flyweight",
      redFighterSlug: "steve-erceg",
      redFighterName: "Steve Erceg",
      blueFighterSlug: "ramazan-temirov",
      blueFighterName: "Ramazan Temirov",
      redAmericanOdds: -120,
      blueAmericanOdds: 100,
      winnerFighterSlug: null,
    },
  ],
};

function renderHome() {
  return render(<MemoryRouter><SportProvider><HomePage /></SportProvider></MemoryRouter>);
}

describe("Home sport identity", () => {
  beforeEach(() => {
    window.localStorage.clear(); // Home selections now persist between mounts; isolate each test.
    vi.clearAllMocks();
    mocks.identity.profile = null;
    mocks.picks.event = pickEvent;
    mocks.picks.selections = {};
    mocks.picks.loading = false;
    mocks.picks.summary = { ...mocks.emptySummary };
    mocks.picks.history = { ...mocks.emptyHistory };
    mocks.picks.error = "";
    mocks.picks.footballEvent = null;
    mocks.picks.footballSelections = {};
    mocks.picks.footballSummary = { ...mocks.emptySummary };
    mocks.picks.footballHistory = { ...mocks.emptyHistory };
    mocks.picks.footballSummaryError = "";
    mocks.picks.footballHomeError = "";
    mocks.runtime.mockReturnValue({
      projection: null,
      loading: false,
      error: null,
      busy: false,
      configured: false,
      advance: vi.fn(),
      refresh: vi.fn(),
    });
    mocks.overview.mockReturnValue({
      configured: false,
      standings: null,
      streak: { currentStreak: 0, bestStreak: 0 },
      leaderboard: null,
      standingsLoading: false,
      leaderboardLoading: false,
      loading: false,
      error: null,
      refresh: vi.fn(),
    });

  });

  it("keeps the sport selector and removes standalone Your HQ", () => {
    renderHome();
    expect(screen.queryByRole("heading", { name: "Your HQ" })).not.toBeInTheDocument();
    const selector = screen.getByRole("combobox", { name: "Home sport" });
    expect(selector).toHaveValue("football");
    expect(screen.getByRole("region", { name: "Football HQ" })).toHaveClass("football-hq--compact-preview");
    expect(screen.queryByRole("region", { name: "What’s New" })).not.toBeInTheDocument();
  });

  it("keeps UFC and Football Daily Challenge status independent inside each sport HQ", () => {
    mocks.identity.profile = cody;
    mocks.runtime.mockImplementation((options: { sport?: string }) => options.sport === "football"
      ? {
          projection: {
            gameType: "wavelength",
            progressRevision: 4,
            officialAttempt: {
              nativeScore: 91,
              normalizedScore: 91,
              completedAt: "2026-09-01T12:00:00.000Z",
              publicResult: {},
            },
          },
          loading: false,
          error: null,
          busy: false,
          configured: true,
          advance: vi.fn(),
          refresh: vi.fn(),
        }
      : {
          projection: {
            gameType: "blind_resume",
            progressRevision: 2,
            officialAttempt: null,
          },
          loading: false,
          error: null,
          busy: false,
          configured: true,
          advance: vi.fn(),
          refresh: vi.fn(),
        });
    mocks.overview.mockImplementation((options: { sport?: string }) => options.sport === "football"
      ? {
          configured: true,
          standings: null,
          streak: { currentStreak: 5, bestStreak: 7 },
          leaderboard: {
            unlocked: true,
            playerCount: 6,
            entries: [{ rank: 2, isCurrentUser: true }],
          },
          loading: false,
          error: null,
          refresh: vi.fn(),
        }
      : {
          configured: true,
          standings: null,
          streak: { currentStreak: 2, bestStreak: 4 },
          leaderboard: null,
          loading: false,
          error: null,
          refresh: vi.fn(),
        });

    renderHome();
    fireEvent.change(screen.getByRole("combobox", { name: "Home sport" }), { target: { value: "all" } });

    const ufcCard = screen.getByRole("link", { name: /Open UFC Weekly Challenge/i });
    const footballCard = screen.getByRole("link", { name: /Open Football Weekly Challenge/i });
    expect(ufcCard).toHaveAttribute("href", "/play/blind-resume?mode=daily");
    expect(within(ufcCard).getByRole("heading", { name: "Blind Resume" })).toBeInTheDocument();
    expect(within(ufcCard).getAllByText("In progress").length).toBeGreaterThan(0);
    expect(footballCard).toHaveAttribute("href", "/football/today");
    expect(within(footballCard).getByRole("heading", { name: "Wavelength" })).toBeInTheDocument();
    expect(within(footballCard).getByText(/Completed/)).toBeInTheDocument();
    expect(within(footballCard).getByText((_, element) => element?.tagName === "STRONG" && element.textContent === "91/100")).toBeInTheDocument();
    expect(footballCard.closest(".hn-entries")?.firstElementChild).toHaveAttribute("data-home-part", "picks");
  });

  it("keeps the canonical Football Daily game active on Home while Weekly Auction bids are required", () => {
    mocks.identity.profile = cody;
    mocks.runtime.mockImplementation((options: { sport?: string }) => options.sport === "football"
      ? {
          projection: null,
          loading: false,
          error: new TodayChallengeRepositoryError(
            "WEEKLY_AUCTION_REQUIRED",
            "Submit today’s Weekly Auction bids before starting Football Daily.",
            {
              central_day: "2026-09-15",
              schedule_version: "football-daily-v1",
              game_type: "find_leader",
            },
          ),
          busy: false,
          configured: true,
          advance: vi.fn(),
          refresh: vi.fn(),
        }
      : {
          projection: null,
          loading: false,
          error: null,
          busy: false,
          configured: true,
          advance: vi.fn(),
          refresh: vi.fn(),
        });

    renderHome();

    const footballCard = screen.getByRole("link", { name: /Open Football Weekly Challenge/i });
    expect(footballCard).toHaveAttribute("href", "/football/today");
    expect(within(footballCard).getByRole("heading", { name: "Find the Leader" })).toBeInTheDocument();
    expect(within(footballCard).getByText("Play")).toBeInTheDocument();
    expect(within(footballCard).getByText("Ready when you are")).toBeInTheDocument();
    expect(within(footballCard).queryByText(/UNAVAILABLE/i)).not.toBeInTheDocument();
    expect(within(footballCard).queryByText(/Weekly Auction/i)).not.toBeInTheDocument();
  });

  it("removes the cross-sport stats panel while preserving independent Picks records", () => {
    mocks.identity.profile = cody;
    mocks.picks.event = null;
    mocks.picks.summary = { ...mocks.emptySummary, correct: 12, incorrect: 8, pending: 1 };
    mocks.picks.footballSummary = { ...mocks.emptySummary, correct: 9, incorrect: 3, pending: 2 };
    renderHome();

    fireEvent.change(screen.getByRole("combobox", { name: "Home sport" }), { target: { value: "all" } });
    expect(screen.queryByRole("heading", { name: "Your HQ" })).not.toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "UFC HQ" })).getByText("60% win rate")).toBeVisible();
    expect(within(screen.getByRole("region", { name: "Football HQ" })).getByText("75% win rate")).toBeVisible();
    expect(screen.queryByRole("region", { name: "Championship standings" })).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Football HQ" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "UFC HQ" })).toBeInTheDocument();

  });
  it("preserves the approved compact Football appearance for owner profiles", () => {
    mocks.identity.profile = { ...cody, canControlPicks: true };
    renderHome();
    expect(document.querySelector(".home-page")).toHaveClass("home-page--compact-football-preview");
    expect(screen.getByRole("region", { name: "Football HQ" })).toHaveClass("football-hq--compact-preview");
    expect(screen.queryByRole("region", { name: "Championship standings" })).not.toBeInTheDocument();
  });

  it("shows the compact Football design for regular profiles", () => {
    mocks.identity.profile = cody;
    renderHome();
    expect(document.querySelector(".home-page")).toHaveClass("home-page--compact-football-preview");
    expect(screen.getByRole("region", { name: "Football HQ" })).toHaveClass("football-hq--compact-preview");
    expect(screen.queryByRole("region", { name: "Championship standings" })).not.toBeInTheDocument();
  });

  it("shows the compact Football design for other pick controllers", () => {
    mocks.identity.profile = { ...cody, displayName: "TROY", canControlPicks: true };
    renderHome();
    expect(screen.getByRole("region", { name: "Football HQ" })).toHaveClass("football-hq--compact-preview");
    expect(screen.queryByRole("region", { name: "Championship standings" })).not.toBeInTheDocument();
  });

  it("uses the Championship Home for all signed-in users and filters HQs", () => {
    const ownerProfile = { ...cody, canControlPicks: true };
    mocks.identity.profile = ownerProfile;
    renderHome();
    expect(screen.queryByText("FOOTBALL CHAMPIONSHIP · 2026")).not.toBeInTheDocument();
    expect(screen.queryByText("CHAMPIONSHIP · 2026 SEASON")).not.toBeInTheDocument();
    const sport = screen.getByRole("combobox", { name: "Home sport" });
    expect(sport).toHaveValue("football");
    fireEvent.change(screen.getByRole("combobox", {name: "Home sport"}), { target: { value: "all" } });
    expect(screen.getByRole("region", { name: "Football HQ" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "UFC HQ" })).toBeInTheDocument();

    fireEvent.change(screen.getByRole("combobox", {name: "Home sport"}), { target: { value: "football" } });
    expect(screen.getByRole("region", { name: "Football HQ" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "UFC HQ" })).not.toBeInTheDocument();

    fireEvent.change(screen.getByRole("combobox", {name: "Home sport"}), { target: { value: "ufc" } });
    expect(screen.getByRole("region", { name: "UFC HQ" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Football HQ" })).not.toBeInTheDocument();
  });

});
