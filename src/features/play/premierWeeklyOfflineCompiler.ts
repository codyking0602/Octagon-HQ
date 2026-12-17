import { isPremierWeeklyVersionFor, premierWeeklySportForVersion } from "../../../supabase/functions/daily-challenge-runtime/premierWeeklyIdentity";
/** Offline-only preparation. The runtime consumes sealed SQL rows, not this
 * module. Never commit the compiled output or import it into client code. */
import { createHash } from "node:crypto";
import {
  assertPremierWeeklyManifest, type PremierWeeklyItem, type PremierWeeklyManifest,
  type PremierWeeklySlot, type PremierWeeklySport,
} from "../../../supabase/functions/daily-challenge-runtime/premierWeeklyContract";
import { approvedNbaBarTriviaWeeklyPublication } from "../nba/nbaBarTriviaDailyPublication";
import { buildApprovedAverageFanWeeklySetup } from "./averageFanDailyRuntime";
import { buildApprovedBarTriviaWeeklySetup } from "./barTriviaDailyRuntime";
import { buildApprovedSportsFeudWeeklySetup } from "./familyFeudDailyCore";
import { buildApprovedFindLeaderWeeklySetup } from "./findLeaderPremierWeeklySetup";
import { buildApprovedHigherLowerWeeklySetup } from "./higherLowerPremierWeeklySetup";
import { buildApprovedMillionaireWeeklySetup } from "./millionaireDailyRuntime";
import { buildApprovedWavelengthWeeklySetup } from "./wavelengthPremierWeeklySetup";
import { buildApprovedWhoAmIWeeklySetup } from "./whoAmIPremierWeeklySetup";
import type { OfficialDailySetupPublication } from "./todaysChallengeRuntime";

export type PremierWeeklyOfflineBinding =
  | { readonly game: "millionaire"; readonly run: Parameters<typeof buildApprovedMillionaireWeeklySetup>[5] }
  | { readonly game: "sports_feud"; readonly pack: Parameters<typeof buildApprovedSportsFeudWeeklySetup>[3]["pack"] }
  | { readonly game: "who_am_i"; readonly selections: Parameters<typeof buildApprovedWhoAmIWeeklySetup>[2] }
  | { readonly game: "find_leader"; readonly selections: Parameters<typeof buildApprovedFindLeaderWeeklySetup>[2] }
  | { readonly game: "wavelength"; readonly calibration: Parameters<typeof buildApprovedWavelengthWeeklySetup>[4] }
  | { readonly game: "higher_lower"; readonly catalog: Parameters<typeof buildApprovedHigherLowerWeeklySetup>[4] };

function bind<G extends PremierWeeklyOfflineBinding["game"]>(
  binding: PremierWeeklyOfflineBinding | undefined, game: G,
): Extract<PremierWeeklyOfflineBinding, { game: G }> {
  if (!binding || binding.game !== game) throw new Error(`Missing exact private evidence for ${game}.`);
  return binding as Extract<PremierWeeklyOfflineBinding, { game: G }>;
}

