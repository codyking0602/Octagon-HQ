import { describe, expect, it } from "vitest";
import type { MillionaireRun } from "../games/millionaireEngine";
import { buildNbaOfficialMillionaireRun } from "../nba/nbaMillionaireDailyRotation";
import { millionaireFutureEditorialDailyRun } from "./millionaireDailyQuestionBank";
import { buildApprovedMillionaireWeeklySetup } from "./millionaireDailyRuntime";

describe("the exact approved Millionaire run in a non-Daily date slot", () => {
  it.each([
    ["ufc", "ufc-weekly-premier-v1"], ["nfl", "football-weekly-premier-v1"],
    ["cfb", "football-weekly-premier-v1"], ["nba", "nba-weekly-premier-v1"],
  ] as const)("keeps the eight %s levels, valid lifelines and no answer in the public board", (league, version) => {
    const authored = league === "nba" ? buildNbaOfficialMillionaireRun(0) : millionaireFutureEditorialDailyRun(league, 0);
    const ids = authored.map(q => q.id);
    const publication = buildApprovedMillionaireWeeklySetup(league, "2027-01-04", version, 2, ids, authored);
    const published = publication.privateSetupEvidence.run as MillionaireRun;
    expect(publication.publicSetup.time_bank_ms).toBeGreaterThan(0);
    expect(publication.publicSetup.questions).toHaveLength(8);
    expect(publication.publicSetup.questions).not.toEqual(expect.arrayContaining([expect.objectContaining({correctChoiceId: expect.anything()})]));
    expect(published.map(q => q.id)).toEqual(ids.map((_,index)=>`premier-millionaire-q${index+1}`));
    for (const question of published) {
      expect(question.fiftyFifty.survivorChoiceIds).toContain(question.correctChoiceId);
      expect(question.fiftyFifty.removalChoiceIds).not.toContain(question.correctChoiceId);
    }
    expect(() => buildApprovedMillionaireWeeklySetup(league, "2027-01-04", version, 2, [...ids].reverse(), authored)).toThrow();
    expect(() => buildApprovedMillionaireWeeklySetup(league, "2027-01-05", version, 2, ids, authored)).toThrow();
  });
});
