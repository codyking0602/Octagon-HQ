import { describe, expect, it } from "vitest";
import {
  challengePlayRoute,
} from "../challenges/challengeRuntime";
import {
  challengeResultScoreLabel,
} from "../challenges/ChallengeResultDetails";
import type { ChallengeJson, PlayChallenge } from "../challenges/challengeModel";
import { playGameDefinition, playGamesForSport, type PlayGameId } from "./playRegistry";

const footballChallengeGames: readonly { id: PlayGameId; route: string }[] = [
  { id: "higher-lower", route: "/football/higher-lower" },
  { id: "blind-rank", route: "/football/rank-five" },
  { id: "keep-cut", route: "/football/keep-cut" },
  { id: "wavelength", route: "/football/wavelength" },
  { id: "blind-resume", route: "/football/blind-resume" },
  { id: "hit-the-number", route: "/football/hit-the-number" },
  { id: "who-am-i", route: "/football/who-am-i" },
  { id: "find-leader", route: "/football/find-leader" },
];

function challenge(
  gameId: PlayGameId,
  route: string,
  overrides: Partial<PlayChallenge> = {},
): PlayChallenge {
  return {
    code: "FB1234",
    gameId,
    gameVersion: `football-${gameId}-v1`,
    gameTitle: `Football ${gameId}`,
    summary: "Football challenge",
    creatorId: "creator",
    recipientId: "recipient",
    playUrl: `https://octagon.hq-app.workers.dev${route}`,
    setup: {},
    creatorResult: {},
    responderResult: null,
    openedAt: null,
    completedAt: null,
    declinedAt: null,
    createdAt: "2026-08-23T00:00:00.000Z",
    ...overrides,
  } as PlayChallenge;
}

describe("Football standalone challenge integration parity", () => {
  it("keeps public Football challenge games challenge-capable while 20 Questions stays retired", () => {
    const games = playGamesForSport("football");
    const challengeGames = games.filter((game) => game.lineup.challengeEligible);
    expect(challengeGames.map((game) => game.id)).toEqual([
      "gm-football", "average-fan", "millionaire", "sports-feud",
      "draft-room", "wheel-football",
      ...footballChallengeGames.slice(0, 6).map((game) => game.id),
      "bar-trivia", ...footballChallengeGames.slice(6).map((game) => game.id),
    ]);

    const draftRoom = playGameDefinition("draft-room", "football");
    expect(draftRoom.lineup).toMatchObject({
      supportedTypes: ["curated"],
      historyRecording: "challenge-completion",
      dailyEligible: false,
      streakEligible: false,
      reminderEligible: false,
    });

    const wheel = playGameDefinition("wheel-football", "football");
    expect(wheel.lineup).toMatchObject({
      supportedTypes: ["curated"],
      historyRecording: "challenge-completion",
      dailyEligible: false,
      streakEligible: false,
      reminderEligible: false,
    });

    for (const game of challengeGames.filter((candidate) => !["draft-room", "wheel-football", "who-am-i", "average-fan", "millionaire", "sports-feud", "bar-trivia"].includes(candidate.id))) {
      expect(game.lineup.supportedTypes).toContain("curated");
      expect(game.lineup.historyRecording).toBe("casual-and-challenge");
      expect(game.lineup.dailyEligible).toBe(false);
      expect(game.lineup.streakEligible).toBe(false);
      expect(game.lineup.reminderEligible).toBe(false);
    }

    expect(playGameDefinition("who-am-i", "football").lineup).toMatchObject({
      supportedTypes: ["daily", "replayable"],
      challengeEligible: true,
      dailyEligible: true,
      streakEligible: true,
      reminderEligible: true,
      historyRecording: "official-daily-and-casual",
    });

    expect(games.map((game) => game.id)).not.toContain("20-questions");
    expect(playGameDefinition("20-questions", "football").availability).toBe("retired");
  });

  it("routes every Football profile challenge back into its canonical Football HQ game", () => {
    for (const game of footballChallengeGames) {
      const routed = challengePlayRoute(challenge(game.id, game.route));
      const expectedParam = game.id === "find-leader" ? "challenge=FB1234" : "match=FB1234";
      expect(routed).toBe(`${game.route}?${expectedParam}`);
    }
  });

  it("routes The GM into its public server-owned match URL", () => {
    expect(challengePlayRoute(challenge("gm-football", "/football/gm-mode")))
      .toBe("/football/gm-mode?match=FB1234");
  });

  it("routes Wheel of Football into its turn-based match URL", () => {
    expect(challengePlayRoute(challenge("wheel-football", "/football/wheel")))
      .toBe("/football/wheel?match=FB1234");
  });

  it("preserves the sealed-bid Draft Room auction URL through Challenge Center routing", () => {
    expect(challengePlayRoute(challenge(
      "draft-room",
      "/football/draft-room?auction=11111111-1111-1111-1111-111111111111",
    ))).toBe(
      "/football/draft-room?auction=11111111-1111-1111-1111-111111111111&match=FB1234",
    );
  });

  it("uses the sport-aware registry route when a stored play URL is missing", () => {
    expect(challengePlayRoute(challenge("wavelength", "/football/wavelength", {
      playUrl: "",
    }))).toBe("/football/wavelength?match=FB1234");

    expect(challengePlayRoute(challenge("wavelength", "/play/wavelength", {
      gameVersion: "wavelength-v2",
      playUrl: "",
    }))).toBe("/play/wavelength?match=FB1234");
  });

  it("canonicalizes previously stored Back Room Football URLs without a second route owner", () => {
    expect(challengePlayRoute(challenge("wavelength", "/back-room/football/wavelength")))
      .toBe("/football/wavelength?match=FB1234");
    expect(challengePlayRoute(challenge("find-leader", "/back-room/football/find-leader")))
      .toBe("/football/find-leader?challenge=FB1234");
  });

  it("formats Football Blind Resume scores as the shared 100-point contract", () => {
    const result = {
      score: 83,
      record: { wins: 4, losses: 1 },
    } as ChallengeJson;
    expect(challengeResultScoreLabel(
      challenge("blind-resume", "/football/blind-resume"),
      result,
    )).toBe("83/100 · 4-1");
  });
});