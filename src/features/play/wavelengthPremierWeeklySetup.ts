import { isPremierWeeklyVersionFor } from "../../../supabase/functions/daily-challenge-runtime/premierWeeklyIdentity";
import { createHmac } from "node:crypto";
import {
  FOOTBALL_WAVELENGTH_CALIBRATION_VERSION, FOOTBALL_WAVELENGTH_CATALOG_VERSION,
  footballWavelengthPlayableClues, footballWavelengthThemeFamilyForCategory,
} from "../back-room/footballWavelengthModel";
import { footballWavelengthCanonicalSubjectForClue } from "../back-room/footballWavelengthSubjectAuthority";
import { NBA_WAVELENGTH_CALIBRATION_VERSION, NBA_WAVELENGTH_CATALOG_VERSION, nbaWavelengthClues } from "../nba/nbaWavelengthCatalog";
import { approvedWavelengthCatalog, WAVELENGTH_CALIBRATION_VERSION, WAVELENGTH_CATALOG_VERSION } from "./wavelengthCatalog";
import { buildTwoGameDailyPublication } from "./dailyTwoGameRuntime";
import { seededLineupRandom } from "./lineupModel";
import { WAVELENGTH_OFFICIAL_SCORE_CONTRACT_VERSION } from "./officialScoreContract";
import {
  PREMIER_WAVELENGTH_POLICY, premierWavelengthPublicClue, selectPremierWavelengthClue, verifyPremierWavelengthPool,
  type PremierWavelengthClue, type PremierWavelengthSport,
} from "./wavelengthPremierFrozen";
import type { OfficialDailySetupPublication } from "./todaysChallengeRuntime";

interface ApprovedClue {
  readonly id: string;
  readonly sourceRef: string;
  readonly factKey: string;
  readonly certification: "approved";
}
interface PoolReceipt {
  readonly reference: string;
  readonly policy: typeof PREMIER_WAVELENGTH_POLICY;
  readonly sport: PremierWavelengthSport;
  readonly catalog: string;
  readonly clueIds: readonly string[];
  /** 32 random private bytes, hex encoded; persist with offline certification only. */
  readonly releaseNonce: string;
}

export function premierWavelengthCanonicalCatalogVersion(sport: PremierWavelengthSport): string {
  if (sport === "ufc") return WAVELENGTH_CATALOG_VERSION + ":" + WAVELENGTH_CALIBRATION_VERSION;
  if (sport === "football") return FOOTBALL_WAVELENGTH_CATALOG_VERSION + ":" + FOOTBALL_WAVELENGTH_CALIBRATION_VERSION;
  return NBA_WAVELENGTH_CATALOG_VERSION + ":" + NBA_WAVELENGTH_CALIBRATION_VERSION;
}

function canonicalClue(sport: PremierWavelengthSport, id: string): PremierWavelengthClue | undefined {
  if (sport === "ufc") {
    const row = approvedWavelengthCatalog.find(c => c.id === id);
    return row && { id, category: row.category, text: row.text, rating: row.rating };
  }
  if (sport === "nba") {
    const row = nbaWavelengthClues.find(c => c.id === id);
    return row && { id, category: row.category, text: row.text, rating: row.rating, subject: row.subject, era: row.era };
  }
  const row = footballWavelengthPlayableClues.find(c => c.id === id);
  return row && {
    id, category: row.category, text: row.text, rating: row.rating,
    subject: footballWavelengthCanonicalSubjectForClue(row)?.id,
    theme: footballWavelengthThemeFamilyForCategory(row.category),
  };
}

/**
 * Candidate serializers are intentionally not wired to publication. Only a
 * validated, server-owned manifest and its signed-off external calibration
 * evidence may supply the inputs when a release owner wires this adapter.
 */
