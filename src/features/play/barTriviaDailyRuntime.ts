import { PREMIER_BAR_TRIVIA_RETIRED_IDS } from "./premierEditorialRetirements";
import { isPremierWeeklyVersionFor } from "../../../supabase/functions/daily-challenge-runtime/premierWeeklyIdentity";
import {
  BAR_TRIVIA_MAX_SCORE,
  buildBarTriviaRun,
  createBarTriviaState,
  pickBarTriviaDoubleRound,
  setBarTriviaWager,
  submitBarTriviaAnswer,
  type BarTriviaAnswerResult,
  type BarTriviaLeague,
  type BarTriviaQuestion,
  type BarTriviaState,
} from "../games/barTriviaEngine";
import { BAR_TRIVIA_QUESTION_BANK } from "./barTriviaQuestionBank";
import { expandUfcBarTriviaRecentFactIds } from "./ufcBarTriviaV3Editorial";
import { ufcPublishedBarTriviaIdsBeforeDay } from "./ufcBarTriviaPublishedHistory20261029";
import { footballBarTriviaLeagueForDay, lockedWeightedGameForDay, isUfcPublicationDay } from "./dailyChallengeRotation";
import { footballThemedBarTriviaRunForDay } from "./footballTeamThemeDailyPacks";
import { footballTriviaConceptKey, footballTriviaFamilyMemberIds } from "./barTriviaFootballConcepts";
import { footballPublishedBarTriviaIdsBeforeDay } from "./barTriviaFootballPublishedHistory20261029";
import { seededLineupRandom, stableLineupHash } from "./lineupModel";
import type {
  OfficialDailyAdvanceResult,
  OfficialDailyRuntimeContext,
  OfficialDailySetupPublication,
} from "./todaysChallengeRuntime";

export const BAR_TRIVIA_DAILY_CONTENT_VERSION = "bar-trivia-daily-v3-six-month-fact-rotation";
export const UFC_BAR_TRIVIA_V3_CONTENT_VERSION = "bar-trivia-daily-v3-ufc-editorial";
export const UFC_BAR_TRIVIA_UNIQUE_APPEARANCES = 20;
function barTriviaContentVersion(league: BarTriviaLeague) { return league === "ufc" ? UFC_BAR_TRIVIA_V3_CONTENT_VERSION : BAR_TRIVIA_DAILY_CONTENT_VERSION; }
export const BAR_TRIVIA_DAILY_SCORING_VERSION = "play-official-score-v1";

type JsonRecord = Record<string, unknown>;

function publicQuestion(question: BarTriviaQuestion) {
  return {
    id: question.id,
    league: question.league,
    round: question.round,
    difficulty: question.difficulty,
    category: question.category,
    prompt: question.prompt,
    choices: [...question.choices],
    contentType: question.contentType,
  };
}

function revealedQuestion(question: BarTriviaQuestion) {
  return {
    ...publicQuestion(question),
    answer: question.answer,
    explanation: question.explanation,
  };
}

function stateFromPublic(value: JsonRecord): BarTriviaState {
  const doubleRound = value.double_round;
  if (doubleRound !== "round1" && doubleRound !== "round2" && doubleRound !== "round3") {
    throw new Error("Bar Trivia Double Round evidence is invalid.");
  }
  const answers = Array.isArray(value.answers)
    ? value.answers.filter((row): row is BarTriviaAnswerResult => Boolean(row) && typeof row === "object")
    : [];
  return {
    index: Number(value.index ?? 0),
    score: Number(value.score ?? 0),
    rawScore: Number(value.raw_score ?? 0),
    streak: Number(value.streak ?? 0),
    bestStreak: Number(value.best_streak ?? 0),
    correctCount: Number(value.correct_count ?? 0),
    wager: value.wager == null ? null : Number(value.wager),
    doubleRound,
    answers,
    complete: value.complete === true,
  };
}

