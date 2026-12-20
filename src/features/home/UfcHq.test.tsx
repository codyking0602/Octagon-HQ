import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { SportProvider } from "../../app/SportProvider";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ChallengeProfile } from "../challenges/challengeModel";
import type { PickEvent } from "../picks/picksModel";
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

  return {
    emptySummary,
    identity: {
      profile: null as ChallengeProfile | null,
      openDialog: vi.fn(),
    },
    picks: {
      event: null as PickEvent | null,
      selections: {} as Record<string, string>,
      loading: false,
      summary: { ...emptySummary },
      footballSummary: { ...emptySummary },
      footballEvent: null,
      footballSelections: {},
      footballHistory: { season: 2026, summary: emptySummary, events: [], seasonStandings: [] },
      history: {
        season: 2026,
        summary: { ...emptySummary },
        seasonStandings: [] as Array<{
          rank: number;
          profileId: string;
          displayName: string;
          isCurrentUser: boolean;
          eventsEntered: number;
          correct: number;
          incorrect: number;
          pending: number;
          basePoints: number;
          lockBonus: number;
          totalPoints: number;
        }>,
        events: [],
      },
      error: "",
      footballSummaryError: "",
    },
  };
});

vi.mock("../identity/IdentityProvider", () => ({
  useIdentity: () => mocks.identity,
}));

vi.mock("../picks/PicksProvider", () => ({
  usePicks: () => mocks.picks,
}));

vi.mock("../play/useTodayChallengeRuntime", () => ({
  useTodayChallengeRuntime: () => ({
    projection: null,
    loading: false,
    error: null,
    busy: false,
    configured: false,
    advance: vi.fn(),
    refresh: vi.fn(),
  }),
}));