export function buildApprovedWavelengthWeeklySetup(
  sport: PremierWavelengthSport,
  day: string,
  scheduleVersion: string,
  approved: readonly ApprovedClue[],
  receipt: PoolReceipt,
): OfficialDailySetupPublication {
  const date = new Date(day + "T00:00:00Z");
  const catalog = premierWavelengthCanonicalCatalogVersion(sport);
  if (!isPremierWeeklyVersionFor(scheduleVersion, sport) || !Number.isFinite(date.getTime())
      || date.toISOString().slice(0, 10) !== day || date.getUTCDay() !== 1
      || receipt.policy !== PREMIER_WAVELENGTH_POLICY || receipt.sport !== sport || receipt.catalog !== catalog
      || !/^[a-f0-9]{64}$/.test(receipt.releaseNonce)
      || receipt.clueIds.length !== approved.length || receipt.clueIds.some((id, index) => id !== approved[index]?.id)) {
    throw new Error("Descriptor or approved Premier Wavelength calibration receipt does not match.");
  }
  const facts = new Set<string>();
  const pool = verifyPremierWavelengthPool({
    policy: PREMIER_WAVELENGTH_POLICY, sport, catalog, calibrationRef: receipt.reference,
    clues: approved.map(item => {
      const clue = canonicalClue(sport, item.id);
      if (!clue || item.certification !== "approved" || !item.sourceRef.trim() || !item.factKey.trim()
          || facts.has(item.factKey)) {
        throw new Error("Unapproved, retired, or overlapping Premier Wavelength clue.");
      }
      facts.add(item.factKey);
      return clue;
    }),
  }, sport);
  if (new Set(pool.clues.map(c => Math.floor((c.rating - 1) / 10))).size !== 10) {
    throw new Error("Approved Premier Wavelength pool does not cover all ten rating bands.");
  }

  // Use separate private draws for scoring targets and selector randomness.
  // A public schedule/date is not enough to derive either target.
  const draw = (attempt:number,label:string) => createHmac("sha256",Buffer.from(receipt.releaseNonce,"hex"))
    .update([PREMIER_WAVELENGTH_POLICY,scheduleVersion,day,attempt,label].join("|")).digest();
  for (let attempt = 0; attempt < 32; attempt++) {
    const seed = draw(attempt,"selector").toString("hex");
    const random = seededLineupRandom(seed, "open");
    const firstTarget = draw(attempt,"target-1").readUInt32BE(0) % 100 + 1;
    const secondDraw = draw(attempt,"target-2").readUInt32BE(0) % 99 + 1;
    const secondTarget = secondDraw >= firstTarget ? secondDraw + 1 : secondDraw;
    const first = selectPremierWavelengthClue(pool, firstTarget + (random() > 0.5 ? 3 : -3), firstTarget, random, [], null);
    let second: PremierWavelengthClue;
    try {
      second = selectPremierWavelengthClue(pool, secondTarget + (random() > 0.5 ? 3 : -3), secondTarget, random, [], first.id);
      // In each child keep the other opening outside the adaptive choices.
      selectPremierWavelengthClue(pool, firstTarget, firstTarget, random, [first], second.id);
    } catch {
      continue; // Different approved openings may satisfy this descriptor; never try another pool.
    }
    const child = (round: number, target: number, opening: PremierWavelengthClue, reserved: PremierWavelengthClue): OfficialDailySetupPublication => ({
      setupKey: [PREMIER_WAVELENGTH_POLICY, scheduleVersion, day, round].join(":"),
      contentVersion: PREMIER_WAVELENGTH_POLICY,
      scoringVersion: WAVELENGTH_OFFICIAL_SCORE_CONTRACT_VERSION,
      publicSetup: {
        runtime_version: PREMIER_WAVELENGTH_POLICY,
        initial_state: {
          complete: false, guesses: [], clues: [premierWavelengthPublicClue(opening)], next_guess_number: 1, reveal: null,
        },
      },
      revealSetup: {},
      privateSetupEvidence: {
        seed: seed + "|" + round, target, opening_clue_id: opening.id, reserved_clue_id: reserved.id, game_number: round,
        premier_wavelength_pool: pool,
      },
      privateGradingEvidence: { target },
    });
    return buildTwoGameDailyPublication({
      sport, day, gameType: "wavelength", scheduleVersion,
      children: [child(1, firstTarget, first, second), child(2, secondTarget, second, first)],
    });
  }
  throw new Error("Exact approved Premier Wavelength pool could not build a distinct two-game setup.");
}

