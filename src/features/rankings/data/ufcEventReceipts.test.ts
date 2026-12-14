import { expect, it } from "vitest";
import receipts from "../../../../docs/rankings/ufc-event-receipts.json";
import { canonicalRankingInputs } from "./rankingInputs";

it("links each published UFC appearance to exactly one ranked fight", () => {
  const seen = new Set<string>();
  for (const [key, card] of Object.entries(receipts)) {
    expect(key).toMatch(/^event\/[a-z0-9-]+$/);
    expect(card.fingerprint).toMatch(/^[a-f0-9]{64}$/);
    for (const [slug, id] of Object.entries(card.fights)) {
      const fighter = canonicalRankingInputs.fighters.find((row) => row.presentation.slug === slug);
      const linked = fighter?.facts.fights.filter((fight) => fight.id === id);
      expect(linked, key).toHaveLength(1);
      expect(linked?.[0].date).toBe(card.date);
      expect(seen.has(slug + "/" + id)).toBe(false);
      seen.add(slug + "/" + id);
    }
  }
});