const stableJson = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record).sort().map(key => `${JSON.stringify(key)}:${stableJson(record[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
};

// SQL uses JSONB object semantics: remove undefined keys and reject nonfinite
// numbers rather than silently turning a corrupt stat into null.
export function normalizePremierWeeklyJson(value: unknown): unknown {
  const encoded = JSON.stringify(value, (_key, child) => {
    if (typeof child === "number" && !Number.isFinite(child)) throw new Error("Nonfinite Premier Weekly datum.");
    if (typeof child === "bigint" || typeof child === "function" || typeof child === "symbol") {
      throw new Error("Non-JSON Premier Weekly datum.");
    }
    return child;
  });
  return JSON.parse(encoded);
}

export async function premierWeeklyDigest(value: unknown): Promise<string> {
  return createHash("sha256").update(stableJson(normalizePremierWeeklyJson(value)), "utf8").digest("hex");
}

function sportFor(manifest: PremierWeeklyManifest): PremierWeeklySport {
  const sport = premierWeeklySportForVersion(manifest.version);
  if (!sport) throw new Error("Invalid Premier Weekly release version.");
  return sport;
}

export function buildPremierWeeklyOfflineBoard(
  slot: PremierWeeklySlot, sport: PremierWeeklySport, day: string,
  version: PremierWeeklyManifest["version"], index: number, binding?: PremierWeeklyOfflineBinding,
): OfficialDailySetupPublication {
  if (!isPremierWeeklyVersionFor(version, sport)
    || (sport === "football" ? slot.league !== "nfl" && slot.league !== "cfb" : slot.league !== sport)) {
    throw new Error("Premier Weekly board has the wrong sport or league.");
  }
  const ids = (...groups: string[]) => groups.flatMap(group => {
    const items = slot.groups[group];
    if (!items) throw new Error(`Missing certified Premier Weekly group: ${group}.`);
    return items.map(item => item.id);
  });
  switch (slot.game) {
    case "average_fan":
      if (binding) throw new Error("Unexpected private binding for Average Fan.");
      return buildApprovedAverageFanWeeklySetup(slot.league, day, version, {
        questionIds: ids("grade2", "grade3", "grade4", "grade5"), finalQuestionId: ids("final")[0]!,
      });
    case "bar_trivia": {
      if (binding) throw new Error("Unexpected private binding for Bar Trivia.");
      const questions = ids("round1", "round2", "round3", "lastCall");
      return slot.league === "nba" ? approvedNbaBarTriviaWeeklyPublication(day, version, index, questions)
        : buildApprovedBarTriviaWeeklySetup(slot.league, day, version, questions);
    }
    case "millionaire": {
      const { run } = bind(binding, slot.game);
      return buildApprovedMillionaireWeeklySetup(slot.league, day, version, index,
        ids("q1", "q2", "q3", "q4", "q5", "q6", "q7", "q8"), run);
    }
    case "sports_feud":
      return buildApprovedSportsFeudWeeklySetup(slot.league, day, version, {
        main: ids("main"), fast: ids("fast"), pack: bind(binding, slot.game).pack,
      });
    case "who_am_i": {
      const selections = bind(binding, slot.game).selections;
      if (selections.some((selection, round) => ids(`round${round + 1}`).some((id, clue) => id !== selection.clueIds[clue]))) {
        throw new Error("Who Am I private ladder differs from the certified clue IDs.");
      }
      return buildApprovedWhoAmIWeeklySetup(day, version, selections);
    }
    case "find_leader": {
      const selections = bind(binding, slot.game).selections;
      if (selections.some((selection, round) => ids(`round${round + 1}`)[0] !== selection.sourceSetupKey)) {
        throw new Error("Find the Leader private board differs from the certified source key.");
      }
      return buildApprovedFindLeaderWeeklySetup(day, version, selections);
    }
    case "wavelength":
      return buildApprovedWavelengthWeeklySetup(sport, day, version, slot.groups.cluePool!, bind(binding, slot.game).calibration);
    case "higher_lower":
      return buildApprovedHigherLowerWeeklySetup(sport, day, version,
        [slot.groups.round1!, slot.groups.round2!] as readonly [readonly PremierWeeklyItem[], readonly PremierWeeklyItem[]],
        bind(binding, slot.game).catalog);
  }
}

/** Digest binds exact render/scoring bytes and current source evidence, not only
 * question IDs. The caller writes these private rows and then seals in a single
 * transaction. This is not an activation or a substitute for editorial review. */
export async function compilePremierWeeklyRelease(
  manifest: PremierWeeklyManifest,
  bindings: Readonly<Partial<Record<number, PremierWeeklyOfflineBinding>>>,
) {
  assertPremierWeeklyManifest(manifest);
  for (const key of Object.keys(bindings)) {
    const index = Number(key);
    if (!Number.isInteger(index) || String(index) !== key || index < 0 || index >= manifest.slots.length) {
      throw new Error("Unexpected binding outside the Premier Weekly slate.");
    }
  }
  const base = Date.parse(manifest.anchorMonday + "T00:00:00Z");
  const sport = sportFor(manifest);
  const keys = new Set<string>();
  const boards = manifest.slots.map((slot, index) => {
    const day = new Date(base + index * 7 * 86_400_000).toISOString().slice(0, 10);
    const publication = buildPremierWeeklyOfflineBoard(slot, sport, day, manifest.version, index, bindings[index]);
    if (!publication.setupKey.split(":").includes(manifest.version) || !publication.setupKey.split(":").includes(day)
      || keys.has(publication.setupKey) || !publication.contentVersion || !publication.scoringVersion) {
      throw new Error("Noncanonical or repeated compiled Premier Weekly setup identity.");
    }
    keys.add(publication.setupKey);
    return {
      version: manifest.version, slot: index, league: slot.league, game_type: slot.game,
      setup_key: publication.setupKey, content_version: publication.contentVersion, scoring_version: publication.scoringVersion,
      public_setup: publication.publicSetup, reveal_setup: publication.revealSetup,
      private_setup_evidence: publication.privateSetupEvidence,
      private_grading_evidence: publication.privateGradingEvidence,
    };
  });
  const snapshot = normalizePremierWeeklyJson(boards) as typeof boards;
  const certification_sha256 = await premierWeeklyDigest({ manifest, boards: snapshot });
  return { release: { version: manifest.version, sport, anchor_monday: manifest.anchorMonday, certification_sha256 }, boards: snapshot };
}

