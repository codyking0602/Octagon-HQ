// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import NbaPlayPage from "../nba/NbaPlayPage";
import { playLandingDestination, playLandingGameIds } from "./PlayLandingPresentation";
import PlayV2Page from "./PlayV2Page";
import { TodayChallengeRepositoryError } from "./todayChallengeRepository";

const mocked = vi.hoisted(() => ({
  profile: { id: "11111111-1111-4111-8111-111111111111", displayName: "CODY", canControlPicks: true } as {
    id: string; displayName: string; canControlPicks: boolean;
  } | null,
  status: "ready" as "ready" | "signed-out" | "loading",
  openDialog: vi.fn(),
  runtime: vi.fn(),
  history: vi.fn(),
  board: vi.fn(),
  titles: 0,
  profiles: [] as Record<string, unknown>[],
  challenges: [] as Record<string, unknown>[],
  viewResults: vi.fn(),
}));
vi.mock("../identity/IdentityProvider", () => ({
  useIdentity: () => ({
    status: mocked.status,
    profile: mocked.profile,
    openDialog: mocked.openDialog,
  }),
}));
vi.mock("../challenges/ChallengeProvider", () => ({
  usePlayChallenges: () => ({ activeProfile: { id: "11111111-1111-4111-8111-111111111111" },
    profiles: mocked.profiles, challenges: mocked.challenges, loading: false, error: "",
    refresh: vi.fn(), markOpened: vi.fn(), dismissChallenge: vi.fn(),
    cancelPendingAuction: vi.fn(), viewResults: mocked.viewResults }),
}));
vi.mock("./TodayChallengeHub", () => ({
  DailyAnswerDetail: ({ entry, onClose }: { entry: { displayName: string }; onClose: () => void }) => (
    <div role="dialog" aria-label={entry.displayName + " official Daily result"}>
      <button type="button" onClick={onClose}>BACK TO STANDINGS</button>
    </div>
  ),
}));
vi.mock("./WeeklyOverallChampionBanner", () => ({ WeeklyOverallChampionBanner: () => null }));
vi.mock("./DailyRankKeepComboStatus", () => ({ isDailyRankKeepCombo: () => false }));
vi.mock("./useTodayChallengeRuntime", () => ({ useTodayChallengeRuntime: (...args: unknown[]) => mocked.runtime(...args) }));
vi.mock("./useTodayChallengeOverview", () => ({
  useChallengeBoard: (...args: unknown[]) => mocked.board(...args),
  useTodayChallengeOverview: () => ({
    standings: { entries: [{ profileId: mocked.profile?.id, isCurrentUser: true, weeklyTitles: mocked.titles }] },
    leaderboardLoading: false,
    leaderboard: {
      unlocked: true,
      entries: [
        { rank: 1, profileId: "11111111-1111-4111-8111-111111111111", isCurrentUser: true, displayName: "CODY", normalizedScore: 80 },
        { rank: 2, profileId: "22222222-2222-4222-8222-222222222222", isCurrentUser: false, displayName: "SHANE", normalizedScore: 77 },
      ],
    },
  }),
}));
vi.mock("./usePlayV2History", () => ({ usePlayV2History: (...args: unknown[]) => mocked.history(...args) }));

function preview(sport: "football" | "ufc") {
  return render(<MemoryRouter><PlayV2Page sport={sport} /></MemoryRouter>);
}

beforeEach(() => {
  mocked.profile = { id: "11111111-1111-4111-8111-111111111111", displayName: "CODY", canControlPicks: true };
  mocked.status = "ready";
  mocked.openDialog.mockClear();
  mocked.runtime.mockClear();
  mocked.history.mockClear();
  mocked.board.mockClear();
  mocked.titles = 0;
  mocked.profiles.length = 0;
  mocked.challenges.length = 0;
  mocked.viewResults.mockClear();
});

