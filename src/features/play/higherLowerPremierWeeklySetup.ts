import { isPremierWeeklyVersionFor } from "../../../supabase/functions/daily-challenge-runtime/premierWeeklyIdentity";
import {
  FOOTBALL_HIGHER_LOWER_VERSION, footballHigherLowerQuestionEvidence, footballHigherLowerSemanticPairKey,
  parseFootballHigherLowerBoard, type FootballHigherLowerQuestion,
} from "../back-room/footballHigherLowerModel";
import { NBA_HIGHER_LOWER_VERSION, nbaHigherLowerSemanticPairKey, parseNbaHigherLowerBoard, type NbaHigherLowerQuestion } from "../nba/nbaHigherLowerModel";
import { NBA_HIGHER_LOWER_SERVER_VERSION, nbaHigherLowerPublicQuestion } from "../nba/nbaHigherLowerDailyPublication";
import { FOOTBALL_HIGHER_LOWER_OFFICIAL_VERSION, footballHigherLowerPublicQuestion } from "./footballHigherLowerDailyRuntime";
import { UFC_HIGHER_LOWER_OFFICIAL_VERSION, ufcHigherLowerPublicQuestion } from "./ufcHigherLowerDailyRuntime";
import {
  UFC_HIGHER_LOWER_FIGHTERS, UFC_HIGHER_LOWER_METRIC_LABELS, UFC_HIGHER_LOWER_VERSION,
  parseUfcHigherLowerBoard, type UfcHigherLowerQuestion,
} from "./ufcHigherLowerModel";
import { OFFICIAL_SCORE_CONTRACT_VERSION } from "./officialScoreContract";
import { buildTwoGameDailyPublication } from "./dailyTwoGameRuntime";
import type { OfficialDailySetupPublication } from "./todaysChallengeRuntime";

type Sport = "ufc" | "football" | "nba";
type Question = UfcHigherLowerQuestion | FootballHigherLowerQuestion | NbaHigherLowerQuestion;
type Item = { readonly id: string; readonly factKey: string; readonly sourceRef: string; readonly certification: "approved" };
type CatalogEntry = Item & { readonly sport: Sport; readonly question: Question };
type Rounds = readonly [readonly Item[], readonly Item[]];

const ufcFighters = new Map(UFC_HIGHER_LOWER_FIGHTERS.map(row => [row.id, row]));
function nonblank(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value === value.trim();
}
function requireBoard<T>(board: T | null): T {
  if (!board) throw new Error("Invalid approved Premier Higher or Lower board.");
  return board;
}
function validateShape(q: Question) {
  if (!nonblank(q.id) || !nonblank(q.metricKey) || !nonblank(q.metricLabel)
    || !["approachable", "competitive", "tough"].includes(q.difficulty)
    || (q.note !== undefined && typeof q.note !== "string")
    || !q.known || !q.hidden || !Number.isFinite(q.known.value) || !Number.isFinite(q.hidden.value)
    || q.known.value === q.hidden.value || q.answer !== (q.hidden.value > q.known.value ? "higher" : "lower")) {
    throw new Error("Invalid approved Premier Higher or Lower answer evidence.");
  }
  for (const row of [q.known, q.hidden]) {
    if (!nonblank(row.subjectId) || !nonblank(row.name) || typeof row.context !== "string"
      || !nonblank(row.formattedValue)) throw new Error("Invalid approved Premier Higher or Lower subject.");
  }
  if (q.known.subjectId === q.hidden.subjectId) throw new Error("Higher or Lower cannot compare a subject to itself.");
}

