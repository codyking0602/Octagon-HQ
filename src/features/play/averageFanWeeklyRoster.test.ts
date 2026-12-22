import { describe, expect, it } from "vitest";
import type { OfficialDailyRuntimeContext } from "./todaysChallengeRuntime";
import { AVERAGE_FAN_CONTENT_BANKS } from "../games/averageFanContentBanks";
import { advanceAverageFanDailyRuntime, buildApprovedAverageFanWeeklySetup } from "./averageFanDailyRuntime";

describe("official Average Fan league-specific classmate roster", () => {
  it.each([
    ["nba", "nba-weekly-premier-v1", "nnamdi", "lib"],
    ["nfl", "football-weekly-premier-v1", "lib", "nnamdi"],
    ["cfb", "football-weekly-premier-v1", "lib", "nnamdi"],
    ["ufc", "ufc-weekly-premier-v1", "lib", "nnamdi"],
  ] as const)("accepts the approved %s roster through help and settlement", (sport, version, eligible, ineligible) => {
    const bank = AVERAGE_FAN_CONTENT_BANKS[sport];
    const questionIds = ([2, 3, 4, 5] as const).flatMap(grade => bank
      .filter(q => q.grade === grade && q.contentType === "evergreen" && !q.protectedFinal)
      .slice(0, 2).map(q => q.id));
    const finalQuestionId = bank.find(q => q.protectedFinal && q.contentType === "evergreen")!.id;
    const pub = buildApprovedAverageFanWeeklySetup(sport, "2027-01-04", version, { questionIds, finalQuestionId });
    const fresh = (): OfficialDailyRuntimeContext => ({
      gameType: "average_fan", ...pub, submissionState: {},
      publicState: pub.publicSetup.initial_state as Record<string, unknown>,
    });
    expect(() => advanceAverageFanDailyRuntime(fresh(), { fan: ineligible })).toThrow("classmate is invalid");
    for (const fan of ["cody", "shane", "troy", "tyler", eligible]) {
      expect(advanceAverageFanDailyRuntime(fresh(), { fan }).publicState.fan).toBe(fan);
    }
    let ctx = fresh();
    const step = (action: Record<string, unknown>) => {
      const r = advanceAverageFanDailyRuntime(ctx, action);
      ctx = { ...ctx, publicState: r.publicState, submissionState: r.submissionState };
      return r;
    };
    const questions = pub.privateSetupEvidence.questions as { id: string; answer: string }[];
    step({ fan: eligible });
    for (const [index, q] of questions.entries()) {
      step({ question_id: q.id });
      if (index === 0) expect(step({ peek: true }).publicState.peek_answer).toEqual(expect.any(String));
      step({ answer: q.answer });
      step({ continue: true });
    }
    step({ final_decision: "go" });
    const final = pub.privateSetupEvidence.final_question as { answer: string };
    const done = step({ answer: final.answer });
    expect(done.complete).toBe(true);
    expect(done.finalSubmission).toMatchObject({ fan: eligible, normalized_score: 100, final_outcome: "correct" });
  });
});
