import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useIdentity } from "../identity/IdentityProvider";
import { usePicks } from "./PicksProvider";
import FootballPicksPage from "./FootballPicksPage";

vi.mock("../identity/IdentityProvider", () => ({ useIdentity: vi.fn() }));
vi.mock("./PicksProvider", () => ({ usePicks: vi.fn() }));
vi.mock("./GroupPickProgress", () => ({ GroupPickProgress: () => <div>Who has picked</div> }));
vi.mock("./GroupPickReveal", () => ({ GroupPickReveal: () => null }));

const setPick = vi.fn(async () => undefined);
const setFootballLock = vi.fn(async () => undefined);
const event = {
  eventId: "football-week-1", sport: "football" as const, league: "mixed", eventKind: "slate" as const,
  name: "Football Week 1", subtitle: "Opening weekend", venue: "Multiple venues", location: "Nationwide",
  startsAt: "2099-09-03T16:00:00Z", locksAt: "2099-09-03T16:00:00Z", season: 2099, status: "upcoming" as const,
  bouts: [{
    boutId: "texas-ohio-state", locksAt: "2099-09-03T16:00:00Z", isLocked: false, position: 1,
    weightClass: "COLLEGE-FOOTBALL ATS", redFighterSlug: "texas", redFighterName: "Texas Longhorns",
    blueFighterSlug: "ohio-state", blueFighterName: "Ohio State Buckeyes", homeTeamSlug: "texas",
    awayTeamSlug: "ohio-state",
    homeTeamLogoUrl: "https://a.espncdn.com/i/teamlogos/ncaa/500/251.png",
    awayTeamLogoUrl: "https://a.espncdn.com/i/teamlogos/ncaa/500/194.png",
    frozenSpreadHome: -3.5, spreadSource: "the-odds-api", spreadFrozenAt: "2099-09-01T12:00:00Z",
    redAmericanOdds: null, blueAmericanOdds: null, winnerFighterSlug: null, resultStatus: "pending" as const,
  }],
};

function runtime(overrides: Record<string, unknown> = {}) {
  return {
    configured: true, loading: false, groupProgressLoading: false, savingBoutId: null, savingLock: false,
    savingFootballFutures: false, error: "", groupProgressError: "", event, selections: {}, footballLocks: {}, footballFutures: null,
    groupProgress: [], underdogLock: null, summary: {}, history: { season: null, summary: {}, events: [] }, refresh: vi.fn(), setPick, setFootballLock,
    saveFootballFutures: vi.fn(async () => undefined), setUnderdogLock: vi.fn(), clearUnderdogLock: vi.fn(), ...overrides,
  };
}

