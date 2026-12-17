import { premierWeeklySportForVersion } from "../../../supabase/functions/daily-challenge-runtime/premierWeeklyIdentity";
import { seededLineupRandom } from "./lineupModel";
import { desiredWavelengthCorrection } from "./wavelengthEngine";
import type { OfficialDailyAdvanceResult, OfficialDailyRuntimeContext } from "./todaysChallengeRuntime";

/** Never reinterpret a persisted pool with a newer selector; add a new version. */
export const PREMIER_WAVELENGTH_POLICY = "wavelength-premier-frozen-v1" as const;
export type PremierWavelengthSport = "ufc" | "football" | "nba";
export interface PremierWavelengthClue {
  id: string;
  category: string;
  text: string;
  rating: number;
  subject?: string;
  theme?: string;
  era?: string;
}
export interface PremierWavelengthPool {
  policy: typeof PREMIER_WAVELENGTH_POLICY;
  sport: PremierWavelengthSport;
  catalog: string;
  calibrationRef: string;
  clues: readonly PremierWavelengthClue[];
}

const validString = (row: unknown): row is string => typeof row === "string" && row.trim() === row && row.length > 0;
const validNumber = (row: unknown): row is number => typeof row === "number" && Number.isInteger(row) && row >= 1 && row <= 100;

function object(row: unknown): Record<string, unknown> {
  if (!row || Array.isArray(row) || typeof row !== "object") throw new Error("Invalid Premier Wavelength evidence.");
  return row as Record<string, unknown>;
}

export function verifyPremierWavelengthPool(raw: unknown, sport: PremierWavelengthSport): PremierWavelengthPool {
  const pool = object(raw);
  if (pool.policy !== PREMIER_WAVELENGTH_POLICY || pool.sport !== sport
      || !validString(pool.catalog) || !validString(pool.calibrationRef)
      || !Array.isArray(pool.clues) || pool.clues.length < 8 || pool.clues.length > 1_000) {
    throw new Error("Invalid versioned Premier Wavelength pool.");
  }
  const seen = new Set<string>();
  const clues = pool.clues.map((rawClue) => {
    const row = object(rawClue);
    const { id, category, text, rating, subject, theme, era } = row;
    if (!validString(id) || seen.has(id) || !validString(category) || !validString(text) || !validNumber(rating)
        || (subject != null && !validString(subject)) || (theme != null && !validString(theme))
        || (era != null && !validString(era)) || (sport === "nba" && (!subject || !era))
        || (sport === "football" && !theme)) {
      throw new Error("Invalid or duplicate frozen Premier Wavelength clue.");
    }
    seen.add(id);
    return { id, category, text, rating, ...(subject ? { subject } : {}), ...(theme ? { theme } : {}), ...(era ? { era } : {}) };
  });
  return { policy: PREMIER_WAVELENGTH_POLICY, sport, catalog: pool.catalog, calibrationRef: pool.calibrationRef, clues };
}

export function premierWavelengthPublicClue({id, category, text}: PremierWavelengthClue) {
  return { id, category, text };
}

/**
 * Versioned selector for frozen boards. Within each round category/subject
 * diversity and exact pool membership are hard constraints. Never reach into
 * another pool. Reserve the other game's opening to prevent an opening clash.
 */
export function selectPremierWavelengthClue(
  pool: PremierWavelengthPool,
  desired: number,
  target: number,
  random: () => number,
  used: readonly PremierWavelengthClue[],
  reserved: string | null,
  direction = 0,
  previousGameIds: readonly string[] = [],
): PremierWavelengthClue {
  const usedIds = new Set([...used.map(c => c.id), ...previousGameIds]);
  const categories = new Set(used.map(c => c.category));
  const subjects = new Set(used.flatMap(c => c.subject ? [c.subject] : []));
  const themes = new Set(used.map(c => c.theme));
  const eras = new Set(used.map(c => c.era));
  let candidates = pool.clues.filter(c => c.id !== reserved && !usedIds.has(c.id)
    && !categories.has(c.category) && (!c.subject || !subjects.has(c.subject)));
  if (used.length < 3) {
    // Before preferring proximity, ensure this choice can still complete a
    // four-category/four-subject round. At most three search levels.
    const canFinish = (from: readonly PremierWavelengthClue[], missing: number): boolean => {
      if (missing === 0) return true;
      return from.some((c, index) => canFinish(from.slice(index + 1)
        .filter(n => n.category !== c.category && (!c.subject || n.subject !== c.subject)), missing - 1));
    };
    candidates = candidates.filter(c => canFinish(candidates.filter(n => n.category !== c.category
      && (!c.subject || n.subject !== c.subject)), 3 - used.length));
  }
  if (!candidates.length) throw new Error("Approved Premier Wavelength pool cannot complete the round.");
  if (direction !== 0 && (pool.sport !== "nba" || desired !== target)) {
    const matching = candidates.filter(c => direction > 0 ? c.rating > target : c.rating < target);
    if (matching.length) candidates = matching;
  }
  if (pool.sport === "football") {
    const variety = candidates.filter(c => !themes.has(c.theme));
    if (variety.length) candidates = variety;
  }
  const jitter = pool.sport === "nba" ? 4 : pool.sport === "football" ? 2 : 2.5;
  const [best] = candidates.map(clue => ({
    clue, cost: Math.abs(clue.rating - desired) + random() * jitter
      + (pool.sport === "nba" && eras.has(clue.era) ? 2.5 : 0),
  })).sort((a, b) => a.cost - b.cost || a.clue.id.localeCompare(b.clue.id));
  return best!.clue;
}

