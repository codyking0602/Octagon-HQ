import { expect, it } from "vitest";
import { canonicalRankingInputs, historicalRankingMigrationInputs } from "./rankingInputs";
import receipts from "../../../../docs/rankings/ufc-event-receipts.json";

it("reconciles every UFC 335 receipt with a single ledger result and only earned win credits", () => {
  const receipt = receipts["event/ufc-335"];
  const affected = canonicalRankingInputs.fighters.filter((fighter) =>
    fighter.facts.fights.some((fight) => fight.date === receipt.date));
  expect(affected.map((fighter) => fighter.presentation.slug).sort()).toEqual(Object.keys(receipt.fights).sort());
  for (const [slug, id] of Object.entries(receipt.fights)) {
    const fighter = affected.find((entry) => entry.presentation.slug === slug)!;
    const original = historicalRankingMigrationInputs.fighters.find((entry) => entry.fighter === fighter.fighter)!;
    const fights = fighter.facts.fights.filter((fight) => fight.id === id);
    expect(fights).toHaveLength(1);
    expect(fights[0].championshipType).toBe("none");
    const credits = fighter.judgments.opponentQuality.inputs.filter((entry) => entry.fightId === id);
    if (slug === "diego-lopes") {
      expect(original).toBeUndefined();
      expect(fighter.judgments.championship.inputs).toEqual([]);
      expect(credits.map((entry) => entry.finalCredit)).toEqual([1]);
      continue;
    }
    expect(fighter.judgments.championship).toEqual(original.judgments.championship);
    expect(fighter.judgments.apex).toEqual(original.judgments.apex);
    expect(fighter.facts.primeWindow).toEqual(original.facts.primeWindow);
    expect(credits.map((entry) => entry.finalCredit)).toEqual(
      slug === "alex-pereira" ? [1] : slug === "brandon-moreno" ? [0.65] : [],
    );
  }
});
