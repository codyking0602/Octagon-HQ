import { footballCalendar } from "./footballTime";
import { describe, expect, it } from "vitest";
import { recentFinal } from "./PicksLanding";

describe("Picks result window", () => {
  it("leaves the UFC recap after exactly 48 hours, even across midnight", () => {
    const event = { completedAt: "2026-11-01T04:28:00Z" };
    const start = Date.parse(event.completedAt);
    expect(recentFinal(event, start - 1)).toBe(false);
    expect(recentFinal(event, start)).toBe(true);
    expect(recentFinal(event, start + 48 * 3600000 - 1)).toBe(true);
    expect(recentFinal(event, start + 48 * 3600000)).toBe(false);
    expect(recentFinal(undefined, start)).toBe(false);
    expect(recentFinal({ completedAt: "" }, start)).toBe(false);
  });
});

it("keeps Monday results into Tuesday and uses the previous season through July in Chicago", () => {
  expect(footballCalendar(new Date("2027-01-05T18:00Z"))).toEqual({ season: 2026, offseason: false });
  expect(footballCalendar(new Date("2027-03-01T06:00Z"))).toEqual({ season: 2026, offseason: true });
  expect(footballCalendar(new Date("2027-08-01T04:59Z"))).toEqual({ season: 2026, offseason: true });
  expect(footballCalendar(new Date("2027-08-01T05:00Z"))).toEqual({ season: 2027, offseason: false });
});
