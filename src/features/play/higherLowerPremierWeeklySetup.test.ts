import { describe, expect, it } from "vitest";
import { higher as advanceNba } from "../nba/nbaDailyGameplayCore";
import { buildNbaHigherLowerTwoGameDailyPublication } from "../nba/nbaHigherLowerDailyPublication";
import { buildApprovedHigherLowerWeeklySetup as serialize } from "./higherLowerPremierWeeklySetup";
import { advanceTwoGameDailyRuntime } from "./dailyTwoGameRuntime";
import { advanceFootballHigherLowerDailyRuntime, buildFootballHigherLowerTwoGameDailyPublication } from "./footballHigherLowerDailyRuntime";
import { advanceUfcHigherLowerDailyRuntime, buildUfcHigherLowerTwoGameDailyPublication } from "./ufcHigherLowerDailyRuntime";
import type { OfficialDailyRuntimeContext, OfficialDailySetupPublication } from "./todaysChallengeRuntime";

type Catalog = Parameters<typeof serialize>[4];
type CatalogEntry = Catalog[number];
type Rounds = Parameters<typeof serialize>[3];
const validMonday = "2027-05-03";
const legacyDay = "2026-12-08";
const factories = {
  ufc: () => buildUfcHigherLowerTwoGameDailyPublication(legacyDay, "test-v1"),
  nba: () => buildNbaHigherLowerTwoGameDailyPublication(legacyDay, "test-v1", 0),
  football: () => buildFootballHigherLowerTwoGameDailyPublication(legacyDay, "test-v1"),
};
const childAdvancers = { ufc: advanceUfcHigherLowerDailyRuntime, football: advanceFootballHigherLowerDailyRuntime, nba: advanceNba };
type Child = { private_setup_evidence: { board: { questions: CatalogEntry["question"][] }; premier_row_evidence?: Rounds[number] } };
function children(pub: OfficialDailySetupPublication): [Child, Child] {
  return pub.privateSetupEvidence.rounds as [Child, Child];
}
function fixture(sport: keyof typeof factories) {
  const native = children(factories[sport]());
  const catalog = native.flatMap(round => round.private_setup_evidence.board.questions.map(question => ({
    sport, question, id: question.id, certification: "approved" as const, factKey: "fact:" + question.id, sourceRef: "ledger:" + question.id,
  })));
  const selected = [catalog.slice(0, 10), catalog.slice(10)].map(round =>
    round.map(({ id, certification, factKey, sourceRef }) => ({ id, certification, factKey, sourceRef })),
  ) as unknown as Rounds;
  const version = `${sport}-weekly-premier-v1`;
  return { catalog, selected, version };
}
describe("Approved Higher or Lower Weekly serializer", () => {
  it.each(["ufc", "football", "nba"] as const)("materializes exact %s boards and the canonical two-game runtime", sport => {
    const { catalog, selected, version } = fixture(sport);
    const pub = serialize(sport, validMonday, version, selected, catalog);
    const approvedQuestions = children(pub).map(round => round.private_setup_evidence.board.questions);
    expect(approvedQuestions.flat()).toEqual(catalog.map(x => x.question));
    expect(children(pub).map(round => round.private_setup_evidence.premier_row_evidence)).toEqual(selected);
    expect(JSON.stringify(pub.publicSetup)).not.toContain("premier_row_evidence");
    expect(JSON.stringify(pub.publicSetup)).not.toContain("correct_choices");
    const privateSnapshot = JSON.stringify(pub.privateSetupEvidence);
    catalog[0]!.question.hidden.value = -999;
    expect(JSON.stringify(pub.privateSetupEvidence)).toBe(privateSnapshot);
    const context: OfficialDailyRuntimeContext = {
      ...pub, gameType: "higher_lower", submissionState: {}, publicState: pub.publicSetup.initial_state as Record<string, unknown>,
    };
    const advance = (action: Record<string, unknown>) => {
      const result = advanceTwoGameDailyRuntime(context, action,
        (ctx, entry) => childAdvancers[sport](ctx, entry as Record<string, unknown>),
        (_ctx, result) => Number(result.finalSubmission?.normalized_score));
      context.publicState = result.publicState;
      context.submissionState = result.submissionState;
      return result;
    };
    for (const [ri, round] of approvedQuestions.entries()) {
      for (const [qi, question] of round.entries()) {
        const active = context.publicState.active_round as Record<string, unknown>;
        const shown = active.current_question as { id: string; hidden: object; answer?: string };
        expect(shown.answer).toBeUndefined();
        expect(shown.hidden).not.toHaveProperty("value");
        expect(shown.hidden).not.toHaveProperty("formattedValue");
        expect(shown.id).not.toMatch(/(?:^|:)higher(?:$|:)|(?:^|:)lower(?:$|:)/);
        advance({ choice: ri === 1 && qi >= 6 ? (question.answer === "higher" ? "lower" : "higher") : question.answer });
      }
      if (ri === 0) expect(context.publicState.round_index).toBe(1);
    }
    expect(context.publicState.round_scores).toEqual([100, 60]);
    expect(context.publicState.score).toBe(80);
    expect(context.publicState.complete).toBe(true);
  }, 40_000);


  it("rejects an otherwise valid but imbalanced Football round", () => {
    const { catalog, selected, version } = fixture("football");
    const first = [...selected[0]], second = [...selected[1]];
    const cfb = catalog.slice(0, 10).findIndex(({question}) => "league" in question && question.league === "CFB");
    const nfl = catalog.slice(10).findIndex(({question}) => "league" in question && question.league === "NFL");
    expect(cfb).toBeGreaterThanOrEqual(0);
    expect(nfl).toBeGreaterThanOrEqual(0);
    [first[cfb], second[nfl]] = [second[nfl]!, first[cfb]!];
    expect(() => serialize("football", validMonday, version, [first, second], catalog)).toThrow(/five NFL and five CFB/);
  });

  it("rejects missing, mismatched, duplicate, tied, and answer-bearing rows", () => {
    const { catalog, selected, version } = fixture("nba");
    const build = (selection: Rounds = selected, rows: Catalog = catalog, day = validMonday) => serialize("nba", day, version, selection, rows);
    expect(() => build()).not.toThrow();
    expect(() => build(selected, catalog.slice(1))).toThrow(/Missing/);
    expect(() => build(selected, [...catalog, catalog[0]!])).toThrow(/Ambiguous/);
    expect(() => build([[{ ...selected[0][0]!, sourceRef: "different" }, ...selected[0].slice(1)], selected[1]])).toThrow(/Missing/);
    expect(() => build([selected[0], [selected[0][0]!, ...selected[1].slice(1)]])).toThrow(/duplicate/i);
    const altered = structuredClone(catalog);
    altered[0]!.question.hidden.value = altered[0]!.question.known.value;
    expect(() => build(selected, altered)).toThrow(/answer evidence/);
    const secret = { ...catalog[0]!, id: catalog[0]!.id + ":higher", question: { ...catalog[0]!.question, id: catalog[0]!.id + ":higher" } };
    expect(() => build([[secret, ...selected[0].slice(1)], selected[1]], [secret, ...catalog.slice(1)])).toThrow(/target-independent/);
    const original = catalog[0]!;
    const q = original.question;
    const reverseId = `${q.metricKey}:${q.hidden.subjectId}:${q.known.subjectId}`;
    const reverse = {
      ...original, id: reverseId, factKey: "separately-certified-reversal",
      question: { ...q, id: reverseId, known: q.hidden, hidden: q.known,
        answer: q.answer === "higher" ? "lower" as const : "higher" as const } as typeof q,
    };
    expect(() => build([selected[0], [reverse, ...selected[1].slice(1)]], [...catalog, reverse])).toThrow(/reversed/);
    expect(() => build(selected, catalog, "2027-05-04")).toThrow(/descriptor/);
  });
});
