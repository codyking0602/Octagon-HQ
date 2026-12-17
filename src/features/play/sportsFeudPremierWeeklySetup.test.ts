import { describe, expect, it } from "vitest";
import { buildNbaSportsFeudDailyPack } from "../nba/nbaSportsFeudDailyRotation";
import { buildSportsFeudCasualPack } from "./sportsFeudDailyBanks";
import { buildApprovedSportsFeudWeeklySetup } from "./familyFeudDailyCore";

describe("approved Sports Feud Weekly publication", () => {
  it.each([
    ["ufc", "ufc-weekly-premier-v1"], ["nfl", "football-weekly-premier-v1"],
    ["cfb", "football-weekly-premier-v1"], ["nba", "nba-weekly-premier-v1"],
  ] as const)("keeps %s scoring, lanes and private answer bindings", (league, version) => {
    const pack = league === "nba" ? buildNbaSportsFeudDailyPack(0)
      : buildSportsFeudCasualPack(league, "premier-fixture");
    const main = pack.mainBoards.map(q => q.id);
    const fast = pack.fastMoney.map(q => q.id);
    const board = buildApprovedSportsFeudWeeklySetup(league,"2027-01-04",version,{main,fast,pack});
    expect(board.publicSetup.presentation_domain).toBe(league);
    expect(board.publicSetup.main_board_count).toBe(2);
    expect(board.publicSetup.fast_money_question_count).toBe(5);
    expect(board.publicSetup.main_boards).not.toEqual(expect.arrayContaining([
      expect.objectContaining({accepted_answers: expect.anything()}),
    ]));
    expect(board.scoringVersion).toBe("family-feud-score-v2");
    expect(() => buildApprovedSportsFeudWeeklySetup(league,"2027-01-04",version,{main: [...main].reverse(),fast,pack})).toThrow();
    const [a,b] = pack.mainBoards[0]!.answers;
    const collision = pack.entities.map(e => e.id === a!.entityId || e.id === b!.entityId
      ? {...e, aliases: [...(e.aliases ?? []), "explicit duplicate"]} : e);
    expect(() => buildApprovedSportsFeudWeeklySetup(league,"2027-01-04",version,{main,fast,pack:{...pack,entities:collision}})).toThrow(/ambiguous/);
  });
});
