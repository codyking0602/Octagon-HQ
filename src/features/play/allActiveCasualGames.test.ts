import { describe, it, expect } from "vitest";
import { playLandingGameIds } from "./PlayLandingPresentation";
import { FOOTBALL_APPROVED_WEIGHTED_CYCLE, UFC_APPROVED_WEIGHTED_CYCLE } from "./dailyChallengeRotation";
import { NBA_CASUAL_GAME_TYPES, NBA_DAILY_WEIGHTED_CYCLE } from "../nba/nbaDailySchedule";
import { buildSportsFeudCasualPack } from "./sportsFeudDailyBanks";
import { buildMillionaireCasualRun } from "./millionaireDailyRuntime";

describe("public casual coverage", () => {
  it("includes every active Daily game without reactivating historical retired games", () => {
    for (const [sport, cycle] of [["football", FOOTBALL_APPROVED_WEIGHTED_CYCLE], ["ufc", UFC_APPROVED_WEIGHTED_CYCLE]] as const) {
      const ids = playLandingGameIds(sport);
      for (const game of new Set(cycle)) expect(ids).toContain(game.replaceAll("_", "-"));
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids).not.toContain("20-questions");
    }
    expect(new Set(NBA_CASUAL_GAME_TYPES)).toEqual(new Set(NBA_DAILY_WEIGHTED_CYCLE));
  });
  it.each(["ufc", "nfl", "cfb"] as const)("builds independent complete %s boards", league => {
    const first = buildSportsFeudCasualPack(league, "casual-a");
    const second = buildSportsFeudCasualPack(league, "casual-b");
    expect(first.mainBoards).toHaveLength(2);
    expect(first.fastMoney).toHaveLength(5);
    expect(first.mainBoards.map(q => q.id).concat(first.fastMoney.map(q => q.id))).not.toEqual(second.mainBoards.map(q => q.id).concat(second.fastMoney.map(q => q.id)));
    const run = buildMillionaireCasualRun(league, "casual-a");
    expect(run).toHaveLength(8);
    expect(run.map(q => q.id)).not.toEqual(buildMillionaireCasualRun(league, "casual-b").map(q => q.id));
  });
});
