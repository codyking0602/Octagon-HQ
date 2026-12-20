import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PickEvent, PickHistory, PickSummary } from "../picks/picksModel";
import type { PlayChallenge } from "../challenges/challengeModel";
import { parsePublishedFootballWeek } from "./footballWeeklyPublication";
import { footballTeamSchoolMetadata } from "../back-room/footballTeamSchoolMetadata";
import { FootballHq, featuredGameForBreakdown, featuredFootballGamesForEvent, footballHqTeamPresentationFor, playerSpotlightSecondaryColor, footballSpotlightKindAt, footballOutstandingChallengeCount } from "./FootballHq";
import type { FootballPlayerSpotlight } from "./footballPlayerSpotlightSchedule";

const homeEditorialFixture = vi.hoisted(() => ({
  published: null as import("./footballWeeklyPublication").PublishedFootballWeek | null,
  snapshot: undefined as import("../picks/cfbPostseasonRepository").PostseasonSnapshot | undefined,
}));
vi.mock("./SeasonalFootballCompetitions", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./SeasonalFootballCompetitions")>();
  return { ...actual, useSeasonalFootballSnapshot: () => homeEditorialFixture.snapshot };
});

// These legacy presentation tests intentionally exercise the static fallback
// when no published weekly editorial is available.
vi.mock("./footballWeeklyPublication", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./footballWeeklyPublication")>();
  return { ...actual, usePublishedFootballWeek: () => homeEditorialFixture.published };
});

afterEach(() => {
  homeEditorialFixture.published = null;
  homeEditorialFixture.snapshot = undefined;
  cleanup();
  vi.useRealTimers();
});

const event: PickEvent = {
  eventId: "football-picks-2026-09-22",
  sport: "football",
  league: "mixed",
  eventKind: "slate",
  name: "Football Picks · Week of Sep 22",
  subtitle: "College + NFL",
  venue: "Multiple venues",
  location: "Nationwide",
  startsAt: "2026-09-26T23:30:00Z",
  locksAt: "2026-09-26T23:30:00Z",
  season: 2026,
  status: "upcoming",
  bouts: [
    {
      boutId: "stale-first-college-game",
      position: 1,
      weightClass: "COLLEGE-FOOTBALL ATS",
      redFighterSlug: "stanford-cardinal",
      redFighterName: "Stanford Cardinal",
      blueFighterSlug: "miami-hurricanes",
      blueFighterName: "Miami Hurricanes",
      homeTeamSlug: "stanford-cardinal",
      awayTeamSlug: "miami-hurricanes",
      homeTeamLogoUrl: "https://example.com/stanford.png",
      awayTeamLogoUrl: "https://example.com/miami.png",
      redAmericanOdds: null,
      blueAmericanOdds: null,
      winnerFighterSlug: null,
      includedInPicks: true,
      locksAt: "2026-09-12T16:00:00Z",
    },
    {
      boutId: "football-college-football-alabama-mississippi-state",
      position: 9,
      weightClass: "COLLEGE-FOOTBALL ATS",
      redFighterSlug: "mississippi-state-bulldogs",
      redFighterName: "Mississippi State Bulldogs",
      blueFighterSlug: "alabama-crimson-tide",
      blueFighterName: "Alabama Crimson Tide",
      homeTeamSlug: "mississippi-state-bulldogs",
      awayTeamSlug: "alabama-crimson-tide",
      homeTeamLogoUrl: "https://example.com/mississippi-state.png",
      awayTeamLogoUrl: "https://example.com/alabama.png",
      redAmericanOdds: null,
      blueAmericanOdds: null,
      winnerFighterSlug: null,
      includedInPicks: true,
      locksAt: "2026-10-03T16:00:00Z",
    },
    {
      boutId: "football-nfl-chiefs-raiders",
      position: 23,
      weightClass: "NFL ATS",
      redFighterSlug: "las-vegas-raiders",
      redFighterName: "Las Vegas Raiders",
      blueFighterSlug: "kansas-city-chiefs",
      blueFighterName: "Kansas City Chiefs",
      homeTeamSlug: "las-vegas-raiders",
      awayTeamSlug: "kansas-city-chiefs",
      homeTeamLogoUrl: "https://example.com/raiders.png",
      awayTeamLogoUrl: "https://example.com/chiefs.png",
      redAmericanOdds: null,
      blueAmericanOdds: null,
      winnerFighterSlug: null,
      includedInPicks: true,
      locksAt: "2026-10-04T20:25:00Z",
    },
  ],
};

const history: PickHistory = {
  season: 2026,
  summary: {
    correct: 8,
    incorrect: 4,
    missing: 0,
    excluded: 0,
    basePoints: 8,
    lockBonus: 2,
    totalPoints: 10,
    eventsEntered: 1,
  },
  seasonStandings: [
    {
      rank: 1,
      profileId: "other",
      displayName: "OTHER",
      isCurrentUser: false,
      correct: 10,
      incorrect: 2,
      missing: 0,
      excluded: 0,
      basePoints: 10,
      lockBonus: 2,
      totalPoints: 12,
      eventsEntered: 1,
    },
    {
      rank: 2,
      profileId: "me",
      displayName: "ME",
      isCurrentUser: true,
      correct: 8,
      incorrect: 4,
      missing: 0,
      excluded: 0,
      basePoints: 8,
      lockBonus: 2,
      totalPoints: 10,
      eventsEntered: 1,
    },
  ],
  events: [],
};

const summary: PickSummary = {
  correct: 8,
  incorrect: 4,
  pending: 0,
  eventsEntered: 1,
  basePoints: 8,
  lockBonus: 2,
  totalPoints: 10,
};

