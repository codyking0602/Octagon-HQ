import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  canonicalRankingInputs,
  historicalRankingMigrationInputs,
} from "./rankingInputs";
import { v2RankingRoster } from "./v2RankingRoster";

const projectRoot = resolve(process.cwd());
const refreshedRankingData = new Set([
  "Israel Adesanya",
  "Amanda Nunes",
  "Kayla Harrison",
  "Alex Pereira",
  "Charles Oliveira",
  "Dricus du Plessis",
  "Kamaru Usman",
  "Mackenzie Dern",
  "Conor McGregor",
  "Islam Makhachev",
  "Aljamain Sterling",
  "B.J. Penn",
  "Tito Ortiz",
  "Robbie Lawler",
  "Lyoto Machida",
  "Alexandre Pantoja",
  "Brandon Moreno",
  "Alexa Grasso",
  "Petr Yan",
  "Merab Dvalishvili",
  "Alexander Volkanovski",
  "Deiveson Figueiredo",
]);

describe("V2 ranking roster overlay", () => {
  it("owns one intentional presentation replacement for every baseline fighter", () => {
    expect(Object.keys(v2RankingRoster.replacements)).toHaveLength(
      historicalRankingMigrationInputs.fighters.length,
    );
    expect(new Set(Object.keys(v2RankingRoster.replacements))).toEqual(
      new Set(
        historicalRankingMigrationInputs.fighters.map(({ fighter }) => fighter),
      ),
    );
    expect(v2RankingRoster.additions).toHaveLength(4);
    expect(canonicalRankingInputs.counts.fighters).toBe(
      canonicalRankingInputs.fighters.length,
    );
  });

  it("changes no score-bearing canonical data outside factual ranking refreshes", () => {
    for (const historical of historicalRankingMigrationInputs.fighters) {
      if (refreshedRankingData.has(historical.fighter)) continue;
      const current = canonicalRankingInputs.fighters.find(
        ({ fighter }) => fighter === historical.fighter,
      );
      expect(current, historical.fighter).toBeDefined();
      const currentFacts = current?.facts
        ? {
            ...current.facts,
            fights: current.facts.fights.map((fight) => {
              const { supplementalFacts: _supplementalFacts, ...calculationFight } = fight;
              return calculationFight;
            }),
          }
        : undefined;
      expect(currentFacts, `${historical.fighter} facts`).toEqual(
        historical.facts,
      );
      expect(current?.judgments, `${historical.fighter} judgments`).toEqual(
        historical.judgments,
      );
      expect(current?.era, `${historical.fighter} era`).toEqual(historical.era);
      expect(current?.eraDepth, `${historical.fighter} eraDepth`).toEqual(
        historical.eraDepth,
      );
      expect(
        current?.presentation,
        `${historical.fighter} unrelated presentation`,
      ).toEqual({
        ...historical.presentation,
        oneLiner: current?.presentation.oneLiner,
        whyRankedHere: current?.presentation.whyRankedHere,
        whyNotHigher: current?.presentation.whyNotHigher,
      });
    }
  });

  it("keeps generated migration evidence sealed and runtime assets available", () => {
    expect(
      existsSync(
        resolve(
          projectRoot,
          "src/features/rankings/data/generated/canonical-ranking-inputs-842ba06e.json",
        ),
      ),
    ).toBe(true);
    expect(existsSync(resolve(projectRoot, "public/assets/fighters"))).toBe(
      true,
    );
  });

  it("advances source versions and owns the V2 additions", () => {
    expect(v2RankingRoster).toMatchObject({
      modelAsOfDate: "2026-12-12",
      factsVersion: "octagon-hq-v2-ufc331-335-facts-20261212",
      judgmentVersion: "octagon-hq-v2-ufc331-335-judgments-20261212",
      eraDepthVersion: "octagon-hq-v2-natalia-silva-era-depth-20261027",
      eraDepthResolutionVersion: "octagon-hq-v2-natalia-silva-era-depth-20261027",
    });
    expect(
      canonicalRankingInputs.fighters.some(
        ({ fighter }) => fighter === "Rafael dos Anjos",
      ),
    ).toBe(true);
    expect(
      canonicalRankingInputs.fighters.filter(
        ({ fighter }) => fighter === "Joshua Van",
      ),
    ).toHaveLength(1);
    expect(
      canonicalRankingInputs.fighters.filter(
        ({ fighter, board }) => fighter === "Natalia Silva" && board === "women",
      ),
    ).toHaveLength(1);
    expect(canonicalRankingInputs.fighters.filter(({ fighter, board }) => fighter === "Ciryl Gane" && board === "men")).toHaveLength(1);
  });
});