vi.mock("../play/useTodayChallengeOverview", () => ({
  useHqDailyChallengeStreak: () => ({
    streak: { currentStreak: 0, bestStreak: 0 },
    loading: false,
    error: null,
    refresh: vi.fn(),
  }),
  useTodayChallengeOverview: () => ({
    configured: false,
    standings: null,
    streak: { currentStreak: 0, bestStreak: 0 },
    leaderboard: null,
    standingsLoading: false,
    leaderboardLoading: false,
    loading: false,
    error: null,
    refresh: vi.fn(),
  }),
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
  const view = render(<MemoryRouter><SportProvider><HomePage /></SportProvider></MemoryRouter>);
  fireEvent.change(screen.getByRole("combobox", { name: "Home sport" }), { target: { value: "all" } });
  return view;
}

function ufcHq() {
  return screen.getByRole("region", { name: "UFC HQ" });
}

describe("Home UFC HQ", () => {
  afterEach(() => vi.useRealTimers());
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.identity.profile = cody;
    mocks.picks.event = pickEvent;
    mocks.picks.selections = {};
    mocks.picks.loading = false;
    mocks.picks.summary = { ...mocks.emptySummary };
    mocks.picks.footballSummary = { ...mocks.emptySummary };
    mocks.picks.history = {
      season: 2026,
      summary: { ...mocks.emptySummary },
      seasonStandings: [],
      events: [],
    };
    mocks.picks.error = "";
    mocks.picks.footballSummaryError = "";
  });

  it("keeps Picks status and standing compact without repeating the UFC event hero", () => {
    mocks.picks.selections = { "ankalaev-guskov": "magomed-ankalaev" };
    mocks.picks.history.seasonStandings = [
      {
        rank: 1,
        profileId: "22222222-2222-4222-8222-222222222222",
        displayName: "SHANE",
        isCurrentUser: false,
        eventsEntered: 5,
        correct: 18,
        incorrect: 6,
        pending: 0,
        basePoints: 70,
        lockBonus: 4,
        totalPoints: 74,
      },
      {
        rank: 2,
        profileId: cody.id,
        displayName: cody.displayName,
        isCurrentUser: true,
        eventsEntered: 5,
        correct: 17,
        incorrect: 7,
        pending: 1,
        basePoints: 66,
        lockBonus: 3,
        totalPoints: 69,
      },
      {
        rank: 3,
        profileId: "33333333-3333-4333-8333-333333333333",
        displayName: "JACK",
        isCurrentUser: false,
        eventsEntered: 5,
        correct: 15,
        incorrect: 9,
        pending: 0,
        basePoints: 60,
        lockBonus: 2,
        totalPoints: 62,
      },
    ];

    renderHome();

    const section = ufcHq();
    expect(within(section).getByRole("heading", { name: "UFC HQ" })).toBeInTheDocument();
    expect(within(section).queryByRole("heading", { name: "UFC Fight Night" })).not.toBeInTheDocument();
    expect(within(section).queryByText("Ankalaev vs. Guskov")).not.toBeInTheDocument();
    expect(within(section).queryByText("Etihad Arena · Abu Dhabi, United Arab Emirates")).not.toBeInTheDocument();
    expect(within(section).getByText("1/2 saved")).toBeInTheDocument();
    expect(within(section).getByText("1 pick left")).toBeInTheDocument();

    expect(within(section).getByText(/Locks /)).toBeInTheDocument();
    expect(within(section).getByRole("link", { name: /UFC Picks standings/ }))
      .toHaveAttribute("href", "/championship/ufc?tab=picks");
    expect(within(section).getByText("Season #2")).toBeInTheDocument();
    expect(within(section).getByRole("link", { name: /Open UFC Picks/ })).toHaveAttribute("href", "/picks");
    expect(section.querySelector(".picks-progress__track")).not.toBeInTheDocument();
    expect(within(section).getByRole("link", { name: /Open UFC Weekly Challenge/i })).toBeInTheDocument();
    expect(within(section).getByRole("article", {name: "UFC Fighter Spotlight"})).toBeInTheDocument();
    expect(within(section).getByRole("link", { name: /Shane’s Contender Series/i })).toHaveAttribute("href", expect.stringMatching(/^\/fighters-to-watch#/));
  });

  it("hides the redundant Picks Ready status when the entire UFC card is selected", () => {
    mocks.picks.selections = {
      "ankalaev-guskov": "magomed-ankalaev",
      "erceg-temirov": "steve-erceg",
    };
    renderHome();
    const section = ufcHq();
    expect(within(section).getByText("2/2 saved")).toBeInTheDocument();
    expect(within(section).queryByText("PICKS READY")).not.toBeInTheDocument();
    expect(within(section).getByRole("link", { name: /Open UFC Picks/ })).toHaveAttribute("href", "/picks");
  });

  it("uses settled picks for UFC season win rate, without showing points", () => {
    mocks.picks.event = null;
    mocks.picks.summary = { ...mocks.emptySummary, correct: 17, incorrect: 7 };
    renderHome();
    const section = ufcHq();
    expect(within(section).getByText("71% win rate")).toBeInTheDocument();
    expect(within(section).getByText("17 of 24 correct")).toBeInTheDocument();
    expect(section.querySelector(".picks-progress__track")).not.toBeInTheDocument();
  });

  it("keeps UFC features when no card is published without adding a generic Open UFC action", () => {
    // Pin the weekday: Football editorial visibility now varies by Central day.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-16T18:00:00Z"));
    mocks.picks.event = null;
    mocks.picks.error = "event service unavailable";

    renderHome();

    const section = ufcHq();
    expect(within(section).getAllByText("Picks unavailable").length).toBeGreaterThan(0);
    expect(within(section).queryByRole("link", { name: "OPEN UFC →" })).not.toBeInTheDocument();
    expect(within(section).getByRole("article", {name: "UFC Fighter Spotlight"})).toBeInTheDocument();
    expect(within(section).getByRole("link", { name: /Shane’s Contender Series/i })).toBeInTheDocument();

    const footballSection = screen.getByRole("region", { name: "Football HQ" });
    expect(within(footballSection).getByText("Football picks")).toBeInTheDocument();
    expect(within(footballSection).getByRole("article", { name: /Football Player Spotlight|In memory of Mike Ditka/ })).toBeInTheDocument();
    expect(within(footballSection).queryByLabelText("Football Game of the Week")).not.toBeInTheDocument();
  });
});
