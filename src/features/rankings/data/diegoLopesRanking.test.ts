import { expect, it } from "vitest";
import { canonicalRankingInputs } from "./rankingInputs";
import { diegoLopesRankingInput } from "./diegoLopesRanking";
import { menAllTime } from "../rankingModel";

it("keeps Lopes's UFC debut through UFC 335 in the maintained roster exactly once", () => {
  const entries = canonicalRankingInputs.fighters.filter((row) => row.presentation.slug === "diego-lopes");
  expect(entries).toHaveLength(1);
  const fighter = entries[0];
  const fights = fighter.facts.fights.filter((fight) => fight.date <= "2026-12-12");
  expect(fights.map((fight) => fight.id)).toEqual([
    "2023-05-06-movsar-evloev", "2023-08-05-gavin-tucker", "2023-11-11-pat-sabatini",
    "2024-04-13-sodiq-yusuff", "2024-06-29-dan-ige", "2024-09-14-brian-ortega",
    "2025-04-12-alexander-volkanovski", "2025-09-13-jean-silva",
    "2026-01-31-alexander-volkanovski", "2026-06-14-steve-garcia", "2026-12-12-charles-oliveira",
  ]);
  const wins = fights.filter((fight) => fight.officialResult === "win");
  expect(wins).toHaveLength(8);
  expect(wins.filter((fight) => fight.methodCategory !== "decision")).toHaveLength(6);
  expect(diegoLopesRankingInput.judgments.opponentQuality.inputs.map((row) => row.fightId))
    .toEqual(wins.map((fight) => fight.id));
  expect(fights.filter((fight) => fight.championshipType !== "none").map((fight) =>
    [fight.opponent, fight.officialResult, fight.championshipType, fight.championshipManualCredit],
  )).toEqual([
    ["Alexander Volkanovski", "loss", "vacant-undisputed", 0],
    ["Alexander Volkanovski", "loss", "normal", 0],
  ]);
  expect(fights[4].division).toBe("Catchweight");
  expect(fights[10]).toMatchObject({ division: "Lightweight", qualityTier: "top-five", methodCategory: "ko-tko" });
  expect(canonicalRankingInputs.filters.eraMembership["Diego Lopes"].primary).toBe("new-blood");
});

it("includes both title defeats in the open prime and derives the initial score from the board", () => {
  expect(diegoLopesRankingInput.facts.primeWindow).toEqual({
    startFightId: "2024-04-13-sodiq-yusuff", endFightId: null, open: true,
  });
  const lopes = menAllTime.find((row) => row.slug === "diego-lopes");
  expect(lopes).toMatchObject({
    visibleStats: { ufcRecord: "8-3", primeRecord: "6-2", titleFightWins: 0, rankedWins: 6, topFiveWins: 2 },
    championship: 0, opponentQuality: 10.99, primeDominance: 17.93, longevity: 7.14,
    apexPeak: 3.53, penalty: -2.5, eraDepth: -0.01, rawScore: 30.49, ovr: 85,
  });
});
