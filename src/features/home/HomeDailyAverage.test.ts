import homeSource from "./HomeEntries.tsx?raw";
import { describe, expect, it } from "vitest";
import { dailyOfficialDisplayScore, dailyTwoGameOfficialAverageScore } from "../play/DailyTwoGameStatus";
import type { TodayChallengeProjection } from "../play/todayChallengeRepository";

describe("Home Daily two-game official average", () => {
  it("uses both saved game scores instead of the last completed game's score", () => {
    const projection = {
      gameType: "find_leader", centralDay: "2026-10-27",
      officialAttempt: { normalizedScore: 100, publicResult: {} },
      publicState: {
        format_version: "daily-two-game-average-v1",
        complete: true,
        round_index: 1,
        round_scores: [10, 100],
      },
    } as unknown as TodayChallengeProjection;
    expect(dailyTwoGameOfficialAverageScore(projection)).toBe(55);
    expect(dailyOfficialDisplayScore(projection, 55)).toBe(55);
    const source = homeSource;
    expect(source).toContain("dailyOfficialDisplayScore(projection, own?.normalizedScore)");
    expect(source).toContain("own?.normalizedScore");
    expect(source).toContain("score + \"/100\"");
    expect(source).not.toContain("<strong>{attempt.normalizedScore}<small>/100</small></strong>");
  });
});
