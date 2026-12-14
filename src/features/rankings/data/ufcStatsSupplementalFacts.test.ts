import { describe, expect, it } from "vitest";
import { canonicalRankingInputs } from "./rankingInputs";
import { ufcStatsSupplementalFactsSnapshot } from "./ufcStatsSupplementalFacts";

const EXPECTED_UNRECONCILED = [
  "Israel Adesanya|2026-12-05-roman-kopylov",
  "Aljamain Sterling|2026-11-21-kevin-vallejos",
  "Kayla Harrison|2026-11-14-amanda-nunes",
  "Amanda Nunes|2026-11-14-kayla-harrison",

  "Charles Oliveira|2026-12-12-diego-lopes",
  "Diego Lopes|2026-12-12-charles-oliveira",
  "Alex Pereira|2026-12-12-sergei-pavlovich",
  "Brandon Moreno|2026-12-12-charles-johnson",

  "Petr Yan|2026-10-24-merab-dvalishvili",
  "Merab Dvalishvili|2026-10-24-petr-yan",
  "Alexander Volkanovski|2026-10-24-movsar-evloev",
  "Deiveson Figueiredo|2026-10-03-payton-talbott",
  "Rafael dos Anjos|2026-10-03-alexander-hernandez",
  "Royce Gracie|1993-11-12-art-jimmerson",
  "Royce Gracie|1993-11-12-gerard-gordeau",
  "Royce Gracie|1993-11-12-ken-shamrock",
  "Alexandre Pantoja|2026-09-19-joshua-van",
  "Alexa Grasso|2026-09-12-manon-fiorot",
  "Brandon Moreno|2026-09-12-joseph-morales",
  "Joshua Van|2023-06-24-zhalgas-zhumagulov",
  "Joshua Van|2023-11-11-kevin-borjas",
  "Joshua Van|2024-01-13-felipe-bunes",
  "Joshua Van|2024-07-13-charles-johnson",
  "Joshua Van|2024-09-14-edgar-chairez",
  "Joshua Van|2024-12-07-cody-durden",
  "Joshua Van|2025-03-08-rei-tsuruya",
  "Joshua Van|2025-06-07-bruno-silva",
  "Joshua Van|2025-06-28-brandon-royval",
  "Joshua Van|2025-12-06-alexandre-pantoja",
  "Joshua Van|2026-05-09-tatsuro-taira",
  "Joshua Van|2026-09-19-alexandre-pantoja",
  "Natalia Silva|2022-06-18-jasmine-jasudavicius",
  "Natalia Silva|2022-11-19-tereza-bleda",
  "Natalia Silva|2023-05-20-victoria-leonardo",
  "Natalia Silva|2023-08-19-andrea-lee",
  "Natalia Silva|2024-02-03-viviane-araujo",
  "Natalia Silva|2024-09-07-jessica-andrade",
  "Natalia Silva|2025-05-10-alexa-grasso",
  "Natalia Silva|2026-01-24-rose-namajunas",
  "Natalia Silva|2026-10-03-wang-cong",
].sort();