describe("weekly owner-selected Games of the Week", () => {
  it("binds both published CFB and NFL feature IDs to the real slate, never another game", () => {
    const paragraph = "A verified tactical summary of this week's featured matchup.";
    const makeSport = (kind: "cfb" | "nfl") => ({
      week_of: "2026-10-20",
      release_at: "2026-10-20T13:00:00Z",
      spotlight: {
        name: kind === "cfb" ? "Bear Bachmeier" : "Caleb Williams",
        team: kind === "cfb" ? "BYU" : "Chicago Bears", position: "QB",
        stats: [1,2,3,4].map(n => ({ value: String(n), label: "STAT " + n })),
        result: "W", measurements: "6ft", team_color: "#112233",
        highlight_url: "https://youtu.be/verified",
        photo_source: "https://a.espncdn.com/i/headshots/nfl/players/full/4431611.png",
        photo_kind: "portrait" as const,
        photo_asset_path: "/assets/football/weekly/2026-10-20/" + kind + "/spotlight.webp",
      },
      game: {
        away_team: kind === "cfb" ? "Ole Miss" : "New England Patriots",
        home_team: kind === "cfb" ? "Texas" : "Chicago Bears",
        kickoff_at: kind === "cfb" ? "2026-10-24T23:30:00Z" : "2026-10-23T00:15:00Z",
        header_asset_path: "/assets/football/weekly/2026-10-20/" + kind + "/game-header.webp",
        header_photo_sources: ["https://seatgeekimages.com/matchup/current/1/2/600x600.jpg"],
      },
      breakdown: {
        setup: [paragraph, paragraph],
        things: [1,2,3].map(i => ({ title: "Battle " + i, body: paragraph, edge: "EVEN" })),
        paths_to_win: ["A","B"].map(team => ({ team, body: paragraph })),
        players_to_watch: ["A","B"].map(team => ({
          team, players: [1,2,3].map(i => ({ name: "Player " + i, position: "QB", body: paragraph })),
        })),
        unit_edges: [1,2].map(i => ({ title: "Unit " + i, body: paragraph, edge: "EVEN" })),
      },
    });
    const published = { cfb: makeSport("cfb"), nfl: makeSport("nfl") };
    const actual = { ...event, bouts: [
      { ...event.bouts[0]!, boutId: "nfl-week7-patriots-bears", weightClass: "NFL ATS",
        redFighterName: "Chicago Bears", redFighterSlug: "chicago-bears",
        blueFighterName: "New England Patriots", blueFighterSlug: "new-england-patriots",
        homeTeamSlug: "chicago-bears", awayTeamSlug: "new-england-patriots", locksAt: "2026-10-23T00:15:00Z" },
      { ...event.bouts[1]!, boutId: "cfb-ole-miss-at-texas", weightClass: "COLLEGE-FOOTBALL ATS",
        redFighterName: "Texas Longhorns", redFighterSlug: "texas-longhorns",
        blueFighterName: "Ole Miss Rebels", blueFighterSlug: "ole-miss-rebels",
        homeTeamSlug: "texas-longhorns", awayTeamSlug: "ole-miss-rebels", locksAt: "2026-10-24T23:30:00Z" },
    ] };
    const parsed = parsePublishedFootballWeek(published);
    expect(featuredGameForBreakdown(actual, "weekly-2026-10-20-cfb", parsed)?.boutId).toBe("cfb-ole-miss-at-texas");
    expect(featuredGameForBreakdown(actual, "2026-patriots-bears-week7", parsed)?.boutId).toBe("nfl-week7-patriots-bears");
    expect(featuredGameForBreakdown(actual, "weekly-2026-10-20-nfl", null)).toBeNull();

    // Even an otherwise valid authored contest must not add a third row to
    // the owner-selected weekly CFB + NFL slots.
    const extra = { ...event.bouts[2]!, boutId: "extra-authored-nfl" };
    const withExtra = { ...actual, bouts: [...actual.bouts, extra] };
    expect(featuredFootballGamesForEvent(withExtra, parsed).map(({ game }) => game.boutId))
      .toEqual(["cfb-ole-miss-at-texas", "nfl-week7-patriots-bears"]);
    // Independent release: never fill the missing NFL slot with archive content.
    expect(featuredFootballGamesForEvent(withExtra, { ...parsed, nfl: null }).map(({ game }) => game.boutId))
      .toEqual(["cfb-ole-miss-at-texas"]);

    const rematch = {
      ...event.bouts[2]!, boutId: "nov29-seahawks-49ers",
      redFighterSlug: "san-francisco-49ers", redFighterName: "San Francisco 49ers",
      blueFighterSlug: "seattle-seahawks", blueFighterName: "Seattle Seahawks",
      homeTeamSlug: "san-francisco-49ers", awayTeamSlug: "seattle-seahawks", locksAt: "2026-11-29T21:25:00Z",
    };
    const nov = parsePublishedFootballWeek({
      cfb: { ...makeSport("cfb"), week_of: "2026-11-24", release_at: "2026-11-24T12:00:00Z",
        game: { away_team: "Texas", home_team: "Texas A&M", kickoff_at: "2026-11-28T00:30:00Z" },
        spotlight: { ...makeSport("cfb").spotlight, photo_asset_path: "/assets/football/weekly/2026-11-24/cfb/spotlight.webp" } },
      nfl: { ...makeSport("nfl"), week_of: "2026-11-24", release_at: "2026-11-24T12:00:00Z",
        game: { away_team: "Kansas City Chiefs", home_team: "Buffalo Bills", kickoff_at: "2026-11-27T01:20:00Z" },
        spotlight: { ...makeSport("nfl").spotlight, photo_asset_path: "/assets/football/weekly/2026-11-24/nfl/spotlight.webp" } },
    });
    const slate = { ...event, bouts: [
      { ...actual.bouts[1]!, boutId: "texas-am", redFighterSlug: "texas-am-aggies", redFighterName: "Texas A&M Aggies",
        blueFighterSlug: "texas-longhorns", blueFighterName: "Texas Longhorns",
        homeTeamSlug: "texas-am-aggies", awayTeamSlug: "texas-longhorns", locksAt: "2026-11-28T00:30:00Z" },
      { ...actual.bouts[0]!, boutId: "chiefs-bills", redFighterSlug: "buffalo-bills", redFighterName: "Buffalo Bills",
        blueFighterSlug: "kansas-city-chiefs", blueFighterName: "Kansas City Chiefs",
        homeTeamSlug: "buffalo-bills", awayTeamSlug: "kansas-city-chiefs", locksAt: "2026-11-27T01:20:00Z" },
      rematch,
    ] };
    expect(featuredFootballGamesForEvent(slate, nov).map(({ game }) => game.boutId))
      .toEqual(["texas-am", "chiefs-bills"]);
    expect(featuredGameForBreakdown(slate, "2026-49ers-seahawks", nov)).toBeNull();

    // Production-shaped Dec 15 editorial: CFB is only in the CFP feed, not
    // the NFL weekly slate. Both cards must appear and show the canonical finals.
    homeEditorialFixture.published = parsePublishedFootballWeek({
      cfb: { ...makeSport("cfb"), week_of: "2026-12-15", release_at: "2026-12-15T12:00:00Z",
        game: { away_team: "Indiana", home_team: "BYU", kickoff_at: "2026-12-19T01:00:00Z" },
        spotlight: { ...makeSport("cfb").spotlight, photo_asset_path: "/assets/football/weekly/2026-12-15/cfb/spotlight.webp" } },
      nfl: { ...makeSport("nfl"), week_of: "2026-12-15", release_at: "2026-12-15T12:00:00Z",
        game: { away_team: "Chicago Bears", home_team: "Buffalo Bills", kickoff_at: "2026-12-20T01:20:00Z" },
        spotlight: { ...makeSport("nfl").spotlight, photo_asset_path: "/assets/football/weekly/2026-12-15/nfl/spotlight.webp" } },
    });
    homeEditorialFixture.snapshot = { server_now: "2026-12-20T14:00:00Z", picks: {}, standings: [], games: [
      { id: "r2", contest: "cfp", position: 2, label: "First round", kickoff_at: "2026-12-19T01:00:00Z",
        team_a: "BYU Cougars", team_b: "Indiana Hoosiers", from_a: null, from_b: null,
        points: 1, winner: "BYU Cougars", winner_score: 31, loser_score: 21 },
    ] };
    const decSlate: PickEvent = { ...event, eventId: "football-picks-2026-12-15", startsAt: "2026-12-18T01:15:00Z", bouts: [
      { ...actual.bouts[0], boutId: "football-nfl-401873126", redFighterSlug: "buffalo-bills", redFighterName: "Buffalo Bills",
        blueFighterSlug: "chicago-bears", blueFighterName: "Chicago Bears", homeTeamSlug: "buffalo-bills", awayTeamSlug: "chicago-bears",
        locksAt: "2026-12-20T01:20:00Z", homeFinalScore: 34, awayFinalScore: 28, resultStatus: "red_win", winnerFighterSlug: "buffalo-bills" },
    ] };
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-20T14:00:00Z"));
    render(<MemoryRouter><FootballHq event={decSlate} selections={{}} history={history} summary={summary}
      compactPreview signedIn profileId="me" loading={false} error="" dailyChallenge={null} /></MemoryRouter>);
    const hq = screen.getByRole("region", {name: "Football HQ"});
    expect(hq.querySelector("[data-spotlight]")).toBeNull();
    expect(hq.querySelector(".hn-features")?.children).toHaveLength(2);
    expect(hq.querySelectorAll(".hn-game")).toHaveLength(2);
    const college = within(hq).getByRole("link", {name: /Open matchup breakdown for Indiana at BYU · FINAL · 21–31/});
    expect(college).toHaveAttribute("href", "/football/picks?competition=cfp&matchup=weekly-2026-12-15-cfb");
    expect(college.querySelector("[data-winner=true]")).toHaveTextContent("BYU");
    const nfl = within(hq).getByRole("link", {name: /Open matchup breakdown for Chicago Bears at Buffalo Bills · FINAL · 28–34/});
    expect(nfl).toHaveAttribute("href", "/football/picks?matchup=weekly-2026-12-15-nfl");
    expect(nfl.querySelector("[data-winner=true]")).toHaveTextContent("Bills");
  });
});