function publicState(
  run: readonly BarTriviaQuestion[],
  state: BarTriviaState,
  lastResult: BarTriviaAnswerResult | null = null,
) {
  const lastQuestion = lastResult ? run[Math.max(0, state.index - 1)] ?? null : null;
  const currentQuestion = state.complete ? null : run[state.index] ?? null;
  return {
    complete: state.complete,
    index: state.index,
    score: state.score,
    raw_score: state.rawScore,
    streak: state.streak,
    best_streak: state.bestStreak,
    correct_count: state.correctCount,
    wager: state.wager,
    double_round: state.doubleRound,
    answers: state.answers.map((answer) => ({ ...answer })),
    current_question: currentQuestion ? publicQuestion(currentQuestion) : null,
    last_result: lastResult ? { ...lastResult } : null,
    last_question: lastQuestion ? revealedQuestion(lastQuestion) : null,
  };
}

function fullRun(value: unknown): BarTriviaQuestion[] {
  if (!Array.isArray(value) || value.length !== 10) {
    throw new Error("Bar Trivia official question run is unavailable.");
  }
  return value.map((row) => {
    if (!row || typeof row !== "object" || Array.isArray(row)) {
      throw new Error("Bar Trivia official question evidence is invalid.");
    }
    return row as BarTriviaQuestion;
  });
}

/**
 * Replay seeded, eligible past Bar Trivia Daily dates to avoid repeating the
 * same question in the next three appearances of its league. No database
 * reads, score changes, or mutation of historical official Daily setups.
 * This replay begins from the original September 29 launch, and uses the
 * current curated bank (legacy published boards stay immutable in storage).
 */
const BAR_TRIVIA_FIRST_DAY = "2026-09-29";
/** Six calendar months of ID AND recognizable fact-family history, per league. */
const BAR_TRIVIA_RECENT_LOOKBACK_DAYS = 184;
const DAY_MS = 86_400_000;

function wasBarTriviaDailyAppearance(league: BarTriviaLeague, day: string): boolean {
  if (league === "mlb") return false;
  if (day === BAR_TRIVIA_FIRST_DAY) return league === "ufc" || league === "nfl";
  if (day < "2026-10-01") return false;
  const sport = league === "ufc" ? "ufc" : "football";
  if (lockedWeightedGameForDay(sport, day) !== "bar_trivia") return false;
  if (sport === "ufc" && !isUfcPublicationDay(day)) return false;
  return sport === "ufc" || footballBarTriviaLeagueForDay(day) === league;
}