describe("canonical UFCStats supplemental fight snapshot", () => {
  it("pins the raw UFCStats export provenance used to build the checked-in snapshot", () => {
    expect(ufcStatsSupplementalFactsSnapshot.provenance.core).toEqual({
      repository: "Greco1899/scrape_ufc_stats",
      commit: "8e40eb945e1127bf0ef172ab211a34787948f312",
      refreshedAt: "2026-08-18",
      files: [
        "ufc_event_details.csv",
        "ufc_fight_details.csv",
        "ufc_fight_results.csv",
        "ufc_fight_stats.csv",
      ],
    });
    expect(ufcStatsSupplementalFactsSnapshot.provenance.bonuses).toEqual({
      repository: "manzlerh/MMA-Grid",
      commit: "2d363d60b3a3f44e6a8bf83cdcef409f47fb3948",
      refreshedAt: "2026-03-02",
      files: ["data/raw/ufc_bonuses.csv"],
    });
  });

  it("covers every canonical ranked UFC fight without inventing source matches or zeroes", () => {
    // The historical UFCStats snapshot has been explicitly reconciled for Natalia,
    // but Gane has not yet been mapped to provider-specific fight IDs. Do not
    // invent supplemental source IDs or imply missing statistics are zero.
    const pendingSourceAudit = new Set(["ciryl-gane"]);
    const expectedSlugs = canonicalRankingInputs.fighters
      .map((fighter) => fighter.presentation.slug)
      .filter((slug) => !pendingSourceAudit.has(slug))
      .sort();
    expect(Object.keys(ufcStatsSupplementalFactsSnapshot.fighters).sort()).toEqual(expectedSlugs);

    const observedUnreconciled: string[] = [];
    let reconciledRows = 0;
    let verifiedBonusRows = 0;
    let unavailableBonusRows = 0;
    let verifiedFinishRows = 0;
    let notApplicableFinishRows = 0;
    let unavailableFinishRows = 0;
    let verifiedKnockdownRows = 0;
    let unavailableKnockdownRows = 0;

    for (const fighter of canonicalRankingInputs.fighters) {
      if (pendingSourceAudit.has(fighter.presentation.slug)) {
        expect(fighter.fighter).toBe("Ciryl Gane");
        expect(fighter.facts.fights).toHaveLength(15);
        expect(fighter.facts.fights.every((fight) => fight.supplementalFacts === undefined)).toBe(true);
        continue;
      }
      const snapshotFights = ufcStatsSupplementalFactsSnapshot.fighters[fighter.presentation.slug];
      expect(snapshotFights, fighter.fighter).toBeDefined();
      expect(Object.keys(snapshotFights ?? {}).sort()).toEqual(
        fighter.facts.fights.map((fight) => fight.id).sort(),
      );

      for (const fight of fighter.facts.fights) {
        const snapshotRow = snapshotFights?.[fight.id];
        expect(snapshotRow, `${fighter.fighter} vs ${fight.opponent}`).toBeDefined();
        if (!snapshotRow) throw new Error(`Missing snapshot row for ${fighter.fighter} vs ${fight.opponent}.`);

        if ("reconciliation" in snapshotRow) {
          observedUnreconciled.push(`${fighter.fighter}|${fight.id}`);
          expect(snapshotRow).toMatchObject({
            reconciliation: "unavailable",
            source: { provider: "ufcstats" },
            reason: fight.date >= "2026-10-03" && fighter.fighter !== "Natalia Silva"
              ? "source-export-predates-fight"
              : "no-unique-source-match",
          });
          expect(snapshotRow.source.checkedAt).toBe(
            fight.date === "2026-12-12" && fighter.fighter !== "Diego Lopes" ? "2026-12-13"
            : fight.date >= "2026-11-14" ? "2026-12-14"
            : fight.date >= "2026-10-03" && fighter.fighter !== "Natalia Silva"
              ? "2026-10-27"
              : fighter.fighter === "Royce Gracie"
              ? "2026-08-18"
              : fighter.fighter === "Natalia Silva"
                ? "2026-10-27"
                : "2026-09-29",
          );
          expect(fight.supplementalFacts).toBeUndefined();
          continue;
        }

        reconciledRows += 1;
        const supplemental = fight.supplementalFacts;
        expect(supplemental, `${fighter.fighter} vs ${fight.opponent}`).toBeDefined();
        expect(supplemental).toEqual(snapshotRow);
        expect(supplemental?.source.provider).toBe("ufcstats");
        expect(supplemental?.source.eventId).toMatch(/^[a-z0-9]+$/i);
        expect(supplemental?.source.fightId).toMatch(/^[a-z0-9]+$/i);
        expect(supplemental?.source.checkedAt).toBe("2026-08-18");
        expect(supplemental?.mainEvent.status).toBe("verified");

        if (supplemental?.bonuses.status === "verified") verifiedBonusRows += 1;
        else if (supplemental?.bonuses.status === "unavailable") unavailableBonusRows += 1;
        else throw new Error(`Unexpected bonus coverage for ${fighter.fighter} vs ${fight.opponent}.`);

        if (supplemental?.finish.status === "verified") {
          verifiedFinishRows += 1;
          expect(supplemental.finish.round).toBeGreaterThanOrEqual(1);
          expect(supplemental.finish.round).toBeLessThanOrEqual(5);
          expect(supplemental.finish.timeSeconds).toBeGreaterThanOrEqual(0);
          expect(supplemental.finish.timeSeconds).toBeLessThanOrEqual(300);
        } else if (supplemental?.finish.status === "not-applicable") {
          notApplicableFinishRows += 1;
        } else if (supplemental?.finish.status === "unavailable") {
          unavailableFinishRows += 1;
        } else {
          throw new Error(`Unexpected finish coverage for ${fighter.fighter} vs ${fight.opponent}.`);
        }

        if (supplemental?.knockdowns.status === "verified") verifiedKnockdownRows += 1;
        else if (supplemental?.knockdowns.status === "unavailable") unavailableKnockdownRows += 1;
        else throw new Error(`Unexpected knockdown coverage for ${fighter.fighter} vs ${fight.opponent}.`);
      }
    }

    expect(observedUnreconciled.sort()).toEqual(EXPECTED_UNRECONCILED);
    expect(verifiedBonusRows).toBeGreaterThan(0);
    expect(unavailableBonusRows).toBeGreaterThan(0);
    expect(verifiedFinishRows).toBeGreaterThan(0);
    expect(notApplicableFinishRows).toBeGreaterThan(0);
    expect(unavailableFinishRows).toBeGreaterThanOrEqual(0);
    expect(verifiedKnockdownRows).toBeGreaterThan(1000);
    expect(verifiedKnockdownRows + unavailableKnockdownRows).toBe(reconciledRows);
  });

  it("keeps UFCStats-discovered factual corrections in the V2 canonical owner", () => {
    const byName = new Map(canonicalRankingInputs.fighters.map((fighter) => [fighter.fighter, fighter]));
    const sterling = byName.get("Aljamain Sterling");
    expect(sterling?.facts.fights.some((fight) => fight.id === "2015-04-18-takeya-mizugaki")).toBe(true);
    expect(sterling?.facts.fights.some((fight) => fight.id === "2014-09-20-takeya-mizugaki")).toBe(false);
    expect(sterling?.facts.fights.some((fight) => fight.id === "2015-04-18-manny-gamburyan")).toBe(false);

    expect(byName.get("B.J. Penn")?.facts.fights.some((fight) => fight.id === "2003-04-25-duane-ludwig")).toBe(false);
    expect(byName.get("Robbie Lawler")?.facts.fights.some((fight) => fight.id === "2022-12-10-santiago-ponzinibbio")).toBe(false);
    expect(byName.get("Tito Ortiz")?.facts.fights.some((fight) => fight.id === "1999-01-08-jerry-bohlander")).toBe(true);
    expect(byName.get("Lyoto Machida")?.facts.fights.some((fight) => fight.id === "2007-04-21-david-heath")).toBe(true);
  });

  it("keeps shared fight evidence symmetric when two ranked fighters faced each other", () => {
    const byUfcStatsFight = new Map<
      string,
      Array<{ fighter: string; facts: NonNullable<(typeof canonicalRankingInputs.fighters)[number]["facts"]["fights"][number]["supplementalFacts"]> }>
    >();

    for (const fighter of canonicalRankingInputs.fighters) {
      for (const fight of fighter.facts.fights) {
        if (!fight.supplementalFacts) continue;
        const rows = byUfcStatsFight.get(fight.supplementalFacts.source.fightId) ?? [];
        rows.push({ fighter: fighter.fighter, facts: fight.supplementalFacts });
        byUfcStatsFight.set(fight.supplementalFacts.source.fightId, rows);
      }
    }

    const shared = [...byUfcStatsFight.values()].filter((rows) => rows.length > 1);
    expect(shared.length).toBeGreaterThan(0);

    for (const rows of shared) {
      expect(rows).toHaveLength(2);
      const [left, right] = rows;
      expect(left.facts.source.eventId).toBe(right.facts.source.eventId);
      expect(left.facts.mainEvent).toEqual(right.facts.mainEvent);
      expect(left.facts.finish).toEqual(right.facts.finish);
      if (left.facts.knockdowns.status === "verified" && right.facts.knockdowns.status === "verified") {
        expect(left.facts.knockdowns.for).toBe(right.facts.knockdowns.against);
        expect(left.facts.knockdowns.against).toBe(right.facts.knockdowns.for);
      }
    }
  });
});