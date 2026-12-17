import { describe, expect, it } from "vitest";
import { buildApprovedWhoAmIWeeklySetup } from "./whoAmIPremierWeeklySetup";
import { buildFootballWhoAmIAuthoredRound } from "./footballWhoAmIAuthoredRound";
import { buildNbaWhoAmIAuthoredRound } from "./nbaWhoAmIAuthoredRound";
import { buildUfcWhoAmIAuthoredRound } from "./ufcWhoAmIAuthoredRound";

const scriptId = "A" as const;
const entry = (league: "UFC" | "NBA" | "NFL" | "CFB", subjectId: string) => {
  const round = league === "UFC" ? buildUfcWhoAmIAuthoredRound({subjectId, scriptId})
    : league === "NBA" ? buildNbaWhoAmIAuthoredRound({subjectId, scriptId})
      : buildFootballWhoAmIAuthoredRound({league, subjectId, scriptId});
  return {league, subjectId, scriptId, clueIds: round.clues.map(c => c.id)};
};
describe("approved Who Am I Weekly publication", () => {
  it.each([
    ["ufc-weekly-premier-v1", "UFC", "ufc:randy-couture", "UFC", "ufc:miesha-tate"],
    ["football-weekly-premier-v1", "NFL", "peyton-manning", "CFB", "cfb-tim-tebow"],
    ["nba-weekly-premier-v1", "NBA", "nba:tim-duncan", "NBA", "nba:stephen-curry"],
  ] as const)("publishes both approved %s ladders through the official private runtime", (version, league1, id1, league2, id2) => {
    const first = entry(league1,id1);
    const second = entry(league2,id2);
    const board = buildApprovedWhoAmIWeeklySetup("2027-01-04",version,[first,second]);
    expect(board.publicSetup.rounds).toHaveLength(2);
    expect(board.publicSetup.rounds).not.toEqual(expect.arrayContaining([
      expect.objectContaining({hidden_subject_id: expect.anything()}),
    ]));
    const children = board.privateSetupEvidence.rounds as Array<{private_setup_evidence: Record<string,unknown>}>;
    expect(children.map(r => r.private_setup_evidence.hidden_subject_id)).toEqual([id1,id2]);
    expect(board.privateSetupEvidence.source_clue_ids).toEqual([first.clueIds,second.clueIds]);
    const publicJson = JSON.stringify(board.publicSetup);
    expect(publicJson).toContain("premier-wai-r1-c1");
    expect(publicJson).not.toContain(first.clueIds[0]);
    expect(publicJson).not.toContain(second.clueIds[0]);
    expect(publicJson).not.toContain("premier-wai-r2-c1");
    expect(board.publicSetup.rounds).not.toEqual(expect.arrayContaining([
      expect.objectContaining({initial_state: expect.anything()}),
    ]));
    expect(() => buildApprovedWhoAmIWeeklySetup("2027-01-04",version,[
      {...first, clueIds:[...first.clueIds].reverse()},second,
    ])).toThrow();
    expect(() => buildApprovedWhoAmIWeeklySetup("2027-01-04",version,[first,first])).toThrow();
  });
});
