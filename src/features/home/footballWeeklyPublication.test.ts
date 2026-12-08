import { describe, expect, it } from "vitest";
import type { PickEvent } from "../picks/picksModel";
import type { FootballMatchupBreakdown } from "../picks/footballMatchupBreakdowns";
import {
  footballGotwNotificationMatchupId,
  footballPublishedSpotlight,
  mergeFootballWeeklyMatchupBreakdowns,
  parsePublishedFootballWeek,
  publishedFootballMatchup,
  publishedFootballMatchupsForEvent,
} from "./footballWeeklyPublication";

const paragraph = "This is a fully researched football preview covering the decisive tactical matchup.";
const sport = {
  week_of: "2026-10-13",
  release_at: "2026-10-13T05:00:00+00:00",
  spotlight: {
    name: "Featured Quarterback", team: "Notre Dame", position: "QB",
    stats: [
      { value: "303", label: "PASS YDS" },
      { value: "3", label: "PASS TD" },
      { value: "33", label: "RUSH YDS" },
      { value: "1", label: "RUSH TD" },
    ],
    result: "W 35–14", measurements: "6ft 2in",
    team_color: "#008435", highlight_url: "https://youtu.be/real",
    photo_source: "https://a.espncdn.com/photo.jpg", photo_kind: "portrait",
    photo_asset_path: "/assets/football/weekly/2026-10-13/cfb/spotlight.webp",
  },
  game: {
    home_team: "BYU", away_team: "Notre Dame", kickoff_at: "2026-10-17T21:00:00Z",
    header_asset_path: "/assets/football/weekly/2026-10-13/cfb/game-header.webp",
    header_photo_sources: ["https://seatgeekimages.com/matchup/v3_4901d84e/5585/5570/600x450.jpg"],
  },
  breakdown: {
    setup: [paragraph, paragraph],
    things: [1, 2, 3].map((i) => ({ title: "Battle " + i, body: paragraph, edge: "Notre Dame" })),
    paths_to_win: ["Notre Dame", "BYU"].map((team) => ({ team, body: paragraph })),
    players_to_watch: ["Notre Dame", "BYU"].map((team) => ({
      team, players: ["QB", "WR", "LB"].map((position) => ({ name: team + " " + position, position, body: paragraph })),
    })),
    unit_edges: [
      { title: "Notre Dame offense vs BYU defense", body: paragraph, edge: "Notre Dame" },
      { title: "BYU offense vs Notre Dame defense", body: paragraph, edge: "BYU" },
    ],
  },
};
const item = parsePublishedFootballWeek({ cfb: sport, nfl: null });

