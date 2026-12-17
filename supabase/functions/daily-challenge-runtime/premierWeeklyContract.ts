/**
 * Server-side release contract only. An approved manifest and a matching
 * server-owned schedule descriptor are required; importing this module does
 * not activate a game, change any RPC, or alter historic publication.
 */
/** Proposed first order; acceptance is based on the approved weights. */
export const PREMIER_WEEKLY_ROTATION = [
  "millionaire", "average_fan", "sports_feud", "bar_trivia", "who_am_i", "millionaire",
  "wavelength", "average_fan", "find_leader", "sports_feud", "higher_lower", "bar_trivia",
] as const;

export type PremierWeeklyGame = typeof PREMIER_WEEKLY_ROTATION[number];
export type PremierWeeklyLeague = "ufc" | "nfl" | "cfb" | "nba";
export type PremierWeeklySport = "ufc" | "football" | "nba";
export type PremierWeeklyVersion = `${PremierWeeklySport}-weekly-premier-v1`;

export interface PremierWeeklyItem {
  /** Canonical immutable source content ID (a ladder or comparison where appropriate). */
  readonly id: string;
  /** Semantic answer/fact ID assigned by the editorial audit, not inferred from the prompt. */
  readonly factKey: string;
  readonly sourceRef: string;
  readonly certification: "approved";
}

export interface PremierWeeklySlot {
  readonly game: PremierWeeklyGame;
  readonly league: PremierWeeklyLeague;
  /** Per-group partition verified by game serializers before publication. */
  readonly groups: Readonly<Record<string, readonly PremierWeeklyItem[]>>;
}

export interface PremierWeeklyManifest {
  readonly version: PremierWeeklyVersion;
  readonly anchorMonday: string;
  /** A stable reference to the approved editorial ledger and validation evidence. */
  readonly certificationRef: string;
  readonly slots: readonly PremierWeeklySlot[];
}

const exactGroupSizes: Record<Exclude<PremierWeeklyGame, "wavelength">, Readonly<Record<string, number>>> = {
  millionaire: { q1: 1, q2: 1, q3: 1, q4: 1, q5: 1, q6: 1, q7: 1, q8: 1 },
  average_fan: { grade2: 2, grade3: 2, grade4: 2, grade5: 2, final: 1 },
  sports_feud: { main: 2, fast: 5 },
  bar_trivia: { round1: 3, round2: 3, round3: 3, lastCall: 1 },
  who_am_i: { round1: 10, round2: 10 },
  find_leader: { round1: 1, round2: 1 },
  higher_lower: { round1: 10, round2: 10 },
};
const dayMs = 86_400_000;

function calendarDay(value: string): number {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error("Invalid Premier Weekly calendar date.");
  }
  const ms = Date.parse(`${value}T00:00:00Z`);
  if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 10) !== value) {
    throw new Error("Invalid Premier Weekly calendar date.");
  }
  return ms / dayMs;
}

function nonblank(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value === value.trim();
}

function leaguesForVersion(version: string): readonly PremierWeeklyLeague[] | undefined {
  switch (version) {
    case "ufc-weekly-premier-v1": return ["ufc"];
    case "football-weekly-premier-v1": return ["nfl", "cfb"];
    case "nba-weekly-premier-v1": return ["nba"];
    default: return undefined;
  }
}

/** Never use elapsed UTC hours to choose a Chicago calendar week. */
export function premierWeeklyCentralDay(at: Date): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(at);
  const part = (type: "year" | "month" | "day") => parts.find((part) => part.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function assertPremierWeeklyManifest(manifest: PremierWeeklyManifest): void {
  const leagues = leaguesForVersion(manifest.version);
  const anchor = calendarDay(manifest.anchorMonday);
  // Football has one published board per week. Two balanced 12-week blocks
  // give NFL and CFB a complete slate each without competing publications.
  if (!leagues || !nonblank(manifest.certificationRef)
    || new Date(anchor * dayMs).getUTCDay() !== 1
    || manifest.slots.length !== PREMIER_WEEKLY_ROTATION.length * leagues.length) {
    throw new Error("Invalid Premier Weekly release manifest.");
  }
  const weights = new Map<PremierWeeklyGame, number>();
  for (const game of PREMIER_WEEKLY_ROTATION) weights.set(game, (weights.get(game) ?? 0) + 1);
  const perLeague = new Map(leagues.map((league) => [league, new Map(weights)]));
  let remaining = new Map(weights);
  const content = new Set<string>();
  const facts = new Set<string>();
  for (const [index, slot] of manifest.slots.entries()) {
    if (index % PREMIER_WEEKLY_ROTATION.length === 0) remaining = new Map(weights);
    const count = remaining.get(slot.game) ?? 0;
    const leagueWeights = perLeague.get(slot.league);
    const leagueCount = leagueWeights?.get(slot.game) ?? 0;
    if (count === 0 || leagueCount === 0 || !leagueWeights) {
      throw new Error(`Premier Weekly slot ${index + 1} is for the wrong game or league.`);
    }
    remaining.set(slot.game, count - 1);
    leagueWeights.set(slot.game, leagueCount - 1);
    const groups = Object.entries(slot.groups);
    if (slot.game === "wavelength") {
      // A separate calibration/stress receipt is required when the game adapter
      // binds this pool. Eight is the structural floor for a two-by-four game.
      if (groups.length !== 1 || groups[0]?.[0] !== "cluePool" || groups[0][1].length < 8) {
        throw new Error("Invalid Premier Wavelength clue pool.");
      }
    } else {
      const required = exactGroupSizes[slot.game];
      if (groups.length !== Object.keys(required).length
        || !Object.entries(required).every(([key, size]) => slot.groups[key]?.length === size)) {
        throw new Error(`Invalid formatting for Premier Weekly slot ${index + 1}.`);
      }
    }
    for (const [, items] of groups) {
      for (const item of items) {
        if (item.certification !== "approved" || !nonblank(item.id)
          || !nonblank(item.factKey) || !nonblank(item.sourceRef)
          || content.has(item.id) || facts.has(item.factKey)) {
          throw new Error(`Unapproved or overlapping content in Premier Weekly slot ${index + 1}.`);
        }
        content.add(item.id);
        facts.add(item.factKey);
      }
    }
  }
}

/**
 * Resolve only the exact server descriptor. Intentionally has no expired-row
 * substitution or repeat of the first cycle. The caller remains responsible
 * for canonical DB authorization, game serialization and immutable snapshots.
 */
export function premierWeeklySlotForDescriptor(
  manifest: PremierWeeklyManifest,
  descriptor: { readonly centralDay: string; readonly scheduleVersion: string; readonly expectedGame: string },
): PremierWeeklySlot {
  assertPremierWeeklyManifest(manifest);
  if (descriptor.scheduleVersion !== manifest.version) {
    throw new Error("Premier Weekly schedule version mismatch.");
  }
  const offset = calendarDay(descriptor.centralDay) - calendarDay(manifest.anchorMonday);
  const slot = offset >= 0 && offset % 7 === 0 ? manifest.slots[offset / 7] : undefined;
  if (!slot || descriptor.expectedGame !== slot.game) {
    throw new Error("No approved Premier Weekly board for this descriptor.");
  }
  return slot;
}
