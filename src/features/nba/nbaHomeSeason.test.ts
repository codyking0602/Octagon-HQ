import { describe, expect, it } from "vitest";
import { NBA_CUP_HOME_END, nbaCupHomeVisible } from "./nbaHomeSeason";
describe("NBA Home Cup expiry", () => {
  it("keeps results through Dec 31 Central and hides the row at New Year", () => {
    expect(nbaCupHomeVisible(NBA_CUP_HOME_END - 1)).toBe(true);
    expect(nbaCupHomeVisible(NBA_CUP_HOME_END)).toBe(false);
    expect(nbaCupHomeVisible(Date.parse("2027-02-01T00:00:00-06:00"))).toBe(false);
  });
});
