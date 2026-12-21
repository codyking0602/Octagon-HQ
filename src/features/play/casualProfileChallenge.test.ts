import { freezeMillionaireRun, parseFrozenMillionaire } from "./MillionaireCasualPage";
import { buildMillionaireCasualRun } from "./millionaireDailyRuntime";
import { createNbaMillionaireRun } from "../nba/nbaMillionaireBank";
import { playLandingGameIds } from "./PlayLandingPresentation";
import { describe, expect, it } from "vitest";
import { challengePlayRoute } from "../challenges/challengeRuntime";
import { createPlayChallenge } from "../challenges/challengeModel";
import { challengeResultScoreLabel } from "../challenges/ChallengeResultDetails";
import { playGameDefinition } from "./playRegistry";
import { casualChallengeLeagueMatches, casualChallengeRoute, casualChallengeVersion } from "./casualProfileChallenge";

describe("Casual profile challenge sport parity", () => {
  it.each(["ufc", "football", "nba"] as const)("routes all four trivia games to the exact %s Casual owner", scope => {
    for (const game of ["millionaire", "average-fan", "sports-feud", "bar-trivia"] as const) {
      const route = casualChallengeRoute(scope, game);
      const row = createPlayChallenge({ code: "ABC123", gameId: game, gameVersion: casualChallengeVersion(scope, game), gameTitle: game, summary: "", creatorId: "creator", recipientId: "recipient", playUrl: route, setup: { league: scope === "football" ? "cfb" : scope }, creatorResult: { score: 83 } });
      expect(challengePlayRoute(row)).toBe(route + "?match=ABC123");
      expect(challengeResultScoreLabel(row, row.creatorResult)).toBe("83/100");
      if (scope !== "nba") expect(playGameDefinition(game, scope).lineup.challengeEligible).toBe(true);
    }
  });
  it("preserves separate NFL and CFB identity and rejects cross-sport setups", () => {
    expect(casualChallengeLeagueMatches("football", "nfl")).toBe(true);
    expect(casualChallengeLeagueMatches("football", "cfb")).toBe(true);
    expect(casualChallengeLeagueMatches("football", "ufc")).toBe(false);
    expect(casualChallengeLeagueMatches("nba", "nfl")).toBe(false);
  });
  it("routes NBA Wavelength into the NBA two-round experience", () => {
    const row = createPlayChallenge({ code: "ABC123", gameId: "wavelength", gameVersion: casualChallengeVersion("nba", "wavelength"), gameTitle: "NBA Wavelength", summary: "", creatorId: "creator", recipientId: "recipient", playUrl: "/nba/wavelength", setup: {}, creatorResult: { score: 90 } });
    expect(challengePlayRoute(row)).toBe("/nba/wavelength?match=ABC123");
  });
});


describe("frozen Casual board authority", () => {
  it.each(["ufc", "nfl", "cfb"] as const)("round-trips the actual %s Millionaire generator", league => {
    const scope = league === "ufc" ? "ufc" : "football";
    for (let index = 0; index < 3; index++) {
      const run = buildMillionaireCasualRun(league, "profile-test-" + index);
      const setup = JSON.parse(JSON.stringify({ league, run: freezeMillionaireRun(league, run) }));
      expect(parseFrozenMillionaire(scope, setup)).toEqual(setup);
      if (league !== "ufc") expect(parseFrozenMillionaire(scope, { ...setup, league: league === "nfl" ? "cfb" : "nfl" })).toBeNull();
    }
  });
  it("round-trips an actual NBA Millionaire run", () => {
    const setup = JSON.parse(JSON.stringify({ league: "nba", run: freezeMillionaireRun("nba", createNbaMillionaireRun("profile-test", [])) }));
    expect(parseFrozenMillionaire("nba", setup)).toEqual(setup);
  });
  it.each(["ufc", "football"] as const)("requires challenge eligibility for every public %s game", scope => {
    for (const game of playLandingGameIds(scope)) expect(playGameDefinition(game, scope).lineup.challengeEligible, game).toBe(true);
  });
});