// Select only the native schema fields. Editorial metadata and unknown fields
// must never pass through the canonical public projections' object spreads.
function cleanQuestion(value: Question): Question {
  const q = structuredClone(value);
  const base = { id: q.id, metricKey: q.metricKey, metricLabel: q.metricLabel, difficulty: q.difficulty,
    answer: q.answer, ...(q.note === undefined ? {} : { note: q.note }) };
  const subject = (x: Question["known"]) => ({
    subjectId: x.subjectId, name: x.name, context: x.context, value: x.value, formattedValue: x.formattedValue,
  });
  if ("league" in q) {
    const row = (s: FootballHigherLowerQuestion["known"]) => ({
      ...subject(s), ...(s.referenceYear === undefined ? {} : { referenceYear: s.referenceYear }),
    });
    return { ...base, league: q.league, category: q.category, known: row(q.known), hidden: row(q.hidden) } as FootballHigherLowerQuestion;
  }
  if ("photoSrc" in q.known) {
    const row = (s: UfcHigherLowerQuestion["known"]) => ({ ...subject(s), photoSrc: s.photoSrc });
    const ufc = q as UfcHigherLowerQuestion;
    return { ...base, category: ufc.category, known: row(ufc.known), hidden: row(ufc.hidden) } as UfcHigherLowerQuestion;
  }
  const row = (s: NbaHigherLowerQuestion["known"]) => ({
    ...subject(s), nbaId: s.nbaId, ...(s.season === undefined ? {} : { season: s.season }),
  });
  const nba = q as NbaHigherLowerQuestion;
  return { ...base, category: nba.category, known: row(nba.known), hidden: row(nba.hidden) } as NbaHigherLowerQuestion;
}

/** Internal serializer. Only pass a server-owned catalog and validated manifest
 * groups. The catalog, not dates/seeds/latest candidate banks, owns exact rows. */