describe("public Football/UFC Play 2.0 release", () => {
  it("preserves current weekly competition and shows compact official daily, score stats and live approved game routes", () => {
    mocked.runtime.mockReturnValue({
      projection: { gameType: "sports_feud", progressRevision: 4,
        officialAttempt: { normalizedScore: 80 }, publicState: {} },
      loading: false, error: null, refresh: vi.fn(),
    });
    mocked.history.mockReturnValue({
      performance: { count: 8, average: 81.25, best: 98, recent: [
        { day: "2026-10-09", gameType: "sports_feud", completedAt: "2026-10-09T12:00:00Z", normalizedScore: 80 },
      ], byGame: [], lastFiveAverage: null, previousFiveAverage: null },
      loading: false, error: null, refresh: vi.fn(),
    });
    preview("football");
    const hub = screen.getByTestId("play-v2-hub");
    expect(within(hub).queryByRole("region", { name: "Monthly NFL GM Challenge" })).not.toBeInTheDocument();
    expect(hub.querySelector('dialog a[href="/football/weekly-gm"]')).toHaveTextContent("Monthly NFL GM Challenge");
    expect(hub.querySelector('dialog a[href="/football/weekly-gm#monthly-standings"]')).toBeInTheDocument();
    expect(within(hub).getByRole("region", { name: "Weekly Challenge" })).toHaveTextContent("Sports Feud");
    expect(within(hub).queryByText("DAILY AVERAGE")).not.toBeInTheDocument();
    expect(within(hub).queryByText("81.3")).not.toBeInTheDocument();

    const casual = within(hub).getByRole("region", { name: "Casual Games" });
    expect(within(casual).getAllByRole("button")).toHaveLength(12);
    expect(within(hub).getByRole("button", { name: /wheel of football/i })).toBeInTheDocument();
    expect(within(hub).queryByRole("button", { name: /the gm · college/i })).not.toBeInTheDocument();
    expect(within(hub).queryByTestId("classic-center")).not.toBeInTheDocument();
    expect(within(hub).queryByText(/LAST 1 RESULTS/)).not.toBeInTheDocument();
    expect(within(hub).queryByText(/CLASSIC PLAY/)).not.toBeInTheDocument();
    expect(within(hub).getByRole("button", { name: /who am i/i })).toBeInTheDocument();
    expect(within(hub).getByRole("button", { name: /higher or lower/i })).toBeInTheDocument();
    expect(within(hub).queryByRole("region", { name: "Your Matchups" })).not.toBeInTheDocument();
    fireEvent.click(within(hub).getByRole("button", { name: /^standings/i }));
    const result = within(hub).getByRole("button", { name: /View SHANE.s official challenge result/i });
    expect(result).toHaveTextContent("77/100");
    fireEvent.click(result);
    expect(screen.getByRole("dialog", {name: "SHANE official Daily result"})).toBeInTheDocument();
    expect(within(hub).queryByText("DAILY WINS")).not.toBeInTheDocument();
  });

  it("explains the December transition even after a completed challenge", () => {
    mocked.runtime.mockReturnValue({
      projection: { centralDay: "2026-12-03", scheduleVersion: "football-daily-v22-higher-lower-oct27", gameType: "sports_feud",
        progressRevision: 4, officialAttempt: { normalizedScore: 80 }, publicState: {} },
      loading: false, error: null, refresh: vi.fn(),
    });
    preview("football");
    expect(screen.getByRole("region", { name: "Weekly Challenge" })).toHaveTextContent("Play through Sunday · new challenge Monday, Dec 7");
    expect(screen.getByRole("button", {name: /view result/i})).toBeInTheDocument();
  });

  it("opens the UFC-specific Higher or Lower Official Daily rather than the NBA route", () => {
    mocked.runtime.mockReturnValue({
      projection: {
        centralDay: "2026-11-02", gameType: "higher_lower", progressRevision: 0,
        officialAttempt: null, publicState: {},
      },
      loading: false, error: null, refresh: vi.fn(),
    });
    mocked.history.mockReturnValue({
      performance: { count: 0, average: 0, best: 0, recent: [], byGame: [] },
      loading: false, error: null, refresh: vi.fn(),
    });
    function CurrentRoute() {
      const location = useLocation();
      return <output data-testid="current-ufc-daily-route">{location.pathname + location.search}</output>;
    }
    render(<MemoryRouter><PlayV2Page sport="ufc" /><CurrentRoute /></MemoryRouter>);
    const daily = screen.getByRole("region", { name: "Weekly Challenge" });
    expect(daily).toHaveTextContent("Higher or Lower");
    fireEvent.click(within(daily).getByRole("button", { name: /play current game/i }));
    expect(screen.getByTestId("current-ufc-daily-route")).toHaveTextContent("/play/higher-lower?mode=daily");
  });

  it("shows the two-round Daily average on Play even if the projection score holds the last game", () => {
    mocked.runtime.mockReturnValue({
      projection: {
        available: true,
        centralDay: "2026-10-13", gameType: "find_leader", progressRevision: 14,
        officialAttempt: { normalizedScore: 100, publicResult: {} },
        publicState: {
          format_version: "daily-two-game-average-v1", complete: true,
          round_index: 1, round_scores: [10, 100], score: 55,
        },
      },
      loading: false, error: null, refresh: vi.fn(),
    });
    mocked.history.mockReturnValue({
      performance: { count: 1, average: 55, best: 55, recent: [], byGame: [] },
      loading: false, error: null, refresh: vi.fn(),
    });
    const view = preview("football");
    const daily = within(view.container).getByRole("region", { name: "Weekly Challenge" });
    expect(daily.querySelector(".play-v2__daily-score")).toHaveTextContent("55/100");
    expect(daily.querySelector(".play-v2__daily-score")).not.toHaveTextContent("100/100");
  });

  it("matches Home's October 10 Red River treatment on Football Play without changing the Daily result", () => {
    mocked.runtime.mockReturnValue({
      projection: { centralDay: "2026-10-10", gameType: "millionaire", progressRevision: 9,
        officialAttempt: { normalizedScore: 83 }, publicState: {} },
      loading: false, error: null, refresh: vi.fn(),
    });
    mocked.history.mockReturnValue({
      performance: { count: 41, average: 76.9, best: 100, recent: [] },
      loading: false, error: null, refresh: vi.fn(),
    });
    const view = preview("football");
    const daily = within(view.container).getByRole("region", { name: "Weekly Challenge" });
    expect(daily).toHaveAttribute("data-special-daily", "red-river");
    expect(daily).toHaveStyle({ "--special-daily-primary": "#BF5700" });
    expect(within(daily).getByLabelText("RED RIVER EDITION: TEXAS vs OKLAHOMA")).toBeInTheDocument();
    expect(within(daily).getByRole("link", { name: /watch the red river rivalry video/i }))
      .toHaveAttribute("href", "https://www.youtube.com/shorts/W4f0b2CwUGM");
    expect(within(daily).getByRole("button", { name: /Who Wants to Be a Millionaire/i })).toBeInTheDocument();
    expect(daily).toHaveTextContent("83");
    expect(within(daily).getByRole("button", { name: /view result/i })).toBeInTheDocument();
    expect(within(daily).getByRole("button", { name: /^standings/i })).toBeInTheDocument();
  });

  it.each([
    ["2026-10-26", "RIVALRY GAME EDITION: COWBOYS @ EAGLES", "#041E42", "#004C54", "millionaire"],
    ["2026-11-27", "LONE STAR SHOWDOWN: TEXAS @ TEXAS A&M", "#BF5700", "#500000", "sports_feud"],
    ["2026-12-07", "COWBOYS GAME DAY: COWBOYS @ SEAHAWKS", "#041E42", "#69BE28", "bar_trivia"],
  ])("features %s on Football Play with its own two-team colors, not Red River", (day, label, primary, opponent, gameType) => {
    mocked.runtime.mockReturnValue({
      projection: { centralDay: day, gameType, progressRevision: 0,
        officialAttempt: null, publicState: {} },
      loading: false, error: null, refresh: vi.fn(),
    });
    mocked.history.mockReturnValue({
      performance: { count: 1, average: 80, best: 80, recent: [] },
      loading: false, error: null, refresh: vi.fn(),
    });
    const view = preview("football");
    const daily = within(view.container).getByRole("region", { name: "Weekly Challenge" });
    expect(daily).toHaveAttribute("data-special-daily", "team");
    expect(daily).toHaveStyle({
      "--special-daily-primary": primary,
      "--special-daily-opponent": opponent,
    });
    expect(within(daily).getByLabelText(label)).toBeInTheDocument();
    expect(within(daily).queryByText("RED RIVER EDITION")).not.toBeInTheDocument();
    expect(within(daily).queryByRole("link", { name: /rivalry video/i })).not.toBeInTheDocument();
    expect(within(daily).getByRole("button", { name: /play current game/i })).toBeInTheDocument();
  });

  it("does not carry Red River styling into UFC or another Football day", () => {
    mocked.runtime.mockReturnValue({
      projection: { centralDay: "2026-10-10", gameType: "sports_feud", progressRevision: 0,
        officialAttempt: null, publicState: {} },
      loading: false, error: null, refresh: vi.fn(),
    });
    mocked.history.mockReturnValue({
      performance: { count: 1, average: 80, best: 80, recent: [] },
      loading: false, error: null, refresh: vi.fn(),
    });
    const ufc = preview("ufc");
    const ufcDaily = within(ufc.container).getByRole("region", { name: "Weekly Challenge" });
    expect(ufcDaily).not.toHaveAttribute("data-special-daily");
    expect(within(ufcDaily).queryByText("RED RIVER EDITION")).not.toBeInTheDocument();
    ufc.unmount();
    mocked.runtime.mockReturnValue({
      projection: { centralDay: "2026-10-11", gameType: "sports_feud", progressRevision: 0,
        officialAttempt: null, publicState: {} },
      loading: false, error: null, refresh: vi.fn(),
    });
    const nextDay = preview("football");
    const nextDaily = within(nextDay.container).getByRole("region", { name: "Weekly Challenge" });
    expect(nextDaily).not.toHaveAttribute("data-special-daily");
    expect(within(nextDaily).queryByRole("link", { name: /watch the red river rivalry video/i })).not.toBeInTheDocument();
  });

  it("shows an actionable published Football Daily instead of a false load error when Weekly Auction bids are required", () => {
    mocked.runtime.mockReturnValue({
      projection: null,
      loading: false,
      error: new TodayChallengeRepositoryError(
        "WEEKLY_AUCTION_REQUIRED",
        "Submit today's Weekly Auction bids before starting Football Daily.",
        { central_day: "2026-10-11", schedule_version: "football-daily-v20-resume-v18-oct3", game_type: "find_leader" },
      ),
      refresh: vi.fn(),
    });
    mocked.history.mockReturnValue({
      performance: { count: 0, average: null, recent: [] },
      loading: false, error: null, refresh: vi.fn(),
    });
    const view = preview("football");
    const daily = within(view.container).getByRole("region", { name: "Weekly Challenge" });
    expect(daily).toHaveTextContent("Find the Leader");
    expect(daily).toHaveTextContent("WEEKLY FIRST");
    expect(daily).toHaveTextContent("The Football challenge is published and ready.");
    expect(daily).toHaveTextContent("Submit your Weekly Auction bids first");
    expect(daily.querySelector('[data-daily-gate="weekly-auction"]')).toBeInTheDocument();
    expect(within(daily).queryByText(/unavailable|did not load/i)).not.toBeInTheDocument();
    const cta = within(daily).getByRole("button", { name: /complete weekly bids/i });
    expect(cta).toBeInTheDocument();
    fireEvent.click(cta);
  });

  it("does not disguise a genuine Daily runtime failure as a Weekly Auction gate", () => {
    const refresh = vi.fn();
    mocked.runtime.mockReturnValue({
      projection: null, loading: false,
      error: new TodayChallengeRepositoryError("DAILY_RUNTIME_FAILED", "Daily backend unavailable."),
      refresh,
    });
    mocked.history.mockReturnValue({
      performance: { count: 0, average: null, recent: [] },
      loading: false, error: null, refresh: vi.fn(),
    });
    const view = preview("football");
    const daily = within(view.container).getByRole("region", { name: "Weekly Challenge" });
    expect(daily).toHaveTextContent("Daily backend unavailable.");
    expect(within(daily).queryByRole("button", { name: /complete weekly bids/i })).not.toBeInTheDocument();
    fireEvent.click(within(daily).getByRole("button", { name: /try again/i }));
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("keeps all UFC games accessible without a monthly section", () => {
    mocked.runtime.mockReturnValue({
      projection: { gameType: "who_am_i", progressRevision: 0, officialAttempt: null, publicState: {} },
      loading: false, error: null, refresh: vi.fn(),
    });
    mocked.history.mockReturnValue({ performance: { count: 0, average: null, recent: [] },
      loading: false, error: null, refresh: vi.fn() });
    preview("ufc");
    expect(screen.queryByRole("region", { name: "Monthly NFL GM Challenge" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Your Play Performance" })).not.toBeInTheDocument();

    const casual = screen.getByRole("region", { name: "Casual Games" });
    expect(within(casual).getAllByRole("button")).toHaveLength(12);
    expect(within(casual).getByRole("button", { name: /wheel of ufc/i })).toBeInTheDocument();
  });
  it("keeps the new matchup list as the only manager and uses real member photos", () => {
    mocked.runtime.mockReturnValue({
      projection: { gameType: "who_am_i", centralDay: "2026-10-09",
        progressRevision: 0, officialAttempt: null, publicState: {} },
      loading: false, error: null, refresh: vi.fn(),
    });
    mocked.history.mockReturnValue({ performance: { count: 0, average: null, recent: [] },
      loading: false, error: null, refresh: vi.fn() });
    mocked.profiles.push({ id: "22222222-2222-4222-8222-222222222222", displayName: "TYLER",
      initials: "T", avatarPhotoData: "data:image/png;base64,photo" });
    mocked.challenges.push({
      code: "GMTEST", gameId: "gm-football", gameTitle: "The GM", gameVersion: "football-gm-v1",
      creatorId: "11111111-1111-4111-8111-111111111111",
      recipientId: "22222222-2222-4222-8222-222222222222",
      createdAt: "2026-10-09T12:00:00Z", openedAt: null, completedAt: null, declinedAt: null,
      responderResult: null, hiddenFor: [], playUrl: "/football/gm?challenge=GMTEST",
    });
    preview("football");
    const region = screen.getByRole("region", { name: "Your Matchups" });
    expect(region.querySelector(".member-mini-avatar img")).toHaveAttribute("src", "data:image/png;base64,photo");
    expect(region).toHaveTextContent("Waiting");
    expect(region.compareDocumentPosition(screen.getByRole("region", { name: "Casual Games" }))
      & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(within(region).getByRole("button", { name: /view all/i }));
    expect(region).toHaveTextContent("1 total · 1 active");
    expect(screen.queryByTestId("classic-center")).not.toBeInTheDocument();
    expect(screen.queryByText("CHALLENGE CENTER")).not.toBeInTheDocument();
    expect(within(region).getByRole("button", { name: /refresh/i })).toBeInTheDocument();
  });


  it("offers the exact same Football and UFC experience to non-owner members", () => {
    mocked.profile = { id: "11111111-1111-4111-8111-111111111111",
      displayName: "SHANE", canControlPicks: false };
    mocked.runtime.mockReturnValue({
      projection: { gameType: "sports_feud", progressRevision: 0, officialAttempt: null, publicState: {} },
      loading: false, error: null, refresh: vi.fn(),
    });
    mocked.history.mockReturnValue({
      performance: { count: 1, average: 84, best: 84, recent: [], byGame: [] },
      loading: false, error: null, refresh: vi.fn(),
    });
    preview("football");
    const hub = screen.getByTestId("play-v2-hub");
    expect(within(hub).queryByText("DAILY AVERAGE")).not.toBeInTheDocument();
    expect(within(hub).queryByText("84.0")).not.toBeInTheDocument();
    expect(within(hub).queryByRole("region", { name: "Your Matchups" })).not.toBeInTheDocument();
    expect(hub.querySelectorAll(".play-casual__grid button")).toHaveLength(12);
    expect(within(hub).queryByText(/College/)).not.toBeInTheDocument();

  });

  it("shows signed-out visitors the public Casual library without leaking member-specific data", () => {
    mocked.profile = null;
    mocked.status = "signed-out";
    preview("ufc");
    const hub = screen.getByTestId("play-v2-hub");
    expect(within(hub).getByRole("region", { name: "Casual Games" })).toBeInTheDocument();
    expect(hub.querySelectorAll(".play-casual__grid button")).toHaveLength(12);
    expect(within(hub).getByText(/Sign in to save your challenge progress/)).toBeInTheDocument();
    expect(within(hub).queryByRole("region", { name: "Your Play Performance" })).not.toBeInTheDocument();
    expect(within(hub).queryByRole("region", { name: "Your Matchups" })).not.toBeInTheDocument();
    fireEvent.click(within(hub).getByRole("button", { name: /sign in or join/i }));
    expect(mocked.openDialog).toHaveBeenCalledTimes(1);
    expect(mocked.runtime).not.toHaveBeenCalled();
    expect(mocked.history).not.toHaveBeenCalled();
  });

  it("keeps Football games accessible during guest profile loading and hides paused College GM", () => {
    mocked.profile = null;
    mocked.status = "loading";
    preview("football");
    const hub = screen.getByTestId("play-v2-hub");
    expect(within(hub).getByText("Loading your HQ profile…")).toBeInTheDocument();
    expect(hub.querySelectorAll(".play-casual__grid button")).toHaveLength(12);
    expect(within(hub).queryByText(/The GM · College/)).not.toBeInTheDocument();
  });

});

describe("HQ Native weekly Play", () => {
  const projection = {
    id: "current", centralDay: "2026-12-28", scheduleVersion: "football-weekly-v2",
    gameType: "who_am_i", publicState: { subject: "Hidden player" }, officialAttempt: null,
  };

  function Address() {
    const location = useLocation();
    return <output data-testid="destination">{location.pathname + location.search}</output>;
  }

  it.each(["football", "ufc", "nba"] as const)("opens every authorized %s Casual destination from its emblem", sport => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-16T19:00:00Z"));
    try {
      mocked.runtime.mockReturnValue({ projection });
      render(<MemoryRouter>
        {sport === "nba" ? <NbaPlayPage /> : <PlayV2Page sport={sport} />}
        <Address />
      </MemoryRouter>);
      const destinations = sport === "nba"
        ? Object.fromEntries(["gm", "sports-feud", "average-fan", "millionaire", "bar-trivia",
          "who-am-i", "higher-lower", "wavelength", "hit-the-number", "find-leader"].map(key => [
          key === "gm" ? "gm-nba" : key, "/nba/" + (key === "find-leader" ? "find-the-leader" : key),
        ]))
        : Object.fromEntries(playLandingGameIds(sport).map(key => [key, playLandingDestination(sport, key)]));
      const casual = screen.getByRole("region", { name: "Casual Games" });
      const buttons = within(casual).getAllByRole("button");
      expect(buttons).toHaveLength(Object.keys(destinations).length);
      for (const button of buttons) {
        const id = button.dataset.game!;
        expect(button).toHaveAccessibleName();
        expect(button.querySelector("img")).toHaveAttribute("src");
        if (id === "gm-football") {
          expect(casual.querySelector("dialog a:last-child")).toHaveAttribute("href", destinations[id]);
        } else {
          fireEvent.click(button);
          expect(screen.getByTestId("destination").textContent).toBe(destinations[id]);
        }
      }
    } finally {
      vi.useRealTimers();
    }
  });

  it("uses the published version across years and keeps the mystery and unearned standings private", () => {
    mocked.runtime.mockReturnValue({ projection });
    preview("football");
    const cover = screen.getByRole("button", { name: /play challenge.*who am i/i });
    expect(cover).toHaveAccessibleDescription("Dec 28–Jan 3");
    expect(cover).toHaveAttribute("data-art", "who_am_i");
    expect(document.body.innerHTML).not.toContain("Hidden player");
    const weekly = screen.getByRole("region", { name: "Weekly Challenge" });
    expect(weekly).not.toHaveTextContent(/standings|80\/100|#1 so far/i);
  });

  it.each([0, 2])("keeps rank one provisional and credits only the server's %i confirmed titles", titles => {
    mocked.titles = titles;
    mocked.runtime.mockReturnValue({ projection: { ...projection, officialAttempt: { normalizedScore: 80 } } });
    const history = ["2026-12-28", "2026-12-21"].map(day => ({
      day, scheduleVersion: projection.scheduleVersion, gameType: "who_am_i", normalizedScore: 80,
    }));
    mocked.history.mockReturnValue({ rows: history });
    mocked.board.mockReturnValue({ data: { unlocked: false, entries: [{ displayName: "Private opponent" }] } });
    preview("football");
    expect(screen.getByRole("button", { name: /view result/i })).toHaveAccessibleDescription(/80\/100.*#1 so far/);
    expect(screen.getByText(/Provisional/)).toBeVisible();
    expect(screen.queryByText(/champion/i)).toBeNull();
    fireEvent.click(screen.getByRole("link", { name: /my record/i }));
    const record = screen.getByRole("region", { name: "Weekly record" });
    expect(record).toHaveTextContent(titles + " weekly titles");
    expect(Boolean(within(record).queryByText("Weekly champion"))).toBe(titles > 0);
    expect(mocked.board).not.toHaveBeenCalled();
    fireEvent.click(within(record).getByRole("button", { name: /Dec 21/ }));
    expect(mocked.board).toHaveBeenCalledWith(mocked.profile!.id, "football", "2026-12-21", projection.scheduleVersion);
    expect(record).toHaveTextContent("Standings unavailable");
    expect(record).not.toHaveTextContent("Private opponent");
    fireEvent.click(screen.getByRole("link", { name: /back to play/i }));
    expect(screen.getByRole("region", { name: "Casual Games" })).toBeVisible();
  });
});