function dailyBarTriviaRun(
  league: BarTriviaLeague,
  day: string,
  scheduleVersion: string,
): BarTriviaQuestion[] {
  const target = new Date(day + "T12:00:00.000Z").getTime();
  const beginning = new Date(BAR_TRIVIA_FIRST_DAY + "T12:00:00.000Z").getTime();
  const historyIds: Array<{ timestamp: number; ids: string[] }> = [];
  let latest: BarTriviaQuestion[] = [];
  let ufcAppearanceCount = 0;

  // Historical/MLB previews do not participate in the NFL/CFB/UFC Daily cadence.
  const first = league === "mlb" || !Number.isFinite(target) || target < beginning
    ? target : beginning;

  for (let timestamp = first; timestamp <= target; timestamp += DAY_MS) {
    const candidateDay = new Date(timestamp).toISOString().slice(0, 10);
    if (candidateDay !== day && !wasBarTriviaDailyAppearance(league, candidateDay)) continue;
    if (league === "ufc" && ufcAppearanceCount > 0 && ufcAppearanceCount % UFC_BAR_TRIVIA_UNIQUE_APPEARANCES === 0) historyIds.splice(3);
    const relevant = league === "ufc" ? historyIds : historyIds.filter((entry) => timestamp - entry.timestamp <= BAR_TRIVIA_RECENT_LOOKBACK_DAYS * DAY_MS);
    // Replaying the *current* bank cannot reconstruct the historical,
    // immutable published boards. Merge actual pre-cutover publication IDs
    // so a previous Daily question cannot repeat simply after a bank rewrite.
    const actualPublishedIds = league === "nfl" || league === "cfb"
      ? footballPublishedBarTriviaIdsBeforeDay(league, candidateDay, BAR_TRIVIA_RECENT_LOOKBACK_DAYS)
      : [];
    const actualUfcPublishedIds = league === "ufc"
      ? ufcPublishedBarTriviaIdsBeforeDay(candidateDay, BAR_TRIVIA_RECENT_LOOKBACK_DAYS)
      : [];
    const recentIds = league === "ufc" ? expandUfcBarTriviaRecentFactIds([
        ...relevant.flatMap(entry => entry.ids),
        ...actualUfcPublishedIds,
      ])
      : [
          ...relevant.flatMap(entry => entry.ids.flatMap(footballTriviaFamilyMemberIds)),
          ...actualPublishedIds.flatMap(footballTriviaFamilyMemberIds),
        ];
    const themed = league === "nfl" ? footballThemedBarTriviaRunForDay(candidateDay) : null;
    const run = themed
      ? themed.map((question) => ({ ...question, factKey: footballTriviaConceptKey(question.id) }))
      : buildBarTriviaRun(BAR_TRIVIA_QUESTION_BANK, league, {
          random: seededLineupRandom(
            barTriviaContentVersion(league), league, scheduleVersion, candidateDay, "questions",
          ),
          now: candidateDay + "T12:00:00.000Z",
          recentQuestionIds: recentIds,
          strictRecentNoRepeat: league === "ufc" || league === "nfl" || league === "cfb",
        });
    latest = run;
    historyIds.unshift({ timestamp, ids: run.map((question) => question.id) });
    if (league === "ufc") ufcAppearanceCount++;
    while (historyIds.length && (league === "ufc" ? historyIds.length > UFC_BAR_TRIVIA_UNIQUE_APPEARANCES + 3 : timestamp - historyIds[historyIds.length - 1]!.timestamp > BAR_TRIVIA_RECENT_LOOKBACK_DAYS * DAY_MS)) historyIds.pop();
  }

  if (latest.length !== 10) throw new Error("The Bar Trivia Daily lineup is unavailable.");
  return latest;
}

export function buildBarTriviaDailySetup(
  league: BarTriviaLeague,
  day: string,
  scheduleVersion: string,
): OfficialDailySetupPublication {
  return publishBarTriviaSetup(league, day, scheduleVersion, dailyBarTriviaRun(league, day, scheduleVersion));
}

/** The candidate catalog is supplied only by the canonical server-side league builder. */
export function buildApprovedBarTriviaWeeklyRun(
  bank: readonly BarTriviaQuestion[],
  league: Exclude<BarTriviaLeague, "mlb">,
  day: string,
  scheduleVersion: string,
  approvedQuestionIds: readonly string[],
): readonly BarTriviaQuestion[] {
  const scope = league === "nfl" || league === "cfb" ? "football" : league;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(day) ? new Date(`${day}T12:00:00Z`) : new Date(NaN);
  if (!isPremierWeeklyVersionFor(scheduleVersion, scope) || !Number.isFinite(date.getTime())
    || date.toISOString().slice(0, 10) !== day || date.getUTCDay() !== 1
    || approvedQuestionIds.length !== 10 || new Set(approvedQuestionIds).size !== 10 || approvedQuestionIds.some(id=>PREMIER_BAR_TRIVIA_RETIRED_IDS.has(id))) {
    throw new Error("Bar Trivia Premier Weekly descriptor or board size is invalid.");
  }
  const selected = new Set(approvedQuestionIds);
  const questions = bank.filter(q => q.league === league && q.contentType === "evergreen" && selected.has(q.id));
  if (questions.length !== selected.size) {
    throw new Error("Bar Trivia Premier Weekly has unknown or ineligible content.");
  }
  const run = buildBarTriviaRun(questions, league, {
    random: seededLineupRandom("bar-trivia-premier-weekly-v1", league, scheduleVersion, day, "questions"),
    now: date,
    currentEventTarget: 0,
    strictRecentNoRepeat: true,
  });
  if (run.length !== 10 || new Set(run.map(q => q.id)).size !== selected.size || run.some(q => !selected.has(q.id))) {
    throw new Error("Bar Trivia Premier Weekly did not bind the exact approved board.");
  }
  return run;
}