export function buildApprovedHigherLowerWeeklySetup(
  sport: Sport, day: string, scheduleVersion: string, selected: Rounds, catalog: readonly CatalogEntry[],
): OfficialDailySetupPublication {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(day) ? new Date(day + "T12:00:00Z") : new Date(NaN);
  if (!["ufc", "football", "nba"].includes(sport) || !isPremierWeeklyVersionFor(scheduleVersion, sport)
    || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== day || date.getUTCDay() !== 1
    || selected.length !== 2 || selected.some(round => round.length !== 10)) {
    throw new Error("Invalid Premier Higher or Lower descriptor.");
  }
  const canonical = new Map<string, CatalogEntry>();
  for (const entry of catalog) {
    if (entry.sport !== sport) continue;
    if (!nonblank(entry.id) || canonical.has(entry.id)) throw new Error("Ambiguous Higher or Lower catalog ID.");
    canonical.set(entry.id, entry);
  }
  const ids = new Set<string>(), facts = new Set<string>(), pairs = new Set<string>();
  const bind = (items: readonly Item[], index: number): OfficialDailySetupPublication => {
    const questions: Question[] = [];
    const rowEvidence: Item[] = [];
    for (const item of items) {
      const row = canonical.get(item.id);
      if (!row || item.certification !== "approved" || row.certification !== "approved"
        || !nonblank(item.factKey) || !nonblank(item.sourceRef) || item.factKey !== row.factKey
        || item.sourceRef !== row.sourceRef || row.question?.id !== item.id || ids.has(item.id) || facts.has(item.factKey)) {
        throw new Error("Missing, unapproved, or duplicate Higher or Lower row evidence.");
      }
      validateShape(row.question);
      const q = cleanQuestion(row.question);
      let pair: string;
      if (sport === "football" && "league" in q) {
        footballHigherLowerQuestionEvidence(q);
        pair = footballHigherLowerSemanticPairKey(q.known.subjectId, q.hidden.subjectId);
      } else if (sport === "ufc" && !("league" in q) && "photoSrc" in q.known) {
        const ufc = q as UfcHigherLowerQuestion;
        if (UFC_HIGHER_LOWER_METRIC_LABELS[ufc.metricKey] !== q.metricLabel) throw new Error("Invalid UFC comparison metric.");
        for (const s of [ufc.known, ufc.hidden]) {
          const fighter = ufcFighters.get(s.subjectId);
          if (!fighter || fighter.name !== s.name || fighter.totals[ufc.metricKey] !== s.value
            || s.formattedValue !== s.value.toLocaleString("en-US")
            || s.photoSrc !== `/assets/fighters/${fighter.slug}-thumb.webp`) {
            throw new Error("Unbound UFC Higher or Lower comparison fact.");
          }
        }
        pair = [q.known.subjectId, q.hidden.subjectId].sort().join("|");
      } else if (sport === "nba" && !("league" in q) && "nbaId" in q.known && "nbaId" in q.hidden) {
        // Daily NBA publishes the source comparison ID. Unlike UFC and
        // Football, its real native ID never encodes the answer direction.
        if (q.id !== `${q.metricKey}:${q.known.subjectId}:${q.hidden.subjectId}`
          || /(?:^|:)higher(?:$|:)|(?:^|:)lower(?:$|:)/i.test(q.id)) {
          throw new Error("NBA Higher or Lower row is not a native target-independent comparison.");
        }
        pair = nbaHigherLowerSemanticPairKey(q.known.name, q.hidden.name);
      } else {
        throw new Error("Wrong sport for Higher or Lower comparison.");
      }
      if (pairs.has(pair)) throw new Error("Duplicate or reversed Higher or Lower matchup.");
      ids.add(item.id); facts.add(item.factKey); pairs.add(pair);
      questions.push(q); rowEvidence.push({ id: item.id, factKey: item.factKey, sourceRef: item.sourceRef, certification: "approved" });
    }
    const seed = `official-slot-premier-${scheduleVersion}-${day}-${index}`;
    const grading = { question_ids: questions.map(q => q.id), correct_choices: questions.map(q => q.answer) };
    const setup = (
      board: object, league: string, contentVersion: string, current: object, reveal: readonly object[],
    ): OfficialDailySetupPublication => ({
      setupKey: `${contentVersion}:${scheduleVersion}:${day}:${index}`,
      contentVersion, scoringVersion: OFFICIAL_SCORE_CONTRACT_VERSION,
      publicSetup: { runtime_version: contentVersion, league, question_count: 10,
        initial_state: { complete: false, index: 0, correct_count: 0, answers: [], current_question: current, last_result: null } },
      revealSetup: { questions: reveal },
      privateSetupEvidence: { board, premier_row_evidence: rowEvidence },
      privateGradingEvidence: grading,
    });
    if (sport === "football") {
      const board = requireBoard(parseFootballHigherLowerBoard({ version: FOOTBALL_HIGHER_LOWER_VERSION, seed, scope: "MIXED", questions }));
      if (board.questions.filter(q => q.league === "NFL").length !== 5) throw new Error("Premier Football Higher or Lower requires five NFL and five CFB comparisons per round.");
      return setup(board, "MIXED", FOOTBALL_HIGHER_LOWER_OFFICIAL_VERSION, footballHigherLowerPublicQuestion(board.questions[0]!, 0),
        board.questions.map(q => ({ id: q.id, league: q.league, category: q.category, metricLabel: q.metricLabel, answer: q.answer, known: q.known, hidden: q.hidden })));
    }
    if (sport === "ufc") {
      const board = requireBoard(parseUfcHigherLowerBoard({ version: UFC_HIGHER_LOWER_VERSION, seed, questions }));
      return setup(board, "UFC", UFC_HIGHER_LOWER_OFFICIAL_VERSION, ufcHigherLowerPublicQuestion(board.questions[0]!, 0),
        board.questions.map(q => ({ id: q.id, category: q.category, metricLabel: q.metricLabel, note: q.note, answer: q.answer, known: q.known, hidden: q.hidden })));
    }
    const board = requireBoard(parseNbaHigherLowerBoard({ version: NBA_HIGHER_LOWER_VERSION, seed, questions }));
    return setup(board, "NBA", NBA_HIGHER_LOWER_SERVER_VERSION, nbaHigherLowerPublicQuestion(board.questions[0]!),
      board.questions.map(q => ({ id: q.id, answer: q.answer, known: q.known, hidden: q.hidden })));
  };
  return buildTwoGameDailyPublication({ sport, day, scheduleVersion, gameType: "higher_lower", children: [bind(selected[0], 0), bind(selected[1], 1)] });
}

