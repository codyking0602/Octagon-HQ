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

  it.each(["ufc", "football", "nba"])("labels the exact Premier Monday period for %s", (sport) => {
    const version = `${sport}-weekly-premier-v1`;
    expect(isWeeklyChallengePeriod("2027-01-04", version)).toBe(true);
    expect(challengeCadenceNote("2027-01-04", version)).toBe("New every Monday · play all week");
    expect(challengePeriodLabel("2027-01-04", version)).toBe("Week of Jan 4");
  });

  it("does not infer a weekly period from an unknown Premier version", () => {
    expect(isWeeklyChallengePeriod("2027-01-04", "football-weekly-premier-v0")).toBe(false);
  });
});
