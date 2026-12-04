import { describe, expect, it } from "vitest";
import { challengeCadenceNote, challengePeriodLabel, isWeeklyChallengePeriod } from "./challengeCadencePresentation";
describe("Immediate Weekly Challenge transition", () => {
  it.each([
    ["2026-12-02","ufc-daily-v22-higher-lower-oct29"],
    ["2026-12-03","football-daily-v22-higher-lower-oct27"],
    ["2026-12-03","nba-daily-regular-v3-oct30-public"],
  ])("keeps %s open through Sunday", (day,version) => {
    expect(isWeeklyChallengePeriod(day,version)).toBe(true);
    expect(challengeCadenceNote(day,version)).toBe("Play through Sunday · new challenge Monday, Dec 7");
    expect(challengePeriodLabel(day,version)).toBe("Through Dec 6");
  });
  it("uses the weekly projection from Monday onward without relabeling unrelated history", () => {
    expect(challengeCadenceNote("2026-12-07","football-weekly-v1")).toBe("New every Monday · play all week");
    expect(challengePeriodLabel("2026-12-07","football-weekly-v1")).toBe("Week of Dec 7");
    expect(challengeCadenceNote("2026-12-02","football-daily-v22-higher-lower-oct27")).toBeNull();
    expect(challengeCadenceNote()).toBeNull();
  });
});