export function buildApprovedBarTriviaWeeklySetup(
  league: "ufc" | "nfl" | "cfb",
  day: string,
  scheduleVersion: string,
  approvedQuestionIds: readonly string[],
): OfficialDailySetupPublication {
  const run = buildApprovedBarTriviaWeeklyRun(BAR_TRIVIA_QUESTION_BANK, league, day, scheduleVersion, approvedQuestionIds);
  const safeRun = run.map((question,index)=>({...question,id:`premier-bar-trivia-q${index+1}`}));
  const publication = publishBarTriviaSetup(league, day, scheduleVersion, safeRun, run.map(q=>q.id));
  return {...publication,privateSetupEvidence:{...publication.privateSetupEvidence,source_question_ids:run.map(q=>q.id)}};
}

function publishBarTriviaSetup(
  league: BarTriviaLeague,
  day: string,
  scheduleVersion: string,
  run: readonly BarTriviaQuestion[],
  proofIds: readonly string[] = run.map(q=>q.id),
): OfficialDailySetupPublication {
  const contentVersion = barTriviaContentVersion(league);
  const doubleRound = pickBarTriviaDoubleRound(seededLineupRandom(
    contentVersion,
    league,
    scheduleVersion,
    day,
    "double-round",
  ));
  const initial = createBarTriviaState(doubleRound);
  const proof = `${contentVersion}:${stableLineupHash(
    `${league}|${scheduleVersion}|${day}|${proofIds.join("|")}|${doubleRound}`,
  )}`;

  return {
    setupKey: `${contentVersion}:${scheduleVersion}:${day}:${league}`,
    contentVersion,
    scoringVersion: BAR_TRIVIA_DAILY_SCORING_VERSION as OfficialDailySetupPublication["scoringVersion"],
    publicSetup: {
      league,
      question_count: run.length,
      initial_state: publicState(run, initial),
    },
    revealSetup: {
      league,
      questions: run.map(revealedQuestion),
    },
    privateSetupEvidence: {
      league,
      questions: run,
      double_round: doubleRound,
      proof,
    },
    privateGradingEvidence: {
      league,
      proof,
      max_score: BAR_TRIVIA_MAX_SCORE,
    },
  };
}

export function advanceBarTriviaDailyRuntime(
  context: OfficialDailyRuntimeContext,
  action: JsonRecord,
): OfficialDailyAdvanceResult {
  const run = fullRun(context.privateSetupEvidence.questions);
  const state = stateFromPublic(context.publicState);
  if (state.complete) throw new Error("The official Bar Trivia run is already complete.");

  if (action.wager != null) {
    const wager = Number(action.wager);
    if (!Number.isFinite(wager)) throw new Error("Bar Trivia wager is invalid.");
    const next = setBarTriviaWager(state, wager);
    if (next === state || next.wager == null) throw new Error("Bar Trivia wager is not available yet.");
    return {
      submissionState: { final_submission: null },
      publicState: publicState(run, next),
      complete: false,
      finalSubmission: null,
    };
  }

  const choice = String(action.choice ?? "");
  if (!choice) throw new Error("Bar Trivia answer choice is required.");
  const transition = submitBarTriviaAnswer(run, state, choice);
  const finalSubmission = transition.state.complete
    ? {
        proof: String(context.privateSetupEvidence.proof ?? ""),
        native_score: transition.state.score,
        normalized_score: transition.state.score,
        correct_count: transition.state.correctCount,
        best_streak: transition.state.bestStreak,
        double_round: transition.state.doubleRound,
        wager: transition.state.wager ?? 0,
      }
    : null;

  return {
    submissionState: { final_submission: finalSubmission },
    publicState: publicState(run, transition.state, transition.result),
    complete: transition.state.complete,
    finalSubmission,
  };
}
