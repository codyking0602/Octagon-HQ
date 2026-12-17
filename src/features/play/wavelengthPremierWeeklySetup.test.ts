import { describe, expect, it } from "vitest";
import { footballWavelengthPlayableClues } from "../back-room/footballWavelengthModel";
import { nbaWavelengthClues } from "../nba/nbaWavelengthCatalog";
import { advanceNbaWavelengthLeanDailyRuntime } from "../nba/nbaDailyGameplayCore";
import { approvedWavelengthCatalog } from "./wavelengthCatalog";
import { advanceFootballWavelengthDailyRuntime } from "./footballWavelengthDailyAdvance";
import { advanceUfcWavelengthOnlyDailyRuntime } from "./ufcDailyActionCore";
import { PREMIER_WAVELENGTH_POLICY, type PremierWavelengthSport } from "./wavelengthPremierFrozen";
import { buildApprovedWavelengthWeeklySetup, premierWavelengthCanonicalCatalogVersion } from "./wavelengthPremierWeeklySetup";
import type { OfficialDailyRuntimeContext } from "./todaysChallengeRuntime";

const sportFixtures = [
  ["ufc", approvedWavelengthCatalog, advanceUfcWavelengthOnlyDailyRuntime],
  ["football", footballWavelengthPlayableClues, advanceFootballWavelengthDailyRuntime],
  ["nba", nbaWavelengthClues, advanceNbaWavelengthLeanDailyRuntime],
] as const;
const day = "2027-01-04";
const fixtures = (sport: PremierWavelengthSport, ids: string[]) => ({
  items: ids.map(id => ({ id, factKey: "fixture:" + id, sourceRef: "fixture-source", certification: "approved" as const })),
  receipt: {
    reference: "test-only-calibration-receipt", policy: PREMIER_WAVELENGTH_POLICY,
    sport, catalog: premierWavelengthCanonicalCatalogVersion(sport), clueIds: ids,
    releaseNonce: "4a".repeat(32),
  },
});

