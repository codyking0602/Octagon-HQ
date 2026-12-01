import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  footballSlateUnavailableMessage,
  normalizeFootballEvent,
  normalizeFootballSlate,
} from "./normalize";

function espnGame({
  id = "401",
  kickoff = "2026-09-12T19:30:00.000Z",
  home = "UTSA Roadrunners",
  homeAbbreviation = "UTSA",
  homeLogo = "https://a.espncdn.com/i/teamlogos/ncaa/500/2636.png",
  away = "Texas Longhorns",
  awayAbbreviation = "TEX",
  awayLogo = "https://a.espncdn.com/i/teamlogos/ncaa/500/251.png",
} = {}) {
  return {
    id,
    date: kickoff,
    season: { year: 2026 },
    competitions: [{
      date: kickoff,
      venue: { fullName: "Test Stadium", address: { city: "Test", state: "TX" } },
      competitors: [
        { homeAway: "home", team: { displayName: home, abbreviation: homeAbbreviation, logo: homeLogo } },
        { homeAway: "away", team: { displayName: away, abbreviation: awayAbbreviation, logo: awayLogo } },
      ],
    }],
  };
}

function oddsGame({
  kickoff = "2026-09-12T19:30:00.000Z",
  home = "Texas-San Antonio Roadrunners",
  away = "Texas Longhorns",
  point = -4.5,
  withSpread = true,
} = {}) {
  return {
    commence_time: kickoff,
    home_team: home,
    away_team: away,
    bookmakers: [{
      last_update: "2026-09-12T18:00:00.000Z",
      markets: withSpread ? [{
        key: "spreads",
        outcomes: [
          { name: home, point },
          { name: away, point: -point },
        ],
      }] : [],
    }],
  };
}