export function isPremierWavelengthChild(context: OfficialDailyRuntimeContext) {
  // If persisted evidence is missing, fail closed for Premier instead of
  // falling through to the historical catalog. Legacy keys remain untouched.
  return "premier_wavelength_pool" in context.privateSetupEvidence
    || context.setupKey.includes(PREMIER_WAVELENGTH_POLICY)
    || context.setupKey.split(/[:|]/).some(part => premierWeeklySportForVersion(part) !== undefined);
}

export function advancePremierWavelengthChild(
  context: OfficialDailyRuntimeContext,
  action: unknown,
  sport: PremierWavelengthSport,
): OfficialDailyAdvanceResult {
  const evidence = context.privateSetupEvidence;
  const pool = verifyPremierWavelengthPool(evidence.premier_wavelength_pool, sport);
  const { target, seed, opening_clue_id: opening, reserved_clue_id: reserved, game_number: game } = evidence;
  const previousGameIds = evidence.premier_wavelength_previous_clue_ids ?? [];
  if ((game !== 1 && game !== 2) || !Array.isArray(previousGameIds)
      || previousGameIds.length !== (game === 1 ? 0 : 4)
      || !previousGameIds.every(id => validString(id) && pool.clues.some(clue => clue.id === id))
      || new Set(previousGameIds).size !== previousGameIds.length
      || previousGameIds.includes(opening)
      || (game === 2 && previousGameIds[0] !== reserved)) {
    throw new Error("Invalid previous game evidence for Premier Wavelength.");
  }
  if (context.gameType !== "wavelength" || !validNumber(target) || !validString(seed)
      || !validString(opening) || !validString(reserved) || opening === reserved
      || target !== context.privateGradingEvidence.target
      || !pool.clues.some(c => c.id === reserved)) {
    throw new Error("Invalid Premier Wavelength child binding.");
  }
  const guess = object(action).guess;
  const prev = context.submissionState.guesses ?? [];
  const priorIds = context.submissionState.clue_ids ?? [opening];
  if (!validNumber(guess) || !Array.isArray(prev) || prev.length >= 4 || !prev.every(validNumber)
      || !Array.isArray(priorIds) || !priorIds.every(validString)
      || priorIds.length !== prev.length + 1 || priorIds[0] !== opening
      || priorIds.includes(reserved) || priorIds.some(id => previousGameIds.includes(id))
      || new Set(priorIds).size !== priorIds.length) {
    throw new Error("Invalid Premier Wavelength progress.");
  }
  const used = priorIds.map(id => {
    const clue = pool.clues.find(candidate => candidate.id === id);
    if (!clue) throw new Error("Saved Premier Wavelength clue is outside the frozen pool.");
    return clue;
  });
  const subjects = used.flatMap(c => c.subject ? [c.subject] : []);
  if (new Set(used.map(c => c.category)).size !== used.length || new Set(subjects).size !== subjects.length) {
    throw new Error("Saved Premier Wavelength clue diversity is invalid.");
  }
  const guesses = [...prev, guess];
  const complete = guesses.length === 4;
  if (!complete) {
    const random = seededLineupRandom(PREMIER_WAVELENGTH_POLICY, seed, "adaptive", guesses.length, ...guesses);
    used.push(selectPremierWavelengthClue(
      pool, desiredWavelengthCorrection(target, guess, guesses.length), target, random,
      used, reserved, Math.sign(target - guess), previousGameIds,
    ));
  }
  const finalSubmission = complete ? { guesses } : null;
  return {
    submissionState: { guesses, clue_ids: used.map(c => c.id), final_submission: finalSubmission },
    publicState: {
      complete, guesses, clues: used.map(premierWavelengthPublicClue),
      next_guess_number: complete ? null : guesses.length + 1,
      reveal: complete ? { target, clues: used.map(c => ({ ...premierWavelengthPublicClue(c), rating: c.rating })) } : null,
    },
    complete, finalSubmission,
  };
}

