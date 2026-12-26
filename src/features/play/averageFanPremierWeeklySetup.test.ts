import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { AVERAGE_FAN_FANS, AVERAGE_FAN_NBA_FANS } from "../games/averageFanEngine";
import type { OfficialDailyRuntimeContext } from "./todaysChallengeRuntime";
import { AVERAGE_FAN_CONTENT_BANKS } from "../games/averageFanContentBanks";
import { advanceAverageFanDailyRuntime, buildApprovedAverageFanWeeklySetup } from "./averageFanDailyRuntime";

function example(sport: keyof typeof AVERAGE_FAN_CONTENT_BANKS) {
  const bank = AVERAGE_FAN_CONTENT_BANKS[sport];
  const questionIds = ([2,3,4,5] as const).flatMap((grade) => bank
    .filter((row) => row.grade === grade && !row.protectedFinal && row.contentType === "evergreen")
    .slice(0, 2).map((row) => row.id));
  const finalQuestionId = bank.find((row) => row.protectedFinal && row.contentType === "evergreen")!.id;
  return {questionIds, finalQuestionId};
}
describe("binding approved Average Fan content to Weekly publication", () => {
  it("keeps the backend settlement regression matrix aligned with every selectable classmate", () => {
    const sql = readFileSync(new URL("../../../supabase/tests/nba_average_fan_official_grader.sql", import.meta.url), "utf8");
    const roster = (fans: readonly string[]) => "array[" + fans.map(fan => "'" + fan + "'").join(",") + "]";
    expect(sql).toContain("then " + roster(AVERAGE_FAN_NBA_FANS));
    expect(sql).toContain("else " + roster(AVERAGE_FAN_FANS));
  });
  it.each([
    ["ufc", "ufc-weekly-premier-v1"], ["nfl", "football-weekly-premier-v1"],
    ["cfb", "football-weekly-premier-v1"], ["nba", "nba-weekly-premier-v1"],
  ] as const)("serializes exact %s content through the canonical public, private and reveal shapes", (sport, version) => {
    const selected = example(sport);
    const published = buildApprovedAverageFanWeeklySetup(sport, "2027-01-04", version, selected);
    expect(published.privateSetupEvidence.source_question_ids).toEqual(selected.questionIds);
    expect(published.privateSetupEvidence.source_final_question_id).toBe(selected.finalQuestionId);
    expect(published.publicSetup.sport).toBe(sport);
    expect(published.publicSetup.board).toHaveLength(8);
    expect(JSON.stringify(published.publicSetup)).not.toContain(selected.questionIds[0]);
    expect(published.privateSetupEvidence.question_ids).toEqual(selected.questionIds.map((_,i)=>`premier-average-fan-q${i+1}`));
    expect(published.publicSetup.board).not.toEqual(expect.arrayContaining([
      expect.objectContaining({answer: expect.anything()}),
    ]));
    expect(published.revealSetup.final_question).toMatchObject({id: "premier-average-fan-final", answer: expect.any(String)});
    expect(published.scoringVersion).toBe("average-fan-score-v2");
    let c:OfficialDailyRuntimeContext = {
      gameType:"average_fan",...published,submissionState:{},
      publicState:published.publicSetup.initial_state as Record<string,unknown>,
    };
    const step=(action:Record<string,unknown>)=>{
      const r=advanceAverageFanDailyRuntime(c,action);
      c={...c,publicState:r.publicState,submissionState:r.submissionState};
      return r;
    };
    const fan = sport === "nba" ? "nnamdi" : "lib";
    step({fan});
    expect(()=>step({question_id:selected.questionIds[0]})).toThrow();
    for(const q of published.privateSetupEvidence.questions as {id:string;answer:string}[]){
      step({question_id:q.id});
      step({answer:q.answer});
      step({continue:true});
    }
    step({final_decision:"go"});
    const last=published.privateSetupEvidence.final_question as {answer:string};
    const done=step({answer:last.answer});
    expect(done.complete).toBe(true);
    expect(done.finalSubmission).toMatchObject({final_question_id:"premier-average-fan-final",final_outcome:"correct",fan,sport});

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
