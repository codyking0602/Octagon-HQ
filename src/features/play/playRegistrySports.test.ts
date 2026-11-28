import { describe, expect, it } from "vitest";
import {
  playGameCatalog,
  playGameDefinition,
  playGameIdentity,
  playGames,
  playGamesForSport,
} from "./playRegistry";

const footballGamesExpected = [
  { id: "gm-football", route: "/football/gm-mode" },
  { id: "average-fan", route: "/football/average-fan" },
  { id: "millionaire", route: "/football/millionaire" },
  { id: "sports-feud", route: "/football/sports-feud" },
  { id: "draft-room", route: "/football/draft-room" },
  { id: "wheel-football", route: "/football/wheel" },
  { id: "higher-lower", route: "/football/higher-lower" },
  { id: "blind-rank", route: "/football/rank-five" },
  { id: "keep-cut", route: "/football/keep-cut" },
  { id: "wavelength", route: "/football/wavelength" },
  { id: "blind-resume", route: "/football/blind-resume" },
  { id: "hit-the-number", route: "/football/hit-the-number" },
  { id: "bar-trivia", route: "/football/bar-trivia" },
  { id: "who-am-i", route: "/football/who-am-i" },
  { id: "find-leader", route: "/football/find-leader" },
] as const;

describe("sport-aware Play registry", () => {
  it("preserves the existing UFC registry as the default Play surface", () => {
    expect(playGames).toEqual(playGamesForSport("ufc"));
    expect(playGames.every((game) => game.sport === "ufc")).toBe(true);
    expect(playGameDefinition("wavelength")).toBe(playGameDefinition("wavelength", "ufc"));
    expect(playGameDefinition("wavelength").route).toBe("/play/wavelength");
  });

  it("registers Football games on their canonical Football HQ routes", () => {
    const footballGames = playGamesForSport("football");
    expect(footballGames.map(({ id, route }) => ({ id, route }))).toEqual(footballGamesExpected);
    expect(footballGames).toHaveLength(15);

    for (const game of footballGames) {
      expect(playGameDefinition(game.id, "football")).toBe(game);
    }
  });

  it("keeps overlapping game ids collision-free through the sport-scoped identity", () => {
    const ufcWavelength = playGameIdentity("ufc", "wavelength");
    const footballWavelength = playGameIdentity("football", "wavelength");

    expect(ufcWavelength).toEqual({
      sport: "ufc",
      gameId: "wavelength",
      key: "ufc:wavelength",
    });
    expect(footballWavelength).toEqual({
      sport: "football",
      gameId: "wavelength",
      key: "football:wavelength",
    });
    expect(ufcWavelength.key).not.toBe(footballWavelength.key);
    expect(new Set(playGameCatalog.map((game) => `${game.sport}:${game.id}`)).size).toBe(playGameCatalog.length);
  });

  it("preserves shared challenge support while Football Who Am I joins Daily and direct challenges", () => {
    const footballGames = playGamesForSport("football");
    for (const game of footballGames.filter((candidate) => !["who-am-i", "draft-room", "wheel-football", "higher-lower", "average-fan", "millionaire", "sports-feud", "bar-trivia"].includes(candidate.id))) {
      expect(game.lineup).toMatchObject({
        defaultType: "replayable",
        supportedTypes: ["replayable", "curated"],
        replayBehavior: "new-lineup",
        challengeEligible: true,
        dailyEligible: false,
        streakEligible: false,
        reminderEligible: false,
        historyRecording: "casual-and-challenge",
      });
    }

    expect(playGameDefinition("draft-room", "football").availability).toBeUndefined();
    expect(playGameDefinition("draft-room", "football")).toMatchObject({
      route: "/football/draft-room",
      lineup: {
        defaultType: "curated",
        supportedTypes: ["curated"],
        replayBehavior: "same-curated-challenge",
        challengeEligible: true,
        dailyEligible: false,
        streakEligible: false,
        reminderEligible: false,
        historyRecording: "challenge-completion",
        completionState: "draft-room-complete",
        lineupSize: "variable",
      },
    });

    expect(playGameDefinition("wheel-football", "football")).toMatchObject({
      route: "/football/wheel",
      lineup: {
        defaultType: "curated",
        supportedTypes: ["curated"],
        replayBehavior: "same-curated-challenge",
        challengeEligible: true,
        dailyEligible: false,
        streakEligible: false,
        reminderEligible: false,
        historyRecording: "challenge-completion",
        completionState: "wheel-football-complete",
        lineupSize: 28,
      },
    });

    expect(playGameDefinition("higher-lower", "football")).toMatchObject({
      route: "/football/higher-lower",
      lineup: {
        defaultType: "curated",
        supportedTypes: ["curated"],
        replayBehavior: "same-curated-challenge",
        challengeEligible: true,
        dailyEligible: false,
        streakEligible: false,
        reminderEligible: false,
        historyRecording: "casual-and-challenge",
        completionState: "higher-lower-settled",
        lineupSize: 10,
      },
    });

    expect(playGameDefinition("who-am-i", "football").lineup).toMatchObject({
      defaultType: "replayable",
      supportedTypes: ["daily", "replayable"],
      replayBehavior: "new-lineup",
      challengeEligible: true,
      dailyEligible: true,
      streakEligible: true,
      reminderEligible: true,
      historyRecording: "official-daily-and-casual",
    });
  });
});