describe("public Football weekly release projection", () => {
  it("provides canonical NFL logos automatically for the October 27 Bears-Seahawks release", () => {
    const week = parsePublishedFootballWeek({ cfb: null, nfl: {
      ...sport,
      week_of: "2026-10-27",
      game: { ...sport.game, away_team: "Chicago Bears", home_team: "Seattle Seahawks",
        kickoff_at: "2026-11-03T01:15:00Z" },
    } });
    const matchup = publishedFootballMatchup("nfl", week.nfl!);
    expect(matchup.teams.map((team) => team.logoUrl)).toEqual([
      "https://a.espncdn.com/i/teamlogos/nfl/500/chi.png",
      "https://a.espncdn.com/i/teamlogos/nfl/500/sea.png",
    ]);
  });

  it("maps published data into established Home Spotlight without changing its layout", () => {
    const spotlight = footballPublishedSpotlight(item.cfb!);
    expect(spotlight.teamColor).toBe("#008435");
    expect(spotlight.highlightUrl).toContain("youtu.be");
    expect(spotlight.stats).toHaveLength(4);
  });

  it("restores verified AP rankings, records and season-correct team links on live Ole Miss–Texas", () => {
    const week = parsePublishedFootballWeek({ cfb: {
      ...sport, week_of: "2026-10-20",
      game: { ...sport.game, away_team: "Ole Miss", home_team: "Texas",
        kickoff_at: "2026-10-24T23:30:00Z",
        header_asset_path: "/assets/football/weekly/2026-10-20/cfb/game-header.webp" },
    }, nfl: null });
    const game = publishedFootballMatchup("cfb", week.cfb!);
    expect(game.compact?.leagueLabel).toBe("CFB");
    expect(game.compact?.rankingSource).toBe("AP");
    expect(game.teams[0]).toMatchObject({
      name: "Ole Miss", rank: 7, record: "5-1",
      sportsReferenceUrl: "https://www.sports-reference.com/cfb/schools/mississippi/2026.html",
    });
    expect(game.teams[1]).toMatchObject({
      name: "Texas", rank: 19, record: "4-2",
      sportsReferenceUrl: "https://www.sports-reference.com/cfb/schools/texas/2026.html",
    });
  });

  it("never carries current-week AP rankings into a future matchup, and consumes sourced future data", () => {
    const nextWeek = parsePublishedFootballWeek({ cfb: {
      ...sport, week_of: "2026-10-27",
      game: { ...sport.game, away_team: "Ole Miss", home_team: "Texas",
        kickoff_at: "2026-10-31T23:30:00Z",
        header_asset_path: "/assets/football/weekly/2026-10-27/cfb/game-header.webp" },
    }, nfl: null }).cfb!;
    const unknown = publishedFootballMatchup("cfb", nextWeek);
    expect(unknown.compact?.rankingSource).toBeUndefined();
    expect(unknown.teams.map((team) => team.rank)).toEqual([undefined, undefined]);
    expect(unknown.teams.map((team) => team.record)).toEqual([undefined, undefined]);
    const sourced = publishedFootballMatchup("cfb", {
      ...nextWeek, game: { ...nextWeek.game!,
        away_rank: 4, home_rank: null, away_record: "6-1", home_record: "4-3",
        ranking_source: "AP",
      },
    });
    expect(sourced.compact?.rankingSource).toBe("AP");
    expect(sourced.teams[0]).toMatchObject({ rank: 4, record: "6-1" });
    expect(sourced.teams[1]).toMatchObject({ rank: null, record: "4-3" });
  });

  it("restores both NFL pregame records for the exact immutable Thanksgiving publication without NFL rankings", () => {
    const week = parsePublishedFootballWeek({ cfb: null, nfl: {
      ...sport, week_of: "2026-11-24", release_at: "2026-11-24T12:00:00Z",
      game: { away_team: "Kansas City Chiefs", home_team: "Buffalo Bills",
        kickoff_at: "2026-11-26T19:20:00-06:00" },
    } }).nfl!;
    const game = publishedFootballMatchup("nfl", week);
    expect(game.teams.map(team => team.record)).toEqual(["8-2", "9-1"]);
    expect(game.compact?.rankingSource).toBeUndefined();
    for (const other of [
      { ...week, week_of: "2026-12-01" },
      { ...week, game: { ...week.game!, kickoff_at: "2026-11-29T19:20:00-06:00" } },
      { ...week, game: { ...week.game!, home_team: "Kansas City Chiefs", away_team: "Buffalo Bills" } },
      { ...week, game: { ...week.game!, away_team: "Miami Dolphins" } },
    ]) {
      expect(publishedFootballMatchup("nfl", other).teams.map(team => team.record)).toEqual([undefined, undefined]);
    }
    const sourced = parsePublishedFootballWeek({ cfb: null, nfl: {
      ...week, week_of: "2026-12-01", game: { ...week.game!, away_record: "8-2-1", home_record: "10-1" },
    } }).nfl!;
    expect(publishedFootballMatchup("nfl", sourced).teams.map(team => team.record)).toEqual(["8-2-1", "10-1"]);
  });

  it("only attaches published GOTW breakdown when exact matchup and kickoff are on the Picks event", () => {
    const event = {
      sport: "football", startsAt: "2026-10-17T12:00:00Z",
      bouts: [{
        redFighterSlug: "byu", blueFighterSlug: "notre-dame",
        redFighterName: "BYU", blueFighterName: "Notre Dame",
        homeTeamSlug: "byu", awayTeamSlug: "notre-dame",
        locksAt: "2026-10-17T21:00:00Z",
      }],
    } as unknown as PickEvent;
    const match = publishedFootballMatchupsForEvent(event, item);
    expect(match).toHaveLength(1);
    expect(match[0]?.headerAssetPath).toContain("game-header.webp");
    expect(match[0]?.keyMatchups).toHaveLength(3);
    expect(match[0]?.unitEdges).toHaveLength(2);
    expect(match[0]?.compact?.leagueLabel).toBe("CFB");
    expect(match[0]?.compact?.things).toHaveLength(3);
    expect(match[0]?.compact?.bottomLine).toHaveLength(1);
    // Real Picks displays school + mascot (the owner selects the school name).
    const fullNames = {
      ...event, bouts: [{ ...event.bouts[0],
        redFighterSlug: "byu-cougars", redFighterName: "BYU Cougars",
        blueFighterSlug: "notre-dame-fighting-irish",
        blueFighterName: "Notre Dame Fighting Irish",
        homeTeamSlug: "byu-cougars", awayTeamSlug: "notre-dame-fighting-irish",
      }],
    };
    expect(publishedFootballMatchupsForEvent(fullNames, item)).toHaveLength(1);
    expect(publishedFootballMatchupsForEvent({
      ...event, bouts: [{ ...event.bouts[0], redFighterSlug: "texas",
        redFighterName: "Texas", homeTeamSlug: "texas" }],
    }, item)).toHaveLength(0);
    expect(publishedFootballMatchupsForEvent({
      ...event, bouts: [{ ...event.bouts[0], locksAt: "2026-10-24T21:00:00Z" }],
    }, item)).toHaveLength(0);
  });

  it("keeps an authored compact Patriots–Bears breakdown but preserves deployed SeatGeek art", () => {
    const nfl = {
      ...sport,
      week_of: "2026-10-20",
      spotlight: { ...sport.spotlight, name: "Caleb Williams", team: "Chicago Bears",
        photo_asset_path: "/assets/football/weekly/2026-10-20/nfl/spotlight.webp" },
      game: { ...sport.game, away_team: "New England Patriots", home_team: "Chicago Bears",
        kickoff_at: "2026-10-23T00:15:00Z",
        header_asset_path: "/assets/football/weekly/2026-10-20/nfl/game-header.webp" },
    };
    const projected = parsePublishedFootballWeek({ cfb: null, nfl });
    const event = {
      sport: "football", startsAt: "2026-10-23T00:15:00Z",
      bouts: [{ redFighterSlug: "chicago-bears", blueFighterSlug: "new-england-patriots",
        redFighterName: "Chicago Bears", blueFighterName: "New England Patriots",
        homeTeamSlug: "chicago-bears", awayTeamSlug: "new-england-patriots",
        locksAt: "2026-10-23T00:15:00Z" }],
    } as unknown as PickEvent;
    const weekly = publishedFootballMatchupsForEvent(event, projected);
    expect(weekly).toHaveLength(1);
    expect(weekly[0]?.compact?.leagueLabel).toBe("NFL");
    const compact: FootballMatchupBreakdown = {
      ...weekly[0]!,
      id: "2026-patriots-bears-week7",
      compact: { leagueLabel: "NFL" as const, things: [
        { title: "Ground game", body: [{ text: paragraph }] },
        { title: "Pressure", body: [{ text: paragraph }] },
        { title: "Play action", body: [{ text: paragraph }] },
      ], setup: [{ text: paragraph }], bottomLine: [{ text: paragraph }] },
      headerAssetPath: undefined,
    };
    const merged = mergeFootballWeeklyMatchupBreakdowns(weekly, [compact]);
    expect(merged).toHaveLength(1);
    expect(merged[0]?.id).toBe("2026-patriots-bears-week7");
    expect(merged[0]?.compact?.leagueLabel).toBe("NFL");
    expect(merged[0]?.headerAssetPath).toBe(nfl.game.header_asset_path);
    expect(merged[0]?.playersToWatch).toHaveLength(2);

    // A similarly named but different week is never deduplicated.
    const nextWeek = { ...compact, kickoffAt: "2026-11-12T00:15:00Z" };
    const separate = mergeFootballWeeklyMatchupBreakdowns(weekly, [nextWeek]);
    expect(separate).toHaveLength(2);
    expect(separate[0]?.id).toBe(weekly[0]?.id);
  });

  it("publishes the screenshot's three-section GOTW without a generated header", () => {
    const bottomLine = "If Miami controls the early downs and avoids giveaways, it can dictate the game.";
    const newWeek = parsePublishedFootballWeek({ cfb: {
      ...sport, week_of: "2026-10-27",
      game: { home_team: "North Carolina", away_team: "Miami",
        kickoff_at: "2026-10-31T18:30:00-05:00" },
      breakdown: {
        setup: [paragraph],
        things: [1, 2, 3].map((i) => ({ title: "Factor " + i, body: paragraph })),
        bottom_line: bottomLine,
      },
    }, nfl: null }).cfb!;
    const display = publishedFootballMatchup("cfb", newWeek);
    expect(display.headerAssetPath).toBeUndefined();
    expect(display.compact?.setup).toEqual([{ text: paragraph }]);
    expect(display.compact?.things).toHaveLength(3);
    expect(display.compact?.bottomLine).toEqual([{ text: bottomLine }]);
    expect(display.pathsToWin).toBeUndefined();
  });

  it("routes the NFL and CFB reminders to their own currently published sheet after authored merges", () => {
    const cfb = publishedFootballMatchup("cfb", item.cfb!);
    const nfl = publishedFootballMatchup("nfl", {
      ...item.cfb!,
      game: { ...item.cfb!.game!, away_team: "Chicago Bears", home_team: "Seattle Seahawks" },
    });
    const approvedNfl = { ...nfl, id: "2026-approved-bears-seahawks" };
    const published = [cfb, nfl];
    const merged = mergeFootballWeeklyMatchupBreakdowns(published, [approvedNfl]);
    expect(footballGotwNotificationMatchupId("cfb", published, merged)).toBe(cfb.id);
    expect(footballGotwNotificationMatchupId("nfl", published, merged)).toBe(approvedNfl.id);
    expect(footballGotwNotificationMatchupId("nfl", [cfb], [cfb, approvedNfl])).toBeNull();
  });

  it("accepts a CFB Spotlight-only week without fabricating a game or suppressing NFL", () => {
    const only = { ...sport, week_of: "2026-12-08", game: null, breakdown: null };
    const next = parsePublishedFootballWeek({ cfb: only, nfl: sport });
    expect(footballPublishedSpotlight(next.cfb!).name).toBe(sport.spotlight.name);
    const event = { sport: "football", startsAt: sport.game.kickoff_at, bouts: [{
      homeTeamSlug: "byu", awayTeamSlug: "notre-dame", redFighterName: "BYU", blueFighterName: "Notre Dame",
      locksAt: sport.game.kickoff_at,
    }] } as unknown as PickEvent;
    expect(publishedFootballMatchupsForEvent(event, next).map(game => game.compact?.leagueLabel)).toEqual(["NFL"]);
    expect(() => parsePublishedFootballWeek({ cfb: null, nfl: only })).toThrow();
    expect(() => parsePublishedFootballWeek({ cfb: { ...only, breakdown: sport.breakdown }, nfl: sport })).toThrow();
  });

  it("rejects incomplete or unexpected live Spotlight and editorial contracts", () => {
    expect(() => parsePublishedFootballWeek({ cfb: {
      ...sport, spotlight: { ...sport.spotlight, stats: [] },
    }, nfl: null })).toThrow();
    expect(() => parsePublishedFootballWeek({ cfb: {
      ...sport, breakdown: { ...sport.breakdown, things: [] },
    }, nfl: null })).toThrow();
    expect(parsePublishedFootballWeek({ cfb: null, nfl: null }).cfb).toBeNull();
  });
});
