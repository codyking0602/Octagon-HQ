import { describe, expect, it } from "vitest";
import { BAR_TRIVIA_ROUND_SLOTS, buildBarTriviaRun, type BarTriviaQuestion } from "../games/barTriviaEngine";
import { approvedNbaBarTriviaWeeklyPublication } from "../nba/nbaBarTriviaDailyPublication";
import { NBA_BAR_TRIVIA_QUESTION_BANK } from "../nba/nbaBarTriviaQuestionBank";
import { buildApprovedBarTriviaWeeklySetup } from "./barTriviaDailyRuntime";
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
    expect(questions.map(q => q.id).sort()).toEqual([...ids].sort());
    expect(questions.map(q => q.round)).toEqual(BAR_TRIVIA_ROUND_SLOTS);
    expect(questions.every(q => q.choices.length === 4 && q.choices.includes(q.answer))).toBe(true);
    expect(questions.some(q => q.choices[0] !== q.answer)).toBe(true);
    expect(publication.publicSetup.initial_state).toMatchObject({current_question: expect.not.objectContaining({answer: expect.anything()})});
    expect(publication.scoringVersion).toBe("play-official-score-v1");
  });
  it("does not replace an invalid, duplicated, or missing approved row", () => {
    const ids = buildBarTriviaRun(BAR_TRIVIA_QUESTION_BANK, "ufc", {random: () => 0.31, currentEventTarget: 0}).map(q => q.id);
    for (const badIds of [ids.slice(1), ["unknown", ...ids.slice(1)], [ids[1]!, ...ids.slice(1)]]) {
      expect(() => buildApprovedBarTriviaWeeklySetup("ufc", "2027-01-04", "ufc-weekly-premier-v1", badIds)).toThrow();
    }
  });
});
