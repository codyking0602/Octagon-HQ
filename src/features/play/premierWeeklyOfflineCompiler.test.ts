import { describe, expect, it } from "vitest";
import type { PremierWeeklySlot } from "../../../supabase/functions/daily-challenge-runtime/premierWeeklyContract";
import { buildBarTriviaRun } from "../games/barTriviaEngine";
import { NBA_BAR_TRIVIA_QUESTION_BANK } from "../nba/nbaBarTriviaQuestionBank";
import { buildPremierWeeklyOfflineBoard, compilePremierWeeklyRelease, premierWeeklyDigest } from "./premierWeeklyOfflineCompiler";

const nbaWeek: PremierWeeklySlot = (() => {
  const rows = buildBarTriviaRun(NBA_BAR_TRIVIA_QUESTION_BANK, "nba", {
    random: () => 0.31, currentEventTarget: 0, now: "2027-01-04",
  }).map(q => ({ id: q.id, factKey: q.id, sourceRef: "test-only", certification: "approved" as const }));
  return {
    game: "bar_trivia", league: "nba",
    groups: { round1: rows.slice(0,3), round2: rows.slice(3,6), round3: rows.slice(6,9), lastCall: rows.slice(9) },
  };
})();

describe("offline Premier Weekly board compiler", () => {
  it("binds exact canonical IDs through the NBA Bar Trivia serializer", () => {
    const built = buildPremierWeeklyOfflineBoard(nbaWeek, "nba", "2027-01-04", "nba-weekly-premier-v1", 0);
    const ids = Object.values(nbaWeek.groups).flat().map(row => row.id).sort();
    expect(built.setupKey).toContain("nba-weekly-premier-v1:2027-01-04");
    const questions = built.privateSetupEvidence.questions as { id: string }[];
    expect((built.privateSetupEvidence.source_question_ids as string[]).slice().sort()).toEqual(ids);
    expect(questions.map(q => q.id)).toEqual(questions.map((_,i)=>`premier-bar-trivia-q${i+1}`));
    expect(JSON.stringify(built.publicSetup)).not.toContain(ids[0]);
    expect(built.publicSetup.initial_state).toMatchObject({current_question: expect.not.objectContaining({answer: expect.anything()})});
  });

  it("uses a distinct successor identity without changing the bound source set", () => {
    const first = buildPremierWeeklyOfflineBoard(nbaWeek, "nba", "2027-01-04", "nba-weekly-premier-v1", 0);
    const next = buildPremierWeeklyOfflineBoard(nbaWeek, "nba", "2027-03-29", "nba-weekly-premier-v2", 0);
    expect(next.setupKey).toContain("nba-weekly-premier-v2:2027-03-29");
    expect(next.setupKey).not.toBe(first.setupKey);
    expect((next.privateSetupEvidence.source_question_ids as string[]).slice().sort())
      .toEqual((first.privateSetupEvidence.source_question_ids as string[]).slice().sort());
    expect(() => buildPremierWeeklyOfflineBoard(nbaWeek, "nba", "2027-03-29", "nba-weekly-premier-v02", 0))
      .toThrow("wrong sport");
  });

  it("fails closed for an incomplete release, missing binding, and mismatched league", async () => {
    await expect(compilePremierWeeklyRelease({
      version: "nba-weekly-premier-v1", anchorMonday: "2027-01-04", certificationRef: "fixture", slots: [nbaWeek],
    }, {})).rejects.toThrow("manifest");
    expect(() => buildPremierWeeklyOfflineBoard({ ...nbaWeek, game: "millionaire" },
      "nba", "2027-01-04", "nba-weekly-premier-v1", 0)).toThrow("evidence");
    expect(() => buildPremierWeeklyOfflineBoard(nbaWeek, "ufc", "2027-01-04", "ufc-weekly-premier-v1", 0)).toThrow("league");
  });

  it("binds snapshot values and row order, not JSON object key order", async () => {
    const point = await premierWeeklyDigest({ z: 4, a: [{ n: 5 }, { n: 9 }] });
    expect(point).toMatch(/^[0-9a-f]{64}$/);
    expect(await premierWeeklyDigest({ a: [{ n: 5 }, { n: 9 }], z: 4 })).toBe(point);
    expect(await premierWeeklyDigest({ z: 4, a: [{ n: 9 }, { n: 5 }] })).not.toBe(point);
    expect(await premierWeeklyDigest({ z: 5, a: [{ n: 5 }, { n: 9 }] })).not.toBe(point);
    await expect(premierWeeklyDigest({ z: Infinity })).rejects.toThrow("Nonfinite");
  });
});