describe("frozen Premier Weekly Wavelength", () => {
  it.each(sportFixtures)("%s stays in the exact private pool, preserving reveal, answer handoff and average", (sport, catalog, step) => {
    // Fixtures prove serialization; catalog entries here are NOT a release approval.
    const ids = catalog.filter((_, index) => index % 2 === 0).map(c => c.id);
    const { items, receipt } = fixtures(sport, ids);
    const schedule = sport + "-weekly-premier-v1";
    const pub = buildApprovedWavelengthWeeklySetup(sport, day, schedule, items, receipt);
    expect(buildApprovedWavelengthWeeklySetup(sport, day, schedule, items, receipt)).toEqual(pub);
    const context: OfficialDailyRuntimeContext = {
      gameType: "wavelength", setupKey: pub.setupKey, publicSetup: pub.publicSetup,
      revealSetup: pub.revealSetup, privateSetupEvidence: pub.privateSetupEvidence,
      privateGradingEvidence: pub.privateGradingEvidence, submissionState: {},
      publicState: pub.publicSetup.initial_state as Record<string, unknown>,
    };
    const children = pub.privateSetupEvidence.rounds as { private_setup_evidence: Record<string, unknown> }[];
    const [first, second] = children.map(c => c.private_setup_evidence);
    expect(first!.opening_clue_id).not.toBe(second!.opening_clue_id);
    expect(first!.target).not.toBe(second!.target);
    expect(first!.premier_wavelength_pool).toEqual(second!.premier_wavelength_pool);
    expect(JSON.stringify(pub.publicSetup)).not.toMatch(/target|rating|calibrationRef|premier_wavelength_pool/);
    expect(pub.revealSetup.rounds).toEqual([{}, {}]);
    let ctx = structuredClone(context);
    for (let round = 0; round < 2; round++) {
      const current = round === 0 ? first! : second!;
      const target = Number(current.target);
      for (const guess of [1, 100, 50, round === 0 ? target : target > 90 ? target - 10 : target + 10]) {
        const result = step(ctx as never, { guess });
        ctx = { ...ctx, publicState: result.publicState, submissionState: result.submissionState };
        const active = result.publicState.active_round as { reveal?: unknown; clues?: { id: string }[] };
        expect((active?.clues ?? []).every(c => ids.includes(c.id))).toBe(true);
      }
      if (round === 0) {
        expect(ctx.publicState.handoff_pending).toBe(true);
        expect(() => step(ctx as never, { guess: 12 })).toThrow();
        const result = step(ctx as never, { type: "next_game" });
        ctx = {...ctx, publicState: result.publicState, submissionState: result.submissionState};
        const corrupt = structuredClone(ctx);
        const saved = corrupt.submissionState.rounds as { clue_ids: string[] }[];
        saved[0]!.clue_ids[2] = "not-in-approved-pool";
        expect(() => step(corrupt as never, { guess: 50 })).toThrow(/previous game evidence/);
      }
    }
    expect(ctx.publicState.round_scores).toEqual([100, 80]);
    expect(ctx.publicState.score).toBe(90);
    const rounds = ctx.submissionState.rounds as { clue_ids: string[] }[];
    expect(new Set(rounds.flatMap(r => r.clue_ids)).size).toBe(8);
    for (const [round, saved] of rounds.entries()) {
      expect(saved.clue_ids).toHaveLength(4);
      expect(saved.clue_ids.every(id => ids.includes(id))).toBe(true);
      expect(saved.clue_ids).not.toContain(children[1 - round]!.private_setup_evidence.opening_clue_id);
    }

    const tampered = structuredClone(context);
    const evidence = (tampered.privateSetupEvidence.rounds as typeof children)[0]!.private_setup_evidence;
    delete evidence.premier_wavelength_pool;
    expect(() => step(tampered as never, { guess: 50 })).toThrow(/Premier Wavelength/);
    expect(() => buildApprovedWavelengthWeeklySetup(sport, day, schedule, items.slice(1), receipt)).toThrow(/receipt/);
  });

  it("requires private entropy and does not return the nonce or targets in either initial projection", () => {
    const ids = approvedWavelengthCatalog.map(x=>x.id);
    const {items,receipt}=fixtures("ufc",ids);
    const schedule="ufc-weekly-premier-v1";
    const a=buildApprovedWavelengthWeeklySetup("ufc",day,schedule,items,receipt);
    const b=buildApprovedWavelengthWeeklySetup("ufc",day,schedule,items,{...receipt,releaseNonce:"bc".repeat(32)});
    expect(a.setupKey).toBe(b.setupKey);
    expect(a.privateGradingEvidence).not.toEqual(b.privateGradingEvidence);
    expect(JSON.stringify(a.publicSetup)).not.toContain(receipt.releaseNonce);
    expect(JSON.stringify(a.privateSetupEvidence)).not.toContain(receipt.releaseNonce);
    expect(JSON.stringify(a.publicSetup)).not.toMatch(/"target"|"seed"|releaseNonce/);
    expect(()=>buildApprovedWavelengthWeeklySetup("ufc",day,schedule,items,{...receipt,releaseNonce:"too-short"})).toThrow(/receipt/);
  });

  it("rejects exact-list certification for retired UFC clues and conflicting fact keys", () => {
    const ids = approvedWavelengthCatalog.map(x => x.id);
    const withRetired = fixtures("ufc", [...ids, "wl-fighter-skill-005"]);
    expect(() => buildApprovedWavelengthWeeklySetup("ufc", day, "ufc-weekly-premier-v1", withRetired.items, withRetired.receipt)).toThrow(/retired/);
    const dup = fixtures("ufc", ids);
    dup.items[0]!.factKey = dup.items[1]!.factKey;
    expect(() => buildApprovedWavelengthWeeklySetup("ufc", day, "ufc-weekly-premier-v1", dup.items, dup.receipt)).toThrow(/overlapping/);
  });
});
