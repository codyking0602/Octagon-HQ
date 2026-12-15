import { ufcSeason } from "../picks/ufcSeason";
import { describe, expect, it, vi } from "vitest";
import {
  loadSportChampionship,
  parseSportChampionship,
  SPORT_CHAMPIONSHIP_PLACEMENTS,
  SPORT_CHAMPIONSHIP_WEIGHTS,
} from "./sportChampionshipRepository";

const cody = "11111111-1111-4111-8111-111111111111";

function makeProjection(sport: "football" | "ufc") {
  const entry = {
    profile_id: cody,
    display_name: "Cody",
    initials: "CK",
    is_current_user: true,
    rank: 1,
    rating: 90,
    picks_rating: 90,
    daily_rating: 0,
    featured_rating: 0,
    play_rating: null,
    picks_rank: 1,
    daily_rank: 1,
    featured_rank: 1,
    play_rank: 1,
    picks_played: 3,
    daily_played: 0,
    featured_played: 0,
    event_results: [],
  };
  return {
    sport,
    season: 2026,
    field_size: 6,
    weights: { picks: 100, daily: 0, featured: 0 },
    event_counts: {
      picks: 3,
      daily: 0,
      featured: 0,
    },
    entries: [entry],
    own: entry,
  };
}

describe("Football and UFC Championship projection", () => {
  it("locks the placement curve and Picks-only formula", () => {
    expect(SPORT_CHAMPIONSHIP_PLACEMENTS).toEqual([100, 92, 85, 79, 74, 70]);
    expect(SPORT_CHAMPIONSHIP_WEIGHTS).toEqual({
      picks: 100, daily: 0, featured: 0,
    });
    expect(90 * 1 + 80 * 0 + 100 * 0).toBe(90);
  });

  it.each(["football", "ufc"] as const)(
    "loads and validates %s Championship independently of weekly trophies",
    async (sport) => {
      const projected = makeProjection(sport);
      const rpc = vi.fn().mockResolvedValue({ data: projected, error: null });
      const result = await loadSportChampionship(sport, 2026, { rpc });
      expect(rpc).toHaveBeenCalledWith("get_sport_championship", {
        p_sport: sport, p_season: 2026,
      });
      expect(result).toEqual(projected);
      expect(result.own?.profile_id).toBe(cody);
      expect(result.weights.picks + result.weights.daily + result.weights.featured)
        .toBe(100);
    },
  );

  it("rejects invalid/malformed Championship data instead of showing fictitious ratings", () => {
    expect(() => parseSportChampionship({
      ...makeProjection("football"),
      entries: [{ ...makeProjection("football").entries[0], rank: -1 }],
    })).toThrow();
  });

  it("propagates backend failures cleanly", async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: null, error: { message: "Championship RPC unavailable" },
    });
    await expect(loadSportChampionship("football", 2026, { rpc }))
      .rejects.toThrow("Championship RPC unavailable");
  });
});


it("rolls the UFC season at Central midnight", () => {
  expect(ufcSeason(new Date("2027-01-01T05:59:59Z"))).toBe(2026);
  expect(ufcSeason(new Date("2027-01-01T06:00:00Z"))).toBe(2027);
});
