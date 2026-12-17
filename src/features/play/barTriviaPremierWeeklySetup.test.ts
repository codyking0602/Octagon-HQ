import { describe, expect, it } from "vitest";
import { BAR_TRIVIA_ROUND_SLOTS, buildBarTriviaRun, type BarTriviaQuestion } from "../games/barTriviaEngine";
import { approvedNbaBarTriviaWeeklyPublication } from "../nba/nbaBarTriviaDailyPublication";
import { NBA_BAR_TRIVIA_QUESTION_BANK } from "../nba/nbaBarTriviaQuestionBank";
import { advanceBarTriviaDailyRuntime, buildApprovedBarTriviaWeeklySetup } from "./barTriviaDailyRuntime";
import type { OfficialDailyRuntimeContext } from "./todaysChallengeRuntime";
import { BAR_TRIVIA_QUESTION_BANK } from "./barTriviaQuestionBank";

describe("exact Premier Weekly Bar Trivia boards", () => {
  it.each([
    ["ufc", "ufc-weekly-premier-v1"], ["nfl", "football-weekly-premier-v1"],
    ["cfb", "football-weekly-premier-v1"], ["nba", "nba-weekly-premier-v1"],
  ] as const)("uses each approved %s ID once with the canonical round and reveal format", (league, version) => {
    const bank = league === "nba" ? NBA_BAR_TRIVIA_QUESTION_BANK : BAR_TRIVIA_QUESTION_BANK;
    const date = "2027-01-04";
    const ids = buildBarTriviaRun(bank, league, {random: () => 0.31, now: date, currentEventTarget: 0}).map(q => q.id);
    const publication = league === "nba" ? approvedNbaBarTriviaWeeklyPublication(date, version, 0, ids)
      : buildApprovedBarTriviaWeeklySetup(league, date, version, ids);
    const questions = publication.privateSetupEvidence.questions as BarTriviaQuestion[];
    expect((publication.privateSetupEvidence.source_question_ids as string[]).slice().sort()).toEqual([...ids].sort());
    expect(questions.map(q => q.id)).toEqual(questions.map((_,index)=>`premier-bar-trivia-q${index+1}`));
    expect(JSON.stringify(publication.publicSetup)).not.toContain(ids[0]);
    expect(questions.map(q => q.round)).toEqual(BAR_TRIVIA_ROUND_SLOTS);
    expect(questions.every(q => q.choices.length === 4 && q.choices.includes(q.answer))).toBe(true);
    expect(questions.some(q => q.choices[0] !== q.answer)).toBe(true);
    expect(publication.publicSetup.initial_state).toMatchObject({current_question: expect.not.objectContaining({answer: expect.anything()})});
    expect(publication.scoringVersion).toBe("play-official-score-v1");
    let c:OfficialDailyRuntimeContext={...publication,gameType:"bar_trivia",submissionState:{},
      publicState:publication.publicSetup.initial_state as Record<string,unknown>};
    const step=(action:Record<string,unknown>)=>{
      const r=advanceBarTriviaDailyRuntime(c,action);
      c={...c,publicState:r.publicState,submissionState:r.submissionState};
      return r;
    };
    for (const [index,question] of questions.entries()){
      if(index===9)step({wager:10});
      expect((c.publicState.current_question as {id:string}).id).toBe(question.id);
      const r=step({choice:question.answer});
      expect(r.complete).toBe(index===9);
      if (index===9)expect(r.finalSubmission).toMatchObject({correct_count:10,wager:10,proof:publication.privateGradingEvidence.proof});
    }

  });
  it("does not replace an invalid, duplicated, or missing approved row", () => {
    const ids = buildBarTriviaRun(BAR_TRIVIA_QUESTION_BANK, "ufc", {random: () => 0.31, currentEventTarget: 0}).map(q => q.id);
    for (const badIds of [ids.slice(1), ["unknown", ...ids.slice(1)], [ids[1]!, ...ids.slice(1)]]) {
      expect(() => buildApprovedBarTriviaWeeklySetup("ufc", "2027-01-04", "ufc-weekly-premier-v1", badIds)).toThrow();
    }
  });
});
