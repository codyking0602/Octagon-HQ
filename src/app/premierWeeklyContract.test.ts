import { describe, expect, it } from "vitest";
import {
  assertPremierWeeklyManifest, PREMIER_WEEKLY_ROTATION,
  premierWeeklyCentralDay, premierWeeklySlotForDescriptor, type PremierWeeklyGame,
  type PremierWeeklyItem, type PremierWeeklyLeague, type PremierWeeklyManifest,
  type PremierWeeklyVersion,
} from "../../supabase/functions/daily-challenge-runtime/premierWeeklyContract";

const groups: Record<PremierWeeklyGame, Record<string, number>> = {
  millionaire: { q1: 1, q2: 1, q3: 1, q4: 1, q5: 1, q6: 1, q7: 1, q8: 1 },
  average_fan: { grade2: 2, grade3: 2, grade4: 2, grade5: 2, final: 1 },
  sports_feud: { main: 2, fast: 5 },
  bar_trivia: { round1: 3, round2: 3, round3: 3, lastCall: 1 },
  who_am_i: { round1: 10, round2: 10 },
  wavelength: { cluePool: 8 },
  find_leader: { round1: 1, round2: 1 },
  higher_lower: { round1: 10, round2: 10 },
};
function fixture(version: PremierWeeklyVersion) {
  const anchorMonday = "2027-01-04";
  const football = version.startsWith("football");
  const rotation = football ? [...PREMIER_WEEKLY_ROTATION, ...PREMIER_WEEKLY_ROTATION] : PREMIER_WEEKLY_ROTATION;
  const seen = new Map<PremierWeeklyGame, number>();
  const slots = rotation.map((game, index) => {
    const occurrence = seen.get(game) ?? 0;
    seen.set(game, occurrence + 1);
    const league: PremierWeeklyLeague = football ? occurrence % 2 === 0 ? "nfl" : "cfb"
      : version.startsWith("ufc") ? "ufc" : "nba";
    const content = Object.fromEntries(Object.entries(groups[game]).map(([group, count]) => [
      group, Array.from({length: count}, (_, i): PremierWeeklyItem => ({
        id: `${index}-${group}-${i}`, factKey: `fact-${index}-${group}-${i}`,
        sourceRef: "fixture", certification: "approved",
      })),
    ]));
    return {game, league, groups: content};
  });
  return {version, anchorMonday, slots, certificationRef: "fixture"} satisfies PremierWeeklyManifest;
}
describe("Premier Weekly server-side contract", () => {
  it.each(["ufc-weekly-premier-v1", "football-weekly-premier-v1", "nba-weekly-premier-v1"] as const)(
    "binds every exact approved slot for %s", (version) => {
      const m = fixture(version);
      for (const [ix, {game}] of m.slots.entries()) {
        const centralDay = new Date(Date.UTC(2027, 0, 4 + ix * 7)).toISOString().slice(0, 10);
        expect(premierWeeklySlotForDescriptor(m, {centralDay, expectedGame: game, scheduleVersion: m.version})).toBe(m.slots[ix]);
      }
    },
  );

  it("does not wrap, substitute, or accept a non-Monday", () => {
    const m = fixture("ufc-weekly-premier-v1");
    for (const [centralDay, expectedGame, scheduleVersion] of [
      ["2026-12-28", "millionaire", m.version],
      ["2027-01-05", "millionaire", m.version],
      ["2027-01-04", "find_leader", m.version],
      ["2027-01-04", "millionaire", "ufc-weekly-v1"],
      ["2027-03-29", "millionaire", m.version],
      ["2027-02-30", "millionaire", m.version],
    ] as const) {
      expect(() => premierWeeklySlotForDescriptor(m, {centralDay, expectedGame, scheduleVersion})).toThrow();
    }
  });

  it("uses calendar boundaries in Chicago on both sides of daylight savings", () => {
    expect(premierWeeklyCentralDay(new Date("2027-03-08T05:59:59Z"))).toBe("2027-03-07");
    expect(premierWeeklyCentralDay(new Date("2027-03-08T06:00:00Z"))).toBe("2027-03-08");
    expect(premierWeeklyCentralDay(new Date("2027-03-15T04:59:59Z"))).toBe("2027-03-14");
    expect(premierWeeklyCentralDay(new Date("2027-03-15T05:00:00Z"))).toBe("2027-03-15");
  });

  it("rejects wrong-league, malformed, or empty approval records", () => {
    for (const change of [
      (m: ReturnType<typeof fixture>) => { m.slots[0]!.league = "cfb"; },
      (m: ReturnType<typeof fixture>) => { m.slots[0]!.groups.q8 = []; },
      (m: ReturnType<typeof fixture>) => { m.slots[0]!.groups.q1 = [{...m.slots[0]!.groups.q1![0]!, sourceRef: ""}]; },
      (m: ReturnType<typeof fixture>) => { m.slots.pop(); },
      (m: ReturnType<typeof fixture>) => { m.certificationRef = ""; },
    ]) {
      const m = fixture("ufc-weekly-premier-v1");
      change(m);
      expect(() => assertPremierWeeklyManifest(m)).toThrow();
    }
  });

  it("accepts a reordered cycle with the same weights but refuses a third Tier 1 slot", () => {
    const m = fixture("nba-weekly-premier-v1");
    const first = m.slots[0]!;
    m.slots[0] = m.slots[1]!;
    m.slots[1] = first;
    expect(() => assertPremierWeeklyManifest(m)).not.toThrow();
    m.slots[4] = {
      ...first,
      groups: Object.fromEntries(Object.entries(first.groups).map(([name, items]) => [
        name, items.map((item) => ({...item, id: `new-${item.id}`, factKey: `new-${item.factKey}`})),
      ])),
    };
    expect(() => assertPremierWeeklyManifest(m)).toThrow(/wrong game/);
  });

  it("keeps shared Football to one board a week and requires both complete league slates", () => {
    const m = fixture("football-weekly-premier-v1");
    expect(m.slots).toHaveLength(24);
    expect(m.slots.filter(({league}) => league === "nfl")).toHaveLength(12);
    expect(m.slots.filter(({league}) => league === "cfb")).toHaveLength(12);
    for (const slot of m.slots) slot.league = "nfl";
    expect(() => assertPremierWeeklyManifest(m)).toThrow(/wrong game or league/);
  });

  it("rejects reused IDs and semantic facts across different games", () => {
    for (const key of ["factKey", "id"] as const) {
      const m = fixture("football-weekly-premier-v1");
      const copyKey = m.slots[0]!.groups.q1![0]![key];
      const item = m.slots[1]!.groups.grade2![0]!;
      m.slots[1]!.groups.grade2![0] = {...item, [key]: copyKey};
      expect(() => assertPremierWeeklyManifest(m)).toThrow(/overlapping/);
    }
  });
});