describe("Football ATS provider matching", () => {
  function fallbackGame(odds: Record<string, unknown>, home = "UCLA Bruins", away = "Indiana Hoosiers") {
    const event = espnGame({ kickoff: new Date(Date.now() + 86400000).toISOString(), home, homeAbbreviation: "UCLA", away, awayAbbreviation: "IU" });
    return {
      ...event,
      competitions: event.competitions.map((c) => ({
        ...c, status: { type: { state: "pre" } },
        competitors: c.competitors.map((row, i) => ({ ...row, team: { ...row.team, id: String(i+1) } })),
        odds: [odds],
      })),
    };
  }

  const draftKings = { provider: { id: "41", name: "DraftKings" }, details: "IU -13.5", spread: -13.5,
    homeTeamOdds: { favorite: false }, awayTeamOdds: { favorite: true } };

  it("uses exact ESPN DraftKings secondary line with away favorite and distinct provenance", () => {
    const bout = normalizeFootballEvent(fallbackGame(draftKings), [], "college-football").bouts[0];
    expect(bout.spread_home).toBe(13.5);
    expect(bout.spread_source).toBe("espn-draftkings");
    expect(Date.parse(bout.spread_updated_at!)).toBeLessThanOrEqual(Date.now());
  });

  it("normalizes ESPN home favorite and keeps the primary source when available", () => {
    const event = fallbackGame({ ...draftKings, details: "UCLA -7", spread: -7, homeTeamOdds: { favorite: true }, awayTeamOdds: { favorite: false } });
    expect(normalizeFootballEvent(event, [], "college-football").bouts[0].spread_home).toBe(-7);
    const primary = oddsGame({ kickoff: event.date, home: "UCLA Bruins", away: "Indiana Hoosiers", point: -6.5 });
    expect(normalizeFootballEvent(event, [primary], "college-football").bouts[0]).toMatchObject({ spread_home: -6.5, spread_source: "the-odds-api" });
  });

  it("rejects ambiguous, conflicting, unapproved and non-matching ESPN odds", () => {
    for (const odds of [
      { ...draftKings, provider: { id: "999", name: "Unknown" } },
      { ...draftKings, details: "OTHER -13.5" },
      { ...draftKings, spread: -11.5 },
      { ...draftKings, homeTeamOdds: { favorite: true } },
    ]) {
      expect(normalizeFootballSlate([{ espnEvent: fallbackGame(odds), oddsEvents: [], league: "college-football" }]).events[0].bouts[0].spread_home).toBeNull();
    }
  });

  it("keeps exact team-name matching as the first path", () => {
    const event = espnGame({ home: "Seattle Seahawks", homeAbbreviation: "SEA", away: "New England Patriots", awayAbbreviation: "NE" });
    const odds = oddsGame({ home: "Seattle Seahawks", away: "New England Patriots", point: -3.5 });

    expect(normalizeFootballEvent(event, [odds], "nfl").bouts[0].spread_home).toBe(-3.5);
  });

  it("matches a neutral-site game with reversed provider sides and uses the ESPN home spread", () => {
    const event = espnGame({ home: "UCLA Bruins", homeAbbreviation: "UCLA", away: "Indiana Hoosiers", awayAbbreviation: "IU" });
    const odds = oddsGame({ home: "Indiana Hoosiers", away: "UCLA Bruins", point: -13.5 });
    const result = normalizeFootballEvent(event, [odds], "college-football").bouts[0];
    expect(result.home_team_slug).toBe("ucla-bruins");
    expect(result.away_team_slug).toBe("indiana-hoosiers");
    expect(result.spread_home).toBe(13.5);
  });

  it("rejects reversed matches at the wrong kickoff and ambiguous provider matches", () => {
    const event = espnGame({ home: "UCLA Bruins", homeAbbreviation: "UCLA", away: "Indiana Hoosiers", awayAbbreviation: "IU" });
    const reversed = oddsGame({ home: "Indiana Hoosiers", away: "UCLA Bruins", point: -13.5 });
    const wrongTime = { ...reversed, commence_time: "2026-09-13T19:30:00.000Z" };
    expect(() => normalizeFootballEvent(event, [wrongTime], "college-football")).toThrow("no matching event");
    expect(() => normalizeFootballEvent(event, [reversed, { ...reversed }], "college-football")).toThrow("no matching event");
  });

  it("uses the same kickoff plus one exact team to resolve a provider alias without changing the ESPN team identity", () => {
    const normalized = normalizeFootballEvent(espnGame(), [oddsGame()], "college-football");

    expect(normalized.name).toBe("Texas Longhorns at UTSA Roadrunners");
    expect(normalized.bouts[0].red_fighter_name).toBe("UTSA Roadrunners");
    expect(normalized.bouts[0].home_team_slug).toBe("utsa-roadrunners");
    expect(normalized.bouts[0].spread_home).toBe(-4.5);
    expect(normalized.bouts[0].spread_source).toBe("the-odds-api");
  });

  it("carries ESPN team logos as presentation assets on the normalized canonical game", () => {
    const normalized = normalizeFootballEvent(espnGame(), [oddsGame()], "college-football");

    expect(normalized.bouts[0].home_team_logo_url).toBe("https://a.espncdn.com/i/teamlogos/ncaa/500/2636.png");
    expect(normalized.bouts[0].away_team_logo_url).toBe("https://a.espncdn.com/i/teamlogos/ncaa/500/251.png");
  });

  it("does not guess when more than one same-kickoff event shares the one exact team", () => {
    const duplicate = oddsGame({ home: "Another Provider Alias", away: "Texas Longhorns", point: -2.5 });

    expect(() => normalizeFootballEvent(espnGame(), [oddsGame(), duplicate], "college-football"))
      .toThrow("The Odds API has no matching event for Texas Longhorns at UTSA Roadrunners");
  });

  it("names the matchup when the provider event exists but has no ATS market", () => {
    expect(() => normalizeFootballEvent(espnGame(), [oddsGame({ withSpread: false })], "college-football"))
      .toThrow("The Odds API has no ATS line for Texas Longhorns at UTSA Roadrunners");
  });

  it("collects every unavailable ATS matchup instead of stopping at the first missing line", () => {
    const readyEspn = espnGame({
      id: "501",
      home: "Seattle Seahawks",
      homeAbbreviation: "SEA",
      away: "New England Patriots",
      awayAbbreviation: "NE",
    });
    const noEventEspn = espnGame({
      id: "502",
      kickoff: "2026-09-12T20:00:00.000Z",
      home: "Kansas Jayhawks",
      homeAbbreviation: "KU",
      away: "Missouri Tigers",
      awayAbbreviation: "MIZ",
    });
    const noSpreadEspn = espnGame({
      id: "503",
      kickoff: "2026-09-12T20:30:00.000Z",
      home: "Iowa State Cyclones",
      homeAbbreviation: "ISU",
      away: "Iowa Hawkeyes",
      awayAbbreviation: "IOWA",
    });
    const readyOdds = oddsGame({ home: "Seattle Seahawks", away: "New England Patriots", point: -3.5 });
    const noSpreadOdds = oddsGame({
      kickoff: "2026-09-12T20:30:00.000Z",
      home: "Iowa State Cyclones",
      away: "Iowa Hawkeyes",
      withSpread: false,
    });

    const result = normalizeFootballSlate([
      { espnEvent: readyEspn, oddsEvents: [readyOdds], league: "nfl" },
      { espnEvent: noEventEspn, oddsEvents: [], league: "college-football" },
      { espnEvent: noSpreadEspn, oddsEvents: [noSpreadOdds], league: "college-football" },
    ]);

    expect(result.events).toHaveLength(3);
    expect(result.events.map((item) => item.bouts[0].spread_home)).toEqual([-3.5, null, null]);
    expect(result.unavailable).toEqual([
      { matchup: "Missouri Tigers at Kansas Jayhawks", reason: "missing-event" },
      { matchup: "Iowa Hawkeyes at Iowa State Cyclones", reason: "missing-spread" },
    ]);
    expect(footballSlateUnavailableMessage(result.unavailable, 3)).toBe(
      "Verified providers have not posted ATS for 2 of 3 selected games yet. The slate was staged with those lines pending: Missouri Tigers at Kansas Jayhawks; Iowa Hawkeyes at Iowa State Cyclones. Pending lines retry automatically before publication.",
    );
  });

  it("stages the full weekly schedule even when ATS lines are pending", () => {
    const source = readFileSync("supabase/functions/sync-next-football-event/index.ts", "utf8");
    const assetWrite = source.indexOf("cacheFootballTeamAssets(admin, normalization.events)");
    const stageWrite = source.indexOf("stageFootballEvents(admin, normalization.events)");

    expect(assetWrite).toBeGreaterThanOrEqual(0);
    expect(stageWrite).toBeGreaterThan(assetWrite);
    expect(source).not.toContain("if (normalization.unavailable.length)");
    expect(source).toContain("pending_odds_count: normalization.unavailable.length");
    expect(source).toContain("pending_odds_games: normalization.unavailable");
  });
});