describe("FootballPicksPage", () => {
  beforeEach(() => {
    setPick.mockClear();
    setFootballLock.mockClear();
    vi.mocked(useIdentity).mockReturnValue({ profile: { id: "me" }, openDialog: vi.fn() } as never);
    vi.mocked(usePicks).mockReturnValue(runtime() as never);
  });

  it("replays the football entrance even after a previous visit to the same week", () => {
    localStorage.setItem("hq:picks:entrance:football", event.eventId);
    try {
      const first = render(<FootballPicksPage />);
      expect(first.container.querySelector(".p2-motion")).toHaveClass("broadcast");
      first.unmount();
      const second = render(<FootballPicksPage />);
      expect(second.container.querySelector(".p2-motion")).toHaveClass("broadcast");
    } finally {
      localStorage.removeItem("hq:picks:entrance:football");
    }
  });

  it("prioritizes unanswered games, counts only editable games and keeps one spread per game", () => {
    const game = event.bouts[0];
    const bouts = [
      { ...game, boutId: "started", isLocked: true, redFighterName: "Started" },
      { ...game, boutId: "saved", redFighterName: "Saved" },
      { ...game, boutId: "left", redFighterName: "Unanswered" },
    ];
    vi.mocked(usePicks).mockReturnValue(runtime({ event: { ...event, bouts }, selections: { saved: "texas" } }) as never);
    const { container } = render(<FootballPicksPage />);
    const games = Array.from(container.querySelectorAll(".football-pick-game"));
    expect(games.map(node => node.querySelector(".is-home strong")?.textContent)).toEqual(["Unanswered", "Saved", "Started"]);
    expect(screen.getByText("2 EDITABLE")).toBeInTheDocument();
    expect(screen.getByText("1 pick left")).toBeInTheDocument();
    for (const node of games) {
      expect(node.textContent?.match(/-3\.5/g)).toHaveLength(1);
    }
  });

  it("keeps event artwork clean and makes every Football Picks time explicitly Central", () => {
    const { container } = render(<FootballPicksPage />);
    const hero = screen.getByLabelText("Football Week 1 featured game artwork");
    const slate = screen.getByLabelText("This week’s football games");
    const provenance = screen.getByText(/ATS ODDS · THE ODDS API · FROZEN/);

    expect(hero).toHaveTextContent("Featured matchup artwork is being prepared.");
    expect(screen.queryByText("FOOTBALL PICKS · WEEKLY ATS")).not.toBeInTheDocument();
    expect(screen.queryByText("Opening weekend")).not.toBeInTheDocument();
    expect(provenance).toHaveTextContent("Sep 1, 7:00 AM CT");
    expect(screen.getByText("THIS WEEK’S GAMES")).toBeInTheDocument();
    expect(screen.getByText("Thu, Sep 3, 11:00 AM CT")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ohio State Buckeyes AWAY" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Texas Longhorns HOME" })).toBeInTheDocument();
    expect(within(slate).getByText("CFB")).toBeInTheDocument();
    expect(screen.getByText("Texas Longhorns -3.5")).toBeInTheDocument();
    expect(screen.queryByText("HOME -3.5")).not.toBeInTheDocument();
    expect(Array.from(container.querySelectorAll<HTMLImageElement>(".football-pick-team-mark img")).map((image) => image.src)).toEqual([
      "https://a.espncdn.com/i/teamlogos/ncaa/500/194.png",
      "https://a.espncdn.com/i/teamlogos/ncaa/500/251.png",
    ]);
    expect(screen.getByText("Who has picked")).toBeInTheDocument();
  });

  it("switches exclusively between weekly football and both postseason events", () => {
    render(<FootballPicksPage />);
    expect(screen.getByLabelText("This week’s football games")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button",{name:"Bowl Mania"}));
    expect(screen.getByRole("region",{name:"2026 Bowl Mania"})).toBeInTheDocument();
    expect(screen.queryByLabelText("This week’s football games")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button",{name:"CFP Bracket"}));
    expect(screen.getByRole("region",{name:"2026–27 CFP Bracket Challenge"})).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button",{name:"NFL Weekly"}));
    expect(screen.getByLabelText("This week’s football games")).toBeInTheDocument();
    expect(screen.queryByRole("region",{name:"2026–27 CFP Bracket Challenge"})).not.toBeInTheDocument();
  });

  it("names the away team when the stored home spread makes the visitor the favorite", () => {
    const awayFavoriteEvent = { ...event, bouts: [{ ...event.bouts[0], frozenSpreadHome: 2.5 }] };
    vi.mocked(usePicks).mockReturnValue(runtime({ event: awayFavoriteEvent }) as never);
    render(<FootballPicksPage />);

    expect(screen.getByText("Ohio State Buckeyes -2.5")).toBeInTheDocument();
  });

  it("never falls back to team initials when a logo is unavailable", () => {
    const missingLogoEvent = { ...event, bouts: [{ ...event.bouts[0], awayTeamLogoUrl: null }] };
    vi.mocked(usePicks).mockReturnValue(runtime({ event: missingLogoEvent }) as never);
    const { container } = render(<FootballPicksPage />);

    const awayMark = container.querySelector(".football-pick-team-mark");
    expect(awayMark).toHaveClass("is-empty");
    expect(awayMark).toHaveTextContent("");
  });

  it("keeps the scoring rubric collapsed and makes weekly scoring easy to scan", () => {
    render(<FootballPicksPage />);
    const details = screen.getByText("SCORING & GRADING").closest("details");

    expect(details).not.toHaveAttribute("open");
    expect(details).toHaveTextContent("WIN+1");
    expect(details).toHaveTextContent("LOCK WIN+2 BONUS");
    expect(details).toHaveTextContent("PUSH+0.5");
    expect(details).toHaveTextContent("LOSS0");
    expect(details).toHaveTextContent("Your pick is graded against the line shown when the week was published.");
    expect(details).toHaveTextContent("Your lowest-scoring week is dropped.");
    expect(details).not.toHaveTextContent("Season Futures 78 points total");
    expect(details).not.toHaveTextContent("3 points total");
  });

  it("keeps the manage-event path inside owner tools below the clean Football header", () => {
    vi.mocked(usePicks).mockReturnValue(runtime({ event: { ...event, canControl: true } }) as never);
    const { container } = render(<MemoryRouter><FootballPicksPage /></MemoryRouter>);
    const hero = container.querySelector(".football-picks-hero");
    fireEvent.click(screen.getByText("OWNER TOOLS ⚙"));
    const manageLink = screen.getByRole("link", { name: /MANAGE HEADERS/ });

    expect(hero).not.toContainElement(manageLink);
    expect(manageLink).toHaveAttribute(
      "href",
      "/picks/control?sport=football&event=football-week-1#header",
    );
  });

  it("saves team selections through the shared Picks setPick path", () => {
    render(<FootballPicksPage />);
    fireEvent.click(screen.getByRole("button", { name: "Texas Longhorns HOME" }));
    expect(setPick).toHaveBeenCalledWith("texas-ohio-state", "texas");
  });

  it("shows the selected ATS team and prevents changes after kickoff lock", () => {
    const lockedEvent = { ...event, bouts: [{ ...event.bouts[0], isLocked: true }] };
    vi.mocked(usePicks).mockReturnValue(runtime({ event: lockedEvent, selections: { "texas-ohio-state": "texas" } }) as never);
    render(<FootballPicksPage />);
    const selected = screen.getByRole("button", { name: "Texas Longhorns HOME" });
    expect(selected).toHaveAttribute("aria-pressed", "true");
    expect(selected).toBeDisabled();
    fireEvent.click(selected);
    expect(setPick).not.toHaveBeenCalled();
  });

  it("lets a selected team use the canonical slate Lock allowance", () => {
    const twoGameEvent = {
      ...event,
      bouts: [
        event.bouts[0],
        { ...event.bouts[0], boutId: "dallas-philadelphia", position: 2, redFighterSlug: "dallas", redFighterName: "Dallas Cowboys", blueFighterSlug: "philadelphia", blueFighterName: "Philadelphia Eagles", homeTeamSlug: "dallas", awayTeamSlug: "philadelphia" },
      ],
    };
    vi.mocked(usePicks).mockReturnValue(runtime({ event: twoGameEvent, selections: { "texas-ohio-state": "texas" } }) as never);
    render(<FootballPicksPage />);
    expect(screen.getByText(/0 \/ 1 LOCKS/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Make Lock Texas Longhorns" }));
    expect(setFootballLock).toHaveBeenCalledWith("texas-ohio-state", true);
  });

  it("excludes cancelled games from the same Lock allowance used by the backend", () => {
    const oneEligibleGameEvent = {
      ...event,
      bouts: [
        event.bouts[0],
        { ...event.bouts[0], boutId: "cancelled-game", position: 2, resultStatus: "cancelled" as const },
      ],
    };
    vi.mocked(usePicks).mockReturnValue(runtime({ event: oneEligibleGameEvent, selections: { "texas-ohio-state": "texas" } }) as never);
    render(<FootballPicksPage />);
    expect(screen.queryByText(/0 \/ 1 LOCKS/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Make Lock Texas Longhorns" })).not.toBeInTheDocument();
  });

  it("orders the live Football sections and keeps final games collapsed by default", () => {
    const finalGame = {
      ...event.bouts[0],
      boutId: "dallas-giants",
      position: 2,
      redFighterSlug: "ny-giants",
      redFighterName: "New York Giants",
      blueFighterSlug: "dallas",
      blueFighterName: "Dallas Cowboys",
      homeTeamSlug: "ny-giants",
      awayTeamSlug: "dallas",
      frozenSpreadHome: 3,
      homeFinalScore: 28,
      awayFinalScore: 20,
      resultStatus: "red_win" as const,
      isLocked: true,
    };
    const mixedEvent = { ...event, bouts: [event.bouts[0], finalGame] };
    const history = {
      season: 2099,
      summary: { correct: 1, incorrect: 0, missing: 0, excluded: 0, eventsEntered: 1, basePoints: 1, lockBonus: 0, totalPoints: 1 },
      seasonStandings: [{
        rank: 1, profileId: "me", displayName: "Cody", correct: 1, incorrect: 0, missing: 0, excluded: 0,
        eventsEntered: 1, basePoints: 1, lockBonus: 0, totalPoints: 1, adjustedPoints: 1, isCurrentUser: true,
      }],
      events: [{
        eventId: "football-week-0",
        name: "Football Week 0",
        subtitle: "NFL + CFB",
        venue: "Multiple venues",
        location: "Nationwide",
        startsAt: "2099-08-27T16:00:00Z",
        season: 2099,
        completedAt: "2099-08-31T05:00:00Z",
        record: { correct: 1, incorrect: 0, missing: 0, excluded: 0, basePoints: 1, lockBonus: 0, totalPoints: 1 },
        underdogLock: null,
        bouts: [],
        groupResults: [{
          rank: 1, profileId: "me", displayName: "Cody", correct: 1, incorrect: 0, missing: 0, excluded: 0,
          basePoints: 1, lockBonus: 0, totalPoints: 1, isCurrentUser: true,
        }],
      }],
    };
    vi.mocked(usePicks).mockReturnValue(runtime({
      event: mixedEvent,
      history,
      selections: { "dallas-giants": "dallas" },
    }) as never);

    const { container } = render(<MemoryRouter><FootballPicksPage /></MemoryRouter>);
    const sectionNames = Array.from(container.querySelectorAll("[data-football-section]"))
      .map((node) => node.getAttribute("data-football-section"));

    expect(sectionNames).toEqual(["group", "current", "futures", "grading"]);
    expect(screen.getByText("COMPLETED GAMES")).toBeInTheDocument();
    const completed = container.querySelector("details.football-picks-completed-drawer");
    expect(completed).not.toHaveAttribute("open");
    expect(within(completed as HTMLElement).getAllByText("Dallas Cowboys").length).toBeGreaterThan(0);
    expect(within(completed as HTMLElement).getAllByText("New York Giants").length).toBeGreaterThan(0);
    expect(completed?.querySelector(".football-pick-game")).not.toBeNull();
    expect(screen.getByText("PICKS & STANDINGS")).toBeInTheDocument();
    expect(screen.getByText("ATS RECORD")).toBeInTheDocument();
    expect(screen.getByText("GROUP RANK")).toBeInTheDocument();
    expect(screen.getByText("PICKS MADE")).toBeInTheDocument();
    expect(screen.getByText("VIEW STANDINGS")).toBeInTheDocument();
    expect(within(completed as HTMLElement).queryByRole("button", { name: /Make Lock|Remove Lock/ })).not.toBeInTheDocument();
  });

  it("keeps the football season hub and persisted Futures visible when there is no active slate", () => {
    const completed = {
      eventId: "football-week-1",
      name: "Football Week 1",
      subtitle: "NFL + CFB",
      venue: "Multiple venues",
      location: "Nationwide",
      startsAt: "2026-09-03T16:00:00Z",
      season: 2026,
      completedAt: "2026-09-07T05:00:00Z",
      record: { correct: 4, incorrect: 2, missing: 0, excluded: 0, basePoints: 4, lockBonus: 2, totalPoints: 6 },
      underdogLock: null,
      bouts: [],
      groupResults: [{
        rank: 1, profileId: "me", displayName: "Cody", correct: 4, incorrect: 2, missing: 0, excluded: 0,
        basePoints: 4, lockBonus: 2, totalPoints: 6, isCurrentUser: true,
      }],
    };
    const history = {
      season: 2026,
      summary: { correct: 4, incorrect: 2, missing: 0, excluded: 0, eventsEntered: 1, basePoints: 4, lockBonus: 2, totalPoints: 6 },
      seasonStandings: [{
        rank: 1, profileId: "me", displayName: "Cody", correct: 4, incorrect: 2, missing: 0, excluded: 0,
        eventsEntered: 1, basePoints: 4, lockBonus: 2, totalPoints: 6, adjustedPoints: 6, isCurrentUser: true,
      }],
      events: [completed],
    };
    const footballFutures = {
      season: 2026,
      locked: true,
      lockAt: "2026-09-03T16:00:00Z",
      ownPicks: null,
      groupPicks: [],
    };
    vi.mocked(usePicks).mockReturnValue(runtime({ event: null, history, footballFutures }) as never);

    const { container } = render(<MemoryRouter initialEntries={["/football/picks"]}><FootballPicksPage /></MemoryRouter>);

    expect(screen.getByText("SCORING & GRADING")).toBeInTheDocument();
    expect(screen.getByText("#1 in group")).toBeInTheDocument();
    expect(screen.queryByText("This week’s slate is being set.")).not.toBeInTheDocument();
    expect(screen.getByText("2026 FOOTBALL SEASON")).toBeInTheDocument();
    expect(screen.getByText("SEASON TOTAL · 4-2 ATS · 66.7% WIN · 6 PTS")).toBeInTheDocument();
    expect(screen.getByText("FINISHED WEEKS")).toBeInTheDocument();
    expect(screen.getByText("SEASON FUTURES")).toBeInTheDocument();
    expect(screen.getByText("78 POTENTIAL PTS")).toBeInTheDocument();
    expect(screen.getByText("GROUP PICKS REVEALED")).toBeInTheDocument();
    const seasonHub = container.querySelector(".picks-season-section");
    const futures = container.querySelector(".football-futures");
    expect(seasonHub).not.toBeNull();
    expect(futures).not.toBeNull();
    expect(Boolean(seasonHub && futures && (seasonHub.compareDocumentPosition(futures) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
  });
});