describe("Football HQ canonical primary/secondary Featured Games pills", () => {
  it.each([
    ["LSU", "#461D7C", "#FDD023", "#FFFFFF", false],
    ["Tennessee", "#FF8200", "#FFFFFF", "#101418", true],
    ["Minnesota Vikings", "#4F2683", "#FFC62F", "#FFFFFF", false],
    ["San Francisco 49ers", "#AA0000", "#B3995D", "#FFFFFF", false],
    ["Buffalo Bills", "#00338D", "#C60C30", "#FFFFFF", false],
    ["Detroit Lions", "#0076B6", "#A5ACAF", "#FFFFFF", false],
    ["New York Giants", "#0B2265", "#A71930", "#FFFFFF", false],
    ["Pittsburgh Steelers", "#101820", "#FFB612", "#FFFFFF", false],
    ["Cincinnati Bengals", "#FB4F14", "#171717", "#101418", false],
    ["New Orleans Saints", "#101820", "#D3BC8D", "#FFFFFF", false],
    ["Kansas City Chiefs", "#E31837", "#FFB81C", "#FFFFFF", false],
    ["Las Vegas Raiders", "#000000", "#A5ACAF", "#FFFFFF", false],
    ["Ole Miss", "#BA0C2F", "#14213D", "#FFFFFF", false],
    ["Oregon", "#044520", "#FEE123", "#FFFFFF", false],
    ["USC", "#990000", "#FFC72C", "#FFFFFF", false],
    ["Texas", "#BF5700", "#FFFFFF", "#FFFFFF", false],
    ["Alabama", "#9E1B32", "#FFFFFF", "#FFFFFF", false],
  ] as const)("uses %s's primary as the background and secondary as the stripe", (
    team, color, secondaryColor, foregroundColor, logoInset,
  ) => {
    expect(footballHqTeamPresentationFor(team)).toMatchObject({
      color, secondaryColor, foregroundColor, logoInset,
    });
  });

  it("uses the canonical color order for every listed NFL and CFB team in future GOTWs", () => {
    expect(footballTeamSchoolMetadata.length).toBeGreaterThan(90);
    for (const team of footballTeamSchoolMetadata) {
      const result = footballHqTeamPresentationFor(team.name);
      expect(result.color, team.name).toMatch(/^#[A-Fa-f0-9]{6}$/);
      expect(result.secondaryColor, team.name).toMatch(/^#[A-Fa-f0-9]{6}$/);
      expect(result.color, team.name).not.toBe(result.secondaryColor);
    }
  });

  it("preserves white silhouette exceptions and the scoped Power T inset", () => {
    expect(footballHqTeamPresentationFor("Alabama").logoTreatment).toBe("white");
    expect(footballHqTeamPresentationFor("Mississippi State").logoTreatment).toBe("white");
    expect(footballHqTeamPresentationFor("Texas").logoTreatment).toBe("white");
    expect(footballHqTeamPresentationFor("Tennessee Volunteers").logoInset).toBe(true);
    expect(footballHqTeamPresentationFor("Tennessee Titans").logoInset).toBe(false);
    expect(footballHqTeamPresentationFor("LSU").logoTreatment).toBe("full-color");
  });
});

describe("canonical Football Spotlight dual-color identity", () => {
  const spotlight = (team: string, teamColor: string) => ({ team, teamColor }) as FootballPlayerSpotlight;
  it("uses Giants red and Steelers gold as secondary hues for blue and black primaries", () => {
    expect(playerSpotlightSecondaryColor(spotlight("New York Giants", "#0B2265"))).toBe("#A71930");
    expect(playerSpotlightSecondaryColor(spotlight("Pittsburgh Steelers", "#101820"))).toBe("#FFB612");
  });
  it("recognizes white as Texas and Alabama's true second color, and LSU's purple", () => {
    expect(playerSpotlightSecondaryColor(spotlight("Texas", "#BF5700"))).toBe("#FFFFFF");
    expect(playerSpotlightSecondaryColor(spotlight("Alabama", "#9E1B32"))).toBe("#FFFFFF");
    expect(playerSpotlightSecondaryColor(spotlight("LSU", "#FDD023"))).toBe("#461D7C");
  });
});

describe("owner Football challenge notification count", () => {
  const received: PlayChallenge = {
    code: "ABCD1234", gameId: "who-am-i", gameVersion: "football-who-am-i-v1",
    gameTitle: "Who Am I?", summary: "", creatorId: "friend", recipientId: "owner",
    playUrl: "/football/who-am-i", setup: null, creatorResult: null,
    responderResult: null, createdAt: "2026-10-22T00:00:00Z", openedAt: null,
    completedAt: null, declinedAt: null, expiresAt: "2026-11-22T00:00:00Z",
    hiddenFor: [],
  };
  const at = new Date("2026-10-23T12:00:00Z").getTime();

  it("counts only pending received Football challenges, including opened but unfinished", () => {
    const incoming = { ...received, code: "BBBB2222", openedAt: "2026-10-23T01:00:00Z" };
    expect(footballOutstandingChallengeCount([
      received, incoming,
      { ...received, code: "CCCC3333", creatorId: "owner", recipientId: "friend" },
      { ...received, code: "DDDD4444", gameVersion: "ufc-who-am-i", playUrl: "/play/who-am-i" },
      { ...received, code: "EEEE5555", responderResult: 80, completedAt: "2026-10-23T02:00:00Z" },
      { ...received, code: "FFFF6666", declinedAt: "2026-10-23T02:00:00Z" },
      { ...received, code: "GGGG7777", hiddenFor: ["owner"] },
      { ...received, code: "HHHH8888", expiresAt: "2026-10-22T00:00:00Z" },
    ], "owner", at)).toBe(2);
    expect(footballOutstandingChallengeCount([received], "different-user", at)).toBe(0);
  });
});

describe("Football HQ Home summary", () => {

  it("places Bowl Mania and CFP after Weekly Challenge and before editorial", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-16T20:00:00Z"));
    render(<MemoryRouter><FootballHq event={event} selections={{}} history={history} summary={summary}
      compactPreview loading={false} error="" signedIn={false}
      dailyChallenge={<a data-home-part="weekly" href="/football/today">Weekly Challenge</a>} />
    </MemoryRouter>);
    const hq = screen.getByRole("region", { name: "Football HQ" });
    expect(Array.from(hq.querySelectorAll(".hn-entries [data-home-part]"), item =>
      item.getAttribute("data-contest") ?? item.getAttribute("data-home-part")))
      .toEqual(["picks", "weekly", "bowl", "cfp"]);
    const cfpLink = within(hq).getByRole("link", { name: /CFP Championship/ });
    expect(cfpLink.compareDocumentPosition(hq.querySelector(".hn-features")!))
      .toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(hq.querySelector(".football-hq-postseason")).toBeNull();
  });

  it("keeps the locked Football slate, season standings and both editorial matchups accessible", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-23T20:00:00Z"));
    render(
      <MemoryRouter>
        <FootballHq
          event={event}
          selections={{ "stale-first-college-game": "miami-hurricanes" }}
          history={history}
          summary={summary}
          compactPreview
          loading={false}
          error=""
          signedIn
          dailyChallenge={<a href="/football/today">DAILY CHALLENGE</a>}
        />
      </MemoryRouter>,
    );
    const hq = screen.getByRole("region", { name: "Football HQ" });
    expect(hq).toHaveClass("football-hq--compact-preview");
    expect(within(hq).getByText("1/3 saved")).toBeInTheDocument();
    expect(within(hq).getByText("Picks locked")).toBeInTheDocument();
    expect(hq.querySelector(".picks-progress__track")).not.toBeInTheDocument();
    expect(within(hq).queryByText("10 PTS")).not.toBeInTheDocument();
    expect(within(hq).getByRole("link", { name: /Open Football Picks/ })).toHaveAttribute("href", "/football/picks");
    expect(within(hq).getByText("DAILY CHALLENGE")).toBeInTheDocument();
    expect(within(hq).getByRole("link", { name: "WATCH HIGHLIGHT ↗" })).toBeInTheDocument();
    expect(hq.querySelectorAll(".hn-game")).toHaveLength(2);
    expect(within(hq).getByRole("heading", { name: "FOOTBALL HQ" })).toBeInTheDocument();
    expect(within(hq).queryByText("This week")).not.toBeInTheDocument();
    expect(within(hq).queryByText("PICKS · COLLEGE · NFL")).not.toBeInTheDocument();
    expect(within(hq).getByText("CFB · Game of the week")).toBeInTheDocument();
    expect(within(hq).getByText("NFL · Game of the week")).toBeInTheDocument();
    expect(within(hq).queryByText("COLLEGE GAME OF THE WEEK")).not.toBeInTheDocument();
    expect(within(hq).queryByText("NFL GAME OF THE WEEK")).not.toBeInTheDocument();
    expect(within(hq).getByRole("link", { name: "Open matchup breakdown for Alabama at Mississippi State" }))
      .toHaveAttribute("href", "/football/picks?matchup=2026-alabama-mississippi-state");
    expect(within(hq).getByRole("link", { name: "Open matchup breakdown for Chiefs at Raiders" }))
      .toHaveAttribute("href", "/football/picks?matchup=2026-chiefs-raiders");
    expect(within(hq).getByRole("link", { name: "Open 2026 Alabama Sports Reference page" }))
      .toHaveAttribute("href", "https://www.sports-reference.com/cfb/schools/alabama/2026.html");
    expect(within(hq).getByRole("link", { name: "Open 2026 Kansas City Chiefs Sports Reference page" }))
      .toHaveAttribute("href", "https://www.pro-football-reference.com/teams/kan/2026.htm");
    expect(within(hq).getByRole("link", { name: /Football Picks standings/ })).toHaveAttribute("href", "/championship/football?tab=picks");
    expect(within(hq).queryByRole("link", { name: "VIEW FULL SCHEDULE →" })).not.toBeInTheDocument();
    expect(within(hq).getByText(/Chiefs/)).toBeInTheDocument();
    expect(within(hq).queryByText("VS")).not.toBeInTheDocument();
    expect(within(hq).queryByText("PICKS LOCKED")).not.toBeInTheDocument();
    expect(within(hq).queryByText("LOCKED")).not.toBeInTheDocument();
    expect(within(hq).getByText(/Raiders/)).toBeInTheDocument();
    expect(hq.querySelector(".hn-entries")?.nextElementSibling).toHaveClass("hn-features");
    expect(hq.querySelector(".hn-features [data-spotlight]")).toBeInTheDocument();
  });

  it("retains the Football Picks route before a slate locks", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-15T19:30:00Z"));
    render(
      <MemoryRouter>
        <FootballHq
          event={event}
          selections={{}}
          history={history}
          summary={summary}
          compactPreview
          loading={false}
          error=""
          signedIn
          dailyChallenge={null}
        />
      </MemoryRouter>,
    );
    const hq = screen.getByRole("region", { name: "Football HQ" });
    expect(within(hq).getByRole("link", { name: /Open Football Picks/ }))
      .toHaveAttribute("href", "/football/picks");
    expect(within(hq).queryByText("LOCKED")).not.toBeInTheDocument();
  });

  it("uses UFC-style Picks, one Daily row, Player Spotlight, and canonical authored matchup rows", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-15T19:30:00Z"));

    render(
      <MemoryRouter>
        <FootballHq
          event={event}
          selections={{ "stale-first-college-game": "miami-hurricanes" }}
          history={history}
          summary={summary}
          loading={false}
          error=""
          signedIn
          dailyChallenge={<a href="/football/today">DAILY CHALLENGE</a>}
        />
      </MemoryRouter>,
    );

    const hq = screen.getByRole("region", { name: "Football HQ" });
    expect(within(hq).getByRole("heading", { name: "This week" })).toBeInTheDocument();
    expect(hq).toHaveClass("home-sport-hq");
    expect(within(hq).getByText("FOOTBALL PICKS")).toBeInTheDocument();
    expect(within(hq).getByText("1 OF 3")).toBeInTheDocument();
    expect(within(hq).getByText("2 PICKS LEFT")).toBeInTheDocument();
    expect(within(hq).getByText("2026 PICKS RECORD")).toBeInTheDocument();
    expect(within(hq).getByRole("link", { name: "Open Football Championship Picks leaderboard" }))
      .toHaveAttribute("href", "/championship/football?tab=picks");
    expect(within(hq).getByText("DAILY CHALLENGE")).toBeInTheDocument();

    expect(within(hq).getByRole("link", { name: "Drew Mestemaker" })).toBeInTheDocument();
    expect(within(hq).getByText("317")).toBeInTheDocument();
    expect(within(hq).getByText("PYDS")).toBeInTheDocument();
    expect(within(hq).getByText("109")).toBeInTheDocument();
    expect(within(hq).getByText("RYDS")).toBeInTheDocument();
    expect(within(hq).getByText("426")).toBeInTheDocument();
    expect(within(hq).getByText("TOTAL YDS")).toBeInTheDocument();
    expect(within(hq).getByText("3")).toBeInTheDocument();
    expect(within(hq).getByText("TOTAL TDS")).toBeInTheDocument();
    expect(within(hq).queryByText(/LAST WEEK/)).not.toBeInTheDocument();
    expect(within(hq).getByText("VS #6 OREGON · W 39–31")).toBeInTheDocument();
    expect(within(hq).queryByText("6'3\" · 215 LB")).not.toBeInTheDocument();
    expect(within(hq).getByRole("link", { name: "WATCH HIGHLIGHT ↗" })).toHaveAttribute(
      "href",
      "https://youtu.be/Ia6UXgdSKw4?is=i2gxMRVoqonuhYtB",
    );
    expect(within(hq).queryByRole("link", { name: /VIEW PLAYER/i })).not.toBeInTheDocument();

    expect(within(hq).getByRole("link", { name: "Open matchup breakdown for Alabama at Mississippi State" }))
      .toHaveAttribute("href", "/football/picks?matchup=2026-alabama-mississippi-state");
    expect(within(hq).getByRole("link", { name: "Open matchup breakdown for Chiefs at Raiders" }))
      .toHaveAttribute("href", "/football/picks?matchup=2026-chiefs-raiders");
    expect(within(hq).getByText("Sat, Oct 3, 11:00 AM CT")).toBeInTheDocument();
    expect(within(hq).getByText("Sun, Oct 4, 3:25 PM CT")).toBeInTheDocument();
    expect(within(hq).queryByText(/Miami Hurricanes/)).not.toBeInTheDocument();
    expect(within(hq).queryByText(/Stanford Cardinal/)).not.toBeInTheDocument();
    expect(within(hq).getByText("COLLEGE GAME OF THE WEEK")).toBeInTheDocument();
    expect(within(hq).getByText("NFL GAME OF THE WEEK")).toBeInTheDocument();
    expect(hq).not.toHaveClass("football-hq--compact-preview");
    expect(within(hq).getByText("Alabama")).toBeInTheDocument();
    expect(within(hq).getByText("Mississippi State")).toBeInTheDocument();
    const collegeGame = within(hq).getByRole("link", { name: "Open matchup breakdown for Alabama at Mississippi State" });
    const collegeCard = collegeGame.closest(".football-hq-game-row")!;
    const collegeTeams = collegeCard.querySelectorAll(".football-hq-game-row__team-pill");
    expect(collegeTeams[0]).toHaveStyle("--team-color: #9E1B32");
    expect(collegeTeams[1]).toHaveStyle("--team-color: #5D1725");
    const collegeMarks = collegeCard.querySelectorAll(".football-hq-team-mark");
    expect(collegeMarks[0]).toHaveClass("is-white-logo");
    expect(collegeMarks[1]).toHaveClass("is-white-logo");
    const alabama = within(hq).getByRole("link", { name: "Open 2026 Alabama Sports Reference page" });
    expect(alabama).toHaveAttribute("href", "https://www.sports-reference.com/cfb/schools/alabama/2026.html");
    expect(alabama).toHaveAttribute("target", "_blank");
    expect(alabama).toHaveAttribute("rel", "noopener noreferrer");
    expect(within(hq).getByRole("link", { name: "Open 2026 Mississippi State Sports Reference page" }))
      .toHaveAttribute("href", "https://www.sports-reference.com/cfb/schools/mississippi-state/2026.html");
    expect(within(hq).getByText("NFL GAME OF THE WEEK")).toBeInTheDocument();
    expect(within(hq).getByText("Kansas City")).toBeInTheDocument();
    expect(within(hq).getByText("Chiefs")).toBeInTheDocument();
    expect(within(hq).getByText("Las Vegas")).toBeInTheDocument();
    expect(within(hq).getByText("Raiders")).toBeInTheDocument();
    const nflGame = within(hq).getByRole("link", { name: "Open matchup breakdown for Chiefs at Raiders" });
    const nflCard = nflGame.closest(".football-hq-game-row")!;
    const nflTeams = nflCard.querySelectorAll(".football-hq-game-row__team-pill");
    expect(within(hq).getByRole("link", { name: "Open 2026 Kansas City Chiefs Sports Reference page" }))
      .toHaveAttribute("href", "https://www.pro-football-reference.com/teams/kan/2026.htm");
    expect(within(hq).getByRole("link", { name: "Open 2026 Las Vegas Raiders Sports Reference page" }))
      .toHaveAttribute("href", "https://www.pro-football-reference.com/teams/rai/2026.htm");
    // Standalone anchors, never nested inside the full-card breakdown target.
    expect(nflCard.querySelector(".football-hq-game-row__team-pill[href]")?.closest(".football-hq-game-row__breakdown-hit")).toBeNull();

    expect(nflTeams[0]).toHaveStyle("--team-color: #E31837");
    expect(nflTeams[1]).toHaveStyle("--team-color: #000000");
    expect(nflCard.querySelector('img[src="https://a.espncdn.com/i/teamlogos/nfl/500/kc.png"]')).toBeInTheDocument();
    expect(nflCard.querySelector('img[src="https://a.espncdn.com/i/teamlogos/nfl/500/lv.png"]')).toBeInTheDocument();
    expect(within(hq).queryByText("Davis Wade Stadium · Starkville")).not.toBeInTheDocument();
    expect(within(hq).queryByText("Allegiant Stadium · Las Vegas")).not.toBeInTheDocument();
    expect(within(hq).getByRole("link", { name: "OPEN PICKS →" })).toHaveAttribute("href", "/football/picks");
    expect(within(hq).getByRole("link", { name: "VIEW FULL SCHEDULE →" })).toHaveAttribute("href", "/football/picks");
  });


  it("shows tied first correctly and opens owner photo management only after a hold", () => {
    vi.useFakeTimers();
    // Photo management is intentionally disabled during the temporary Ditka memorial.
    vi.setSystemTime(new Date("2026-09-30T19:30:00Z"));
    const onManagePlayerPhoto = vi.fn();
    const tiedHistory: PickHistory = {
      ...history,
      seasonStandings: [
        { ...history.seasonStandings![0]!, rank: 1, isCurrentUser: false },
        { ...history.seasonStandings![1]!, rank: 1, totalPoints: 12, isCurrentUser: true },
      ],
    };

    render(
      <MemoryRouter>
        <FootballHq
          event={event}
          selections={{}}
          history={tiedHistory}
          summary={summary}
          loading={false}
          error=""
          signedIn
          dailyChallenge={<a href="/football/today">DAILY CHALLENGE</a>}
          playerPhotoSources={{ cfb: "https://example.com/drew.webp" }}
          canManagePlayerPhoto
          onManagePlayerPhoto={onManagePlayerPhoto}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText("2026 PICKS RECORD")).toBeInTheDocument();
    expect(screen.queryByText("#T-1 OF 2")).not.toBeInTheDocument();

    const photo = screen.getByRole("link", { name: /Open Drew Mestemaker 2026 college player stats/ });
    expect(photo).toHaveAttribute("href", "https://www.sports-reference.com/cfb/players/drew-mestemaker-1.html");
    expect(screen.getByRole("link", { name: "Drew Mestemaker" })).toHaveAttribute("href", photo.getAttribute("href"));
    fireEvent.pointerDown(photo);
    vi.advanceTimersByTime(649);
    expect(onManagePlayerPhoto).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onManagePlayerPhoto).toHaveBeenCalledTimes(1);
  });

  it("keeps the Picks and Player Spotlight structure when the weekly slate is not published", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-15T19:30:00Z"));

    render(
      <MemoryRouter>
        <FootballHq
          event={null}
          selections={{}}
          history={{ ...history, seasonStandings: [], events: [] }}
          summary={{ ...summary, correct: 0, incorrect: 0, totalPoints: 0 }}
          loading={false}
          error=""
          signedIn={false}
          dailyChallenge={<a href="/football/today">DAILY CHALLENGE</a>}
        />
      </MemoryRouter>,
    );

    const hq = screen.getByRole("region", { name: "Football HQ" });
    expect(within(hq).getByText("FOOTBALL PICKS")).toBeInTheDocument();
    expect(within(hq).getByText("WAITING")).toBeInTheDocument();
    expect(within(hq).getByRole("link", { name: "Drew Mestemaker" })).toBeInTheDocument();
    expect(within(hq).queryByLabelText("Football Games of the Week")).not.toBeInTheDocument();
  });

  it("uses the locked Central Time spotlight schedule", () => {
    expect(footballSpotlightKindAt(new Date("2026-09-12T23:00:00Z"))).toBe("nfl");
    expect(footballSpotlightKindAt(new Date("2026-09-13T14:00:00Z"))).toBeNull();
    expect(footballSpotlightKindAt(new Date("2026-09-14T14:00:00Z"))).toBeNull();
    expect(footballSpotlightKindAt(new Date("2026-09-15T19:59:00Z"))).toBe("cfb");
    expect(footballSpotlightKindAt(new Date("2026-09-15T20:00:00Z"))).toBe("nfl");
  });

  it("switches to NFL-only Saturday, even if only CFB artwork is available, and collapses the card at Sunday midnight", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-12T04:59:59Z"));
    render(<MemoryRouter><FootballHq event={event} selections={{}} history={history} summary={summary}
      compactPreview signedIn loading={false} error="" dailyChallenge={null}
      playerPhotoSources={{ cfb: "https://example.com/drew.webp" }} /></MemoryRouter>);
    const hq = screen.getByRole("region", { name: "Football HQ" });
    expect(hq.querySelector("[data-spotlight=cfb]")).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(1_000); });
    expect(hq.querySelector("[data-spotlight=nfl]")).toBeInTheDocument();
    expect(hq.querySelector("[data-spotlight=cfb]")).toBeNull();
    const games = hq.querySelectorAll(".hn-game").length;
    expect(games).toBeGreaterThan(0);
    act(() => { vi.setSystemTime(new Date("2026-09-13T04:59:59Z")); vi.advanceTimersByTime(1_000); });
    expect(hq.querySelector("[data-spotlight]")).toBeNull();
    expect(hq.querySelector(".hn-features")?.children).toHaveLength(games);
  });

  it("switches the live card from Drew to Josh Allen after the 3 PM CT weekday handoff", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-15T19:59:45Z"));

    render(
      <MemoryRouter>
        <FootballHq
          event={event}
          selections={{}}
          history={history}
          summary={summary}
          loading={false}
          error=""
          signedIn
          dailyChallenge={<a href="/football/today">DAILY CHALLENGE</a>}
          playerPhotoSources={{
            cfb: "https://example.com/drew.webp",
            nfl: "https://example.com/josh.webp",
          }}
        />
      </MemoryRouter>,
    );

    expect(screen.getByRole("link", { name: "Drew Mestemaker" })).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(30_000);
    });

    expect(screen.getByRole("link", { name: "Josh Allen" })).toBeInTheDocument();
    expect(screen.getByText("334")).toBeInTheDocument();
    expect(screen.getByText("PASS TD")).toBeInTheDocument();
    expect(screen.getByText("RUSH TD")).toBeInTheDocument();
    expect(screen.getByText("130.5")).toBeInTheDocument();
    expect(screen.getByText("AT HOUSTON · W 36–31")).toBeInTheDocument();
    expect(screen.queryByText("6'5\" · 237 LB")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "WATCH HIGHLIGHT ↗" })).toHaveAttribute(
      "href",
      "https://youtu.be/ZeJwLzd2I4E?is=a_f7gk7JKUEYJPZs",
    );
  });

  it("keeps the populated sport live when the scheduled sport photo has not been uploaded yet", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-15T21:00:00Z"));

    render(
      <MemoryRouter>
        <FootballHq
          event={event}
          selections={{}}
          history={history}
          summary={summary}
          loading={false}
          error=""
          signedIn
          dailyChallenge={<a href="/football/today">DAILY CHALLENGE</a>}
          playerPhotoSources={{ cfb: "https://example.com/drew.webp" }}
        />
      </MemoryRouter>,
    );

    expect(screen.getByRole("link", { name: "Drew Mestemaker" })).toBeInTheDocument();
    expect(screen.getByAltText("Drew Mestemaker")).toHaveAttribute("src", "https://example.com/drew.webp");
    expect(screen.queryByText("Josh Allen")).not.toBeInTheDocument();
  });
  it("switches the whole weekly pair at Tuesday midnight CT without a hard refresh", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-22T04:59:59Z"));
    const photos = {
      "2026-09-15-drew-josh": {
        cfb: "https://example.com/drew.webp",
        nfl: "https://example.com/josh.webp",
      },
      "2026-09-22-trinidad-dak": {
        cfb: "https://example.com/trinidad.webp",
        nfl: "https://example.com/dak.webp",
      },
    };

    render(
      <MemoryRouter>
        <FootballHq
          event={event}
          selections={{}}
          history={history}
          summary={summary}
          loading={false}
          error=""
          signedIn
          dailyChallenge={<a href="/football/today">DAILY CHALLENGE</a>}
          playerPhotoSources={photos}
        />
      </MemoryRouter>,
    );

    expect(screen.queryByRole("article", { name: "Football Player Spotlight" })).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1_000);
    });

    expect(screen.getByRole("link", { name: "Trinidad Chambliss" })).toBeInTheDocument();
    expect(screen.getByAltText("Trinidad Chambliss")).toHaveAttribute("src", "https://example.com/trinidad.webp");
    expect(screen.getByText("363")).toBeInTheDocument();
    expect(screen.getByText("68.8")).toBeInTheDocument();
    expect(screen.getByText("CMP%")).toBeInTheDocument();
    expect(screen.getByText("1")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "WATCH HIGHLIGHT ↗" })).toHaveAttribute(
      "href",
      "https://youtu.be/3j6ijizvXmg?is=VJY4f509RYu8TC0p",
    );
  });

  it("hands the Tuesday Spotlight from Trinidad to Dak at 3 PM CT", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-22T19:59:59Z"));
    const photos = {
      "2026-09-15-drew-josh": {
        cfb: "https://example.com/drew.webp",
        nfl: "https://example.com/josh.webp",
      },
      "2026-09-22-trinidad-dak": {
        cfb: "https://example.com/trinidad.webp",
        nfl: "https://example.com/dak.webp",
      },
    };

    render(
      <MemoryRouter>
        <FootballHq
          event={event}
          selections={{}}
          history={history}
          summary={summary}
          loading={false}
          error=""
          signedIn
          dailyChallenge={<a href="/football/today">DAILY CHALLENGE</a>}
          playerPhotoSources={photos}
        />
      </MemoryRouter>,
    );

    expect(screen.getByRole("link", { name: "Trinidad Chambliss" })).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1_000);
    });

    expect(screen.getByRole("link", { name: "Dak Prescott" })).toBeInTheDocument();
    expect(screen.getByAltText("Dak Prescott")).toHaveAttribute("src", "https://example.com/dak.webp");
    expect(screen.getByText("279")).toBeInTheDocument();
    expect(screen.getByText("143.8")).toBeInTheDocument();
    expect(screen.getByText("83.9%")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "WATCH HIGHLIGHT ↗" })).toHaveAttribute(
      "href",
      "https://youtu.be/7KEkO4RFFLM?is=0eBE2IagbqAG1SzX",
    );
  });

});
