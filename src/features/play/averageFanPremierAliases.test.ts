import { describe, expect, it } from "vitest";
import { AVERAGE_FAN_CONTENT_BANKS } from "../games/averageFanContentBanks";
import { averageFanAnswersMatch } from "../games/averageFanEngine";

describe("Average Fan question-scoped editorial aliases", () => {
  it.each([
    ["nfl", "average-fan:nfl:00-xo:nickel:short", ["nickel defense", "nickel package", "nickel personnel"], ["dime", "quarter"]],
    ["cfb", "average-fan:cfb:tradition:renegade:short", ["FSU", "Florida State Seminoles"], ["Florida", "Miami"]],
    ["cfb", "average-fan:cfb:authored:00-g5:stanford-usc-2007:short", ["Southern California", "USC Trojans"], ["South Carolina", "Trojans"]],
  ] as const)("accepts equivalent, not ambiguous, answers for %s %s", (sport, id, good, wrong) => {
    const q = AVERAGE_FAN_CONTENT_BANKS[sport].find((row) => row.id === id);
    expect(q?.format).toBe("short-answer");
    for (const value of good) expect(averageFanAnswersMatch(q!, value), value).toBe(true);
    for (const value of wrong) expect(averageFanAnswersMatch(q!, value), value).toBe(false);
  });
});
