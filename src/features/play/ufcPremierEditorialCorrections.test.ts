import { expect, it } from "vitest";
import { buildFindLeaderBoard, findLeaderQuestions } from "./findLeaderEngine";
import { ufcWhoAmIAuthoredLaunchPool } from "../games/ufcWhoAmIAuthoredLaunchPool";

it("discloses the same UFC minimum wins used to select finish-rate candidates", () => {
  const definition = findLeaderQuestions.find(({ id }) => id === "highest-ufc-finish-rate-10-wins")!;
  const board = buildFindLeaderBoard(definition, "premier-finish-rate", "2026-12-16");
  expect(board?.question).toContain("at least 10 UFC wins");
  expect(board?.context).toContain("at least 10 UFC wins");
  expect(board?.candidates).toHaveLength(10);
});

it("preserves every authored Who Am I clue identity and the audited ladder count", () => {
  let ladders = 0;
  for (const identity of ufcWhoAmIAuthoredLaunchPool) {
    for (const script of Object.values(identity.scripts)) {
      if (!script) continue;
      expect(script.clues).toHaveLength(10);
      ladders++;
    }
  }
  expect(ladders).toBe(266);
});
