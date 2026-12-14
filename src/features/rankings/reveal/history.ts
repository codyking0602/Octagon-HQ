import type { RankingBoard } from "../engine/schemas";

export interface Placement {
  slug: string;
  board: RankingBoard;
  rank: number;
  rawScore: number;
  ovr: number;
  events: string[];
}

export interface Movement extends Placement {
  previous: Placement | null;
  movement: number;
  scoreChanged: boolean;
  passed: string[];
  passedBy: string[];
  reasons: string[];
  milestones: string[];
  event: string;
}

export interface Edition {
  id: string;
  event: string;
  changes: Movement[];
}


// Rank is board-relative. An anchor or tie-break can move someone without
// changing their raw score, even when their rounded OVR also changes.
export function compareBoards(before: Placement[], after: Placement[], label: string,
  evidence: Record<string, { event: string; result: string }> = {}): Movement[] {
  const prior = new Map(before.map(row => [row.slug, row]));
  return after.flatMap(row => {
    const old = prior.get(row.slug);
    const previous = old?.board === row.board ? old : null;
    const movement = previous ? previous.rank - row.rank : 0;
    const scoreChanged = !!previous && previous.rawScore !== row.rawScore;
    if (previous && !movement && !scoreChanged && previous.ovr === row.ovr) return [];
    const passed: string[] = [];
    const passedBy: string[] = [];
    if (previous) for (const other of after) {
      if (row.board !== other.board) continue;
      const from = prior.get(other.slug);
      const wasAhead = from?.board === row.board && from.rank < previous.rank;
      if (wasAhead && other.rank > row.rank) passed.push(other.slug);
      if (!wasAhead && other.rank < row.rank) passedBy.push(other.slug);
    }
    const milestones: string[] = [];
    if (!previous) milestones.push("New entrant");
    if (row.rank === 1 && previous?.rank !== 1) milestones.push("New No. 1");
    if (previous && previous.rank > 5 && row.rank <= 5) milestones.push("Top 5");
    if (previous && previous.rank > 10 && row.rank <= 10) milestones.push("Top 10");
    if (movement >= 3) milestones.push("Major climb");
    if (passed.length >= 2 || (passed.length && row.rank <= 10)) milestones.push("Overtake");
    const bout = evidence[row.slug];
    const reasons = [!previous ? "First appearance on this board" : scoreChanged
      ? `HQ score ${previous.rawScore.toFixed(2)} → ${row.rawScore.toFixed(2)}`
      : "HQ score unchanged"];
    if (bout) reasons.unshift(bout.result);
    const driver = [...passedBy, ...passed].map(slug => evidence[slug]).find(Boolean);
    return [{ ...row, previous, movement, scoreChanged, passed, passedBy, milestones, reasons,
      event: bout?.event ?? driver?.event ?? label }];
  });
}

export function highlights(edition: Edition) {
  function priority(change: Movement) {
    if (change.milestones.includes("New No. 1")) return 100;
    if (!change.previous) return 90;
    if (change.milestones.includes("Top 5")) return 80;
    if (change.milestones.includes("Top 10")) return 70;
    const weight = change.previous.ovr > change.ovr && change.movement < 0 ? 23 : change.scoreChanged ? 20 : 0;
    return weight + Math.min(15, Math.abs(change.movement));
  }
  return edition.changes.filter(c => !c.previous || c.movement || c.previous.ovr !== c.ovr)
    .sort((a, b) => priority(b) - priority(a) || a.rank - b.rank).slice(0, 5);
}

export function editionLabel(edition: Edition) {
  return ["ufc-335", "ufc-335-v2"].includes(edition.id) ? "Through UFC 335" : edition.event;
}

export function headline(move: Movement, fighterName: (slug: string) => string) {
  const name = fighterName(move.slug);
  if (!move.previous) return `${name} debuts at No. ${move.rank}`;
  if (move.milestones.includes("New No. 1")) return `${name} takes No. 1`;
  if (move.milestones.includes("Top 5")) return `${name} breaks into the Top 5`;
  if (move.milestones.includes("Top 10")) return `${name} enters the Top 10`;
  if (move.milestones.includes("Overtake") && !move.milestones.includes("Major climb")) {
    return `${name} passes ${fighterName(move.passed[0])} for No. ${move.rank}`;
  }
  if (move.movement) return `${name} ${move.movement > 0 ? "climbs" : "drops"} ${Math.abs(move.movement)} to No. ${move.rank}`;
  return `${name} moves to ${move.ovr} OVR`;
}

export interface SkcsMove {
  slug: string;
  rank: number;
  previousRank: number | null;
  event: string;
  reason: string;
}
export interface BroadcastEdition extends Edition { skcs: SkcsMove[] }
export type BroadcastMove = Movement | (SkcsMove & { board: "skcs"; previous: { rank: number } | null; movement: number; milestones: string[]; reasons: string[]; passed: string[] });
export function broadcastMoves(edition: BroadcastEdition): BroadcastMove[] {
  return [...highlights(edition), ...(edition.skcs ?? []).map(m => ({
    ...m, board: "skcs" as const, previous: m.previousRank === null ? null : { rank: m.previousRank },
    movement: m.previousRank === null ? 0 : m.previousRank - m.rank,
    milestones: m.previousRank === null ? ["New entrant"] : m.previousRank > 5 && m.rank <= 5 ? ["Top 5"] : m.previousRank - m.rank >= 3 ? ["Major climb"] : [],
    reasons: [m.reason], passed: [],
  }))];
}
export function broadcastBoards(edition: BroadcastEdition) {
  return edition.changes.length && edition.skcs?.length ? "ALL-TIME & SKCS" : edition.skcs?.length ? "SKCS" : "ALL-TIME";
}
export function resolveBroadcast(editions: BroadcastEdition[] | undefined, requested: string | null) {
  if (!requested) return undefined;
  return editions?.find(item => item.id === (requested === "ufc-335" ? "ufc-335-v2" : requested));
}
