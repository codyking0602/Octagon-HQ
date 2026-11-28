import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { playGameDefinition, playGamesForSport } from "./playRegistry";

const router = readFileSync("src/app/router.tsx", "utf8");

describe("Average Fan Daily and Casual registry", () => {
  it("keeps Football and UFC Average Fan registered for Daily with Casual replay", () => {
    const football = playGameDefinition("average-fan", "football");
    const ufc = playGameDefinition("average-fan", "ufc");

    expect(football.route).toBe("/football/average-fan");
    expect(ufc.route).toBe("/play/average-fan");

    for (const game of [football, ufc]) {
      expect(game.availability).toBeUndefined();
      expect(game.lineup.defaultType).toBe("replayable");
      expect(game.lineup.supportedTypes).toEqual(["daily", "replayable"]);
      expect(game.lineup.replayBehavior).toBe("new-lineup");
      expect(game.lineup.lineupSize).toBe(10);
      expect(game.lineup.completionState).toBe("average-fan-settled");
      expect(game.lineup.dailyEligible).toBe(true);
      expect(game.lineup.challengeEligible).toBe(false);
      expect(game.lineup.streakEligible).toBe(true);
      expect(game.lineup.reminderEligible).toBe(true);
      expect(game.lineup.historyRecording).toBe("official-daily");
    }
  });

  it("keeps Average Fan in the public Casual game registries", () => {
    expect(playGamesForSport("football").some((game) => game.id === "average-fan")).toBe(true);
    expect(playGamesForSport("ufc").some((game) => game.id === "average-fan")).toBe(true);
  });

  it("opens public Casual access while preserving the Daily route and hidden owner preview", () => {
    expect(router).toContain('path: "play/average-fan", element: <TodayChallengeGameRoute gameType="average_fan" casual={<AverageFanPrototypePage lockedSport="ufc" />} />');
    expect(router).toContain('path: "play/average-fan-preview", element: <OwnerAverageFanDailyPreviewPage />');
    expect(router).toContain('path: "football/average-fan"');
  });
});
