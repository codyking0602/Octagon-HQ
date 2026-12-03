import { describe, expect, it } from "vitest";
import { challengeCadenceNote, challengePeriodLabel } from "./challengeCadencePresentation";

describe("Weekly Challenge transition copy", () => {
  it("explains the remaining legacy rotations including the UFC board spanning December 1", () => {
    for (const day of ["2026-11-30", "2026-12-02", "2026-12-06"]) {
      expect(challengeCadenceNote(day, "football-daily-v22")).toBe("Previous rotation ends Dec 6 · weekly starts Dec 7");
    }
  });
  it("uses the weekly projection, not a guessed local reset", () => {
    expect(challengeCadenceNote("2026-12-07", "football-weekly-v1")).toBe("New every Monday · play all week");
    expect(challengePeriodLabel("2026-12-07", "football-weekly-v1")).toBe("Week of Dec 7");
    expect(challengePeriodLabel("2026-12-02", "football-daily-v22")).toBe("Wed, Dec 2");
  });
  it("does not relabel historical or missing boards", () => {
    expect(challengeCadenceNote("2026-10-30", "ufc-daily-v22")).toBeNull();
    expect(challengeCadenceNote()).toBeNull();
    expect(challengeCadenceNote("2026-12-07", "future-special-v1")).toBeNull();
  });
});
