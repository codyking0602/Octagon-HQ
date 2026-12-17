import { describe, expect, it } from "vitest";
import { AVERAGE_FAN_CONTENT_BANKS } from "../games/averageFanContentBanks";
import { buildApprovedAverageFanWeeklySetup } from "./averageFanDailyRuntime";

function example(sport: keyof typeof AVERAGE_FAN_CONTENT_BANKS) {
  const bank = AVERAGE_FAN_CONTENT_BANKS[sport];
  const questionIds = ([2,3,4,5] as const).flatMap((grade) => bank
    .filter((row) => row.grade === grade && !row.protectedFinal && row.contentType === "evergreen")
    .slice(0, 2).map((row) => row.id));
  const finalQuestionId = bank.find((row) => row.protectedFinal && row.contentType === "evergreen")!.id;
  return {questionIds, finalQuestionId};
}
describe("binding approved Average Fan content to Weekly publication", () => {
  it.each([
    ["ufc", "ufc-weekly-premier-v1"], ["nfl", "football-weekly-premier-v1"],
    ["cfb", "football-weekly-premier-v1"], ["nba", "nba-weekly-premier-v1"],
  ] as const)("serializes exact %s content through the canonical public, private and reveal shapes", (sport, version) => {
    const selected = example(sport);
    const published = buildApprovedAverageFanWeeklySetup(sport, "2027-01-04", version, selected);
    expect(published.privateSetupEvidence.question_ids).toEqual(selected.questionIds);
    expect(published.privateSetupEvidence.final_question_id).toBe(selected.finalQuestionId);
    expect(published.publicSetup.sport).toBe(sport);
    expect(published.publicSetup.board).toHaveLength(8);
    expect(published.publicSetup.board).not.toEqual(expect.arrayContaining([
      expect.objectContaining({answer: expect.anything()}),
    ]));
    expect(published.revealSetup.final_question).toMatchObject({id: selected.finalQuestionId, answer: expect.any(String)});
    expect(published.scoringVersion).toBe("average-fan-score-v2");
  });
  it("refuses missing, duplicate, wrong-league, ineligible, or mismatched board evidence", () => {
    const pick = example("cfb");
    const run = (candidate: typeof pick) => buildApprovedAverageFanWeeklySetup("cfb", "2027-01-04", "football-weekly-premier-v1", candidate);
    expect(() => run({...pick, questionIds: ["missing", ...pick.questionIds.slice(1)]})).toThrow();
    expect(() => run({...pick, finalQuestionId: pick.questionIds[0]!})).toThrow();
    expect(() => run({...pick, finalQuestionId: example("nfl").finalQuestionId})).toThrow();
    expect(() => run({...pick, finalQuestionId: pick.questionIds[1]!, questionIds: [...pick.questionIds.slice(0,1), pick.finalQuestionId, ...pick.questionIds.slice(2)]})).toThrow();
    expect(() => buildApprovedAverageFanWeeklySetup("cfb", "2027-01-05", "football-weekly-premier-v1", pick)).toThrow();
    expect(() => buildApprovedAverageFanWeeklySetup("cfb", "2027-01-04", "football-weekly-v1", pick)).toThrow();
  });
});
