import { isPremierWeeklyVersionFor } from "../../../supabase/functions/daily-challenge-runtime/premierWeeklyIdentity";
import {
  AVERAGE_FAN_BOARD_QUESTION_COUNT,
  AVERAGE_FAN_CONTENT_VERSION,
  AVERAGE_FAN_FANS,
  AVERAGE_FAN_NBA_FANS,
  AVERAGE_FAN_PLAYABLE_GRADES,
  averageFanAnswersMatch,
  averageFanFanAnswer,
  averageFanPublicQuestion,
  averageFanQuestionEligibleForBoard,
  averageFanQuestionEligibleForFinal,
  scoreAverageFanBoard,
  scoreAverageFanFinal,
  type AverageFanFan,
  type AverageFanQuestion,
} from "../games/averageFanEngine";
import { AVERAGE_FAN_CONTENT_BANKS, averageFanQuestionBoardTopics } from "../games/averageFanContentBanks";
import { stableLineupHash } from "./lineupModel";
import type {
  OfficialDailyAdvanceResult,
  OfficialDailyRuntimeContext,
  OfficialDailySetupPublication,
} from "./todaysChallengeRuntime";

export const AVERAGE_FAN_DAILY_CONTENT_VERSION = "average-fan-daily-v3" as const;
export const AVERAGE_FAN_DAILY_SCORING_VERSION = "average-fan-score-v2" as const;

type AverageFanDailyScope = "ufc" | "football" | "nba";
type AverageFanDailySport = "nfl" | "cfb" | "ufc" | "nba";
type JsonRecord = Record<string, unknown>;

interface AverageFanPublicationHistoryRow {
  day: string;
  sport: AverageFanDailySport;
  questionIds: string[];
  finalQuestionId: string | null;
}

function asRecord(value: unknown): JsonRecord {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Average Fan runtime evidence must be an object.");
  }
  return value as JsonRecord;
}

function records(value: unknown) {
  if (!Array.isArray(value)) return [] as JsonRecord[];
  return value.filter((row): row is JsonRecord => Boolean(row) && typeof row === "object" && !Array.isArray(row));
}

function strings(value: unknown) {
  return Array.isArray(value) ? value.filter((row): row is string => typeof row === "string") : [];
}

function usedCurrentEventSourceIds(value: unknown) {
  return new Set(
    records(value).flatMap((row) => strings(row.used_current_event_source_ids)),
  );
}

function parsePublicationHistory(value: unknown): AverageFanPublicationHistoryRow[] {
  return records(value).flatMap((row) => {
    const day = typeof row.day === "string" ? row.day : "";
    const sport = row.sport;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || (sport !== "nfl" && sport !== "cfb" && sport !== "ufc" && sport !== "nba")) {
      return [];
    }
    return [{
      day,
      sport,
      questionIds: strings(row.question_ids),
      finalQuestionId: typeof row.final_question_id === "string" && row.final_question_id
        ? row.final_question_id
        : null,
    }];
  });
}

function dayNumber(day: string) {
  const millis = Date.parse(`${day}T12:00:00.000Z`);
  if (!Number.isFinite(millis)) throw new Error("Average Fan Daily day is invalid.");
  return Math.floor(millis / 86_400_000);
}

function recentHistory(history: readonly AverageFanPublicationHistoryRow[], day: string) {
  const current = dayNumber(day);
  return history.filter((row) => {
    const distance = current - dayNumber(row.day);
    return distance > 0 && distance <= 183;
  });
}

function dailySport(scope: AverageFanDailyScope, history: readonly AverageFanPublicationHistoryRow[]): AverageFanDailySport {
  if (scope === "ufc") return "ufc";
  if (scope === "nba") return "nba";
  const footballAppearances = history.filter((row) => row.sport === "nfl" || row.sport === "cfb").length;
  return footballAppearances % 2 === 0 ? "cfb" : "nfl";
}

function deterministicOrder<T extends { id: string }>(rows: readonly T[], seed: string) {
  return [...rows].sort((left, right) => {
    const leftHash = stableLineupHash(`${seed}|${left.id}`);
    const rightHash = stableLineupHash(`${seed}|${right.id}`);
    return leftHash - rightHash || left.id.localeCompare(right.id);
  });
}

function boardFor(
  sport: AverageFanDailySport,
  day: string,
  scheduleVersion: string,
  history: readonly AverageFanPublicationHistoryRow[],
  blockedCurrentEventSourceIds: ReadonlySet<string>,
) {
  const now = `${day}T12:00:00.000Z`;
  const bank = AVERAGE_FAN_CONTENT_BANKS[sport] as readonly AverageFanQuestion[];
  const priorSportHistory = recentHistory(history, day).filter((row) => row.sport === sport);
  const used = new Set(priorSportHistory.flatMap((row) => row.questionIds));
  const usedWithinThirtyDays = new Set(
    priorSportHistory
      .filter((row) => dayNumber(day) - dayNumber(row.day) <= 30)
      .flatMap((row) => row.questionIds),
  );
  const active = bank.filter((question) => averageFanQuestionEligibleForBoard(question, now));
  const fresh = active.filter((question) => !used.has(question.id));
  const evergreenActive = active.filter((question) => question.contentType === "evergreen");
  const poolForGrade = (grade: number) => {
    // Always consider safe 31+-day-old content alongside fresh content.
    // Fresh-only selection could force the *same person* twice on one CFB
    // board while a previously played, differently themed question was safe.
    const olderEligible = evergreenActive.filter((question) =>
      question.grade === grade && !usedWithinThirtyDays.has(question.id));
    return olderEligible.length >= 2 ? olderEligible
      : evergreenActive.filter((question) => question.grade === grade);
  };

  const seed = `${AVERAGE_FAN_DAILY_CONTENT_VERSION}|${sport}|${scheduleVersion}|${day}`;
  const currentCandidates = deterministicOrder(
    fresh.filter((question) => (
      question.contentType === "current-event"
      && (!question.sourceId || !blockedCurrentEventSourceIds.has(question.sourceId))
    )),
    `${seed}|current`,
  );
  const current = currentCandidates[0] ?? null;
  const selected: AverageFanQuestion[] = [];
  const subjectCounts = new Map<string, number>();
  const usedTopics = new Set<string>();
  // A featured current event is guaranteed a slot, so avoid selecting its
  // subject earlier on the same board just because it appears in another grade.
  const reservedCurrentTopics = new Set(current ? averageFanQuestionBoardTopics(current) : []);
  const topicKeys = new Map(bank.map((question) => [question.id, averageFanQuestionBoardTopics(question)] as const));
  const rememberTopics = (question: AverageFanQuestion) => {
    for (const key of topicKeys.get(question.id) ?? []) usedTopics.add(key);
  };
  const topicCollisionCount = (question: AverageFanQuestion) => (
    (topicKeys.get(question.id) ?? [])
      .filter((key) => usedTopics.has(key) || reservedCurrentTopics.has(key)).length
  );

  for (const grade of AVERAGE_FAN_PLAYABLE_GRADES) {
    const gradeSelected: AverageFanQuestion[] = [];
    if (current?.grade === grade) {
      gradeSelected.push(current);
      subjectCounts.set(current.subject, (subjectCounts.get(current.subject) ?? 0) + 1);
      rememberTopics(current);
    }

    const candidates = deterministicOrder(
      poolForGrade(grade).filter((question) => question.id !== current?.id),
      `${seed}|grade|${grade}`,
    );

    while (gradeSelected.length < 2) {
      const ordered = [...candidates].sort((left, right) => {
        // Prevent repeated named people/programs across the entire Daily first.
        // Subject variety is secondary: sorting by subject before topic used to
        // let another Weidman question appear on the same 2027-04-01 UFC board.
        const leftTopicRepeat = topicCollisionCount(left);
        const rightTopicRepeat = topicCollisionCount(right);
        if (leftTopicRepeat !== rightTopicRepeat) return leftTopicRepeat - rightTopicRepeat;

        // Prefer unused candidates when topical quality is equally good.
        const leftUsed = used.has(left.id) ? 1 : 0;
        const rightUsed = used.has(right.id) ? 1 : 0;
        if (leftUsed !== rightUsed) return leftUsed - rightUsed;

        const leftSubjectRepeat = gradeSelected.some((question) => question.subject === left.subject) ? 1 : 0;
        const rightSubjectRepeat = gradeSelected.some((question) => question.subject === right.subject) ? 1 : 0;
        if (leftSubjectRepeat !== rightSubjectRepeat) return leftSubjectRepeat - rightSubjectRepeat;

        if (grade <= 3) {
          const leftShortAnswer = left.format === "short-answer" ? 1 : 0;
          const rightShortAnswer = right.format === "short-answer" ? 1 : 0;
          if (leftShortAnswer !== rightShortAnswer) return leftShortAnswer - rightShortAnswer;
          const difficultyDelta = left.difficultyNudge - right.difficultyNudge;
          if (difficultyDelta !== 0) return difficultyDelta;
        }

        const subjectDelta = (subjectCounts.get(left.subject) ?? 0) - (subjectCounts.get(right.subject) ?? 0);
        if (subjectDelta !== 0) return subjectDelta;
        const leftFormatRepeat = gradeSelected.some((question) => question.format === left.format) ? 1 : 0;
        const rightFormatRepeat = gradeSelected.some((question) => question.format === right.format) ? 1 : 0;
        return leftFormatRepeat - rightFormatRepeat;
      });
      const next = ordered[0];
      if (!next) throw new Error(`Average Fan ${sport} grade ${grade} cannot build two Daily questions.`);
      gradeSelected.push(next);
      subjectCounts.set(next.subject, (subjectCounts.get(next.subject) ?? 0) + 1);
      rememberTopics(next);
      candidates.splice(candidates.indexOf(next), 1);
    }
    selected.push(...gradeSelected);
  }

  if (selected.length !== AVERAGE_FAN_BOARD_QUESTION_COUNT || new Set(selected.map((question) => question.id)).size !== AVERAGE_FAN_BOARD_QUESTION_COUNT) {
    throw new Error("Average Fan Daily board must contain eight unique questions.");
  }
  return selected;
}

function finalFor(
  sport: AverageFanDailySport,
  day: string,
  scheduleVersion: string,
  history: readonly AverageFanPublicationHistoryRow[],
  board: readonly AverageFanQuestion[],
) {
  const now = `${day}T12:00:00.000Z`;
  const bank = AVERAGE_FAN_CONTENT_BANKS[sport] as readonly AverageFanQuestion[];
  const priorSportHistory = recentHistory(history, day).filter((row) => row.sport === sport);
  const used = new Set(
    priorSportHistory.map((row) => row.finalQuestionId)
      .filter((id): id is string => Boolean(id)),
  );
  const usedWithinThirtyDays = new Set(
    priorSportHistory.filter((row) => dayNumber(day) - dayNumber(row.day) <= 30)
      .map((row) => row.finalQuestionId)
      .filter((id): id is string => Boolean(id)),
  );
  const active = bank.filter((question) => averageFanQuestionEligibleForFinal(question, now));
  const fresh = active.filter((question) => !used.has(question.id));
  const olderEligible = active.filter((question) => !usedWithinThirtyDays.has(question.id));
  const boardTopics = new Set(board.flatMap(averageFanQuestionBoardTopics));
  const withoutTopicOverlap = (questions: readonly AverageFanQuestion[]) =>
    questions.filter((question) =>
      averageFanQuestionBoardTopics(question).every((key) => !boardTopics.has(key)));
  // Prefer a safely reusable older Final over a *fresh* Final about the same
  // player already on this board. Do not exhaust unique topics just to avoid a
  // 31+-day-old Final; never compromise the protected Final eligibility gate.
  const pool = withoutTopicOverlap(fresh).length ? withoutTopicOverlap(fresh)
    : withoutTopicOverlap(olderEligible).length ? withoutTopicOverlap(olderEligible)
    : fresh.length ? fresh
    : olderEligible.length ? olderEligible
    : active;
  const ordered = deterministicOrder(
    pool,
    `${AVERAGE_FAN_DAILY_CONTENT_VERSION}|${sport}|${scheduleVersion}|${day}|final`,
  ).sort((left, right) => {
    const overlaps = (question: AverageFanQuestion) =>
      averageFanQuestionBoardTopics(question).filter((key) => boardTopics.has(key)).length;
    return overlaps(left) - overlaps(right);
  });
  const final = ordered[0];
  if (!final) throw new Error(`Average Fan ${sport} has no active protected Final question.`);
  return final;
}

function publicTile(question: AverageFanQuestion) {
  return {
    id: question.id,
    grade: question.grade,
    subject: question.subject,
    format: question.format,
  };
}

export function buildAverageFanDailySetup(
  scope: AverageFanDailyScope,
  day: string,
  scheduleVersion: string,
  publicationHistory?: unknown,
): OfficialDailySetupPublication {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error("Average Fan Daily day must use YYYY-MM-DD.");
  if (!scheduleVersion.trim()) throw new Error("Average Fan Daily schedule version is required.");

  const history = parsePublicationHistory(publicationHistory);
  const blockedCurrentEventSourceIds = usedCurrentEventSourceIds(publicationHistory);
  const sport = dailySport(scope, history);
  const questions = boardFor(sport, day, scheduleVersion, history, blockedCurrentEventSourceIds);
  const finalQuestion = finalFor(sport, day, scheduleVersion, history, questions);
  return publishAverageFanSetup(scope, sport, day, scheduleVersion, questions, finalQuestion);
}

/**
 * Serializes an already approved, versioned Weekly snapshot. The caller
 * must obtain these IDs from the trusted server manifest, never a client.
 * The old Daily rotation and fallback policies are intentionally not used.
 */
export function buildApprovedAverageFanWeeklySetup(
  sport: AverageFanDailySport,
  day: string,
  scheduleVersion: string,
  approved: { readonly questionIds: readonly string[]; readonly finalQuestionId: string },
): OfficialDailySetupPublication {
  const scope: AverageFanDailyScope = sport === "nfl" || sport === "cfb" ? "football" : sport;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(day) ? new Date(`${day}T12:00:00Z`) : new Date(NaN);
  if (!isPremierWeeklyVersionFor(scheduleVersion, scope) || !Number.isFinite(date.getTime())
    || date.toISOString().slice(0, 10) !== day || date.getUTCDay() !== 1) {
    throw new Error("Average Fan Premier Weekly descriptor is invalid.");
  }
  const ids = [...approved.questionIds, approved.finalQuestionId];
  if (approved.questionIds.length !== AVERAGE_FAN_BOARD_QUESTION_COUNT || new Set(ids).size !== ids.length) {
    throw new Error("Average Fan Premier Weekly must bind eight distinct questions and a distinct Final.");
  }
  const bank = new Map<string, AverageFanQuestion>(
    AVERAGE_FAN_CONTENT_BANKS[sport].map((question) => [question.id, question]),
  );
  const lookup = (id: string) => {
    const question = bank.get(id);
    if (!question || question.contentType !== "evergreen") {
      throw new Error("Average Fan Premier Weekly question is not in the eligible evergreen bank.");
    }
    return question;
  };
  const questions = approved.questionIds.map(lookup);
  const finalQuestion = lookup(approved.finalQuestionId);
  if (questions.some((question) => !averageFanQuestionEligibleForBoard(question, date.toISOString()))
    || AVERAGE_FAN_PLAYABLE_GRADES.some((grade) => questions.filter((question) => question.grade === grade).length !== 2)
    || !averageFanQuestionEligibleForFinal(finalQuestion, date.toISOString())) {
    throw new Error("Average Fan Premier Weekly question grades or Final are invalid.");
  }
  const safeQuestions = questions.map((question,index)=>({...question,id:`premier-average-fan-q${index+1}`}));
  const safeFinal = {...finalQuestion,id:"premier-average-fan-final"};
  const publication = publishAverageFanSetup(scope, sport, day, scheduleVersion, safeQuestions, safeFinal, {questionIds:approved.questionIds,finalQuestionId:approved.finalQuestionId});
  return {...publication,privateSetupEvidence:{...publication.privateSetupEvidence,source_question_ids:[...approved.questionIds],
    source_final_question_id:approved.finalQuestionId}};
}

function publishAverageFanSetup(
  scope: AverageFanDailyScope,
  sport: AverageFanDailySport,
  day: string,
  scheduleVersion: string,
  questions: readonly AverageFanQuestion[],
  finalQuestion: AverageFanQuestion,
  proofBinding?: {readonly questionIds:readonly string[];readonly finalQuestionId:string},
): OfficialDailySetupPublication {
  const questionIds = questions.map((question) => question.id);
  const proof = `${AVERAGE_FAN_DAILY_CONTENT_VERSION}:${stableLineupHash([
    AVERAGE_FAN_CONTENT_VERSION,
    scope,
    sport,
    scheduleVersion,
    day,
    ...(proofBinding?.questionIds ?? questionIds),
    proofBinding?.finalQuestionId ?? finalQuestion.id,
  ].join("|"))}`;

  return {
    setupKey: `${AVERAGE_FAN_DAILY_CONTENT_VERSION}:${scheduleVersion}:${day}:${sport}`,
    contentVersion: AVERAGE_FAN_DAILY_CONTENT_VERSION,
    scoringVersion: AVERAGE_FAN_DAILY_SCORING_VERSION,
    publicSetup: {
      sport,
      board: questions.map(publicTile),
      question_count: AVERAGE_FAN_BOARD_QUESTION_COUNT,
      initial_state: {
        complete: false,
        phase: "fan-select",
        fan: null,
        resolved: [],
        current_question: null,
        peek_used: false,
        copy_used: false,
        save_used: false,
        peek_answer: null,
        board_score: 90,
        verdict_shown: false,
        final_subject: null,
        final_question: null,
        final_outcome: null,
        final_score: null,
      },
    },
    revealSetup: {
      sport,
      questions: questions.map((question) => ({
        ...averageFanPublicQuestion(question),
        answer: question.answer,
        explanation: question.explanation,
      })),
      final_question: {
        ...averageFanPublicQuestion(finalQuestion),
        answer: finalQuestion.answer,
        explanation: finalQuestion.explanation,
      },
    },
    privateSetupEvidence: {
      sport,
      questions,
      question_ids: questionIds,
      final_question: finalQuestion,
      final_question_id: finalQuestion.id,
      proof,
    },
    privateGradingEvidence: {
      sport,
      proof,
      max_score: 100,
    },
  };
}

function fullQuestions(value: unknown) {
  const rows = records(value);
  if (rows.length !== AVERAGE_FAN_BOARD_QUESTION_COUNT) throw new Error("Average Fan official board evidence must contain eight questions.");
  // Published question evidence predates the team's established nickname aliases.
  // Hydrate only this exact Tennessee tradition question without editing its proof.
  return (rows as unknown as AverageFanQuestion[]).map((question) =>
    question.id === "average-fan:cfb:tradition:sailgating:short"
      ? { ...question, aliases: [...new Set([...(question.aliases ?? []),
          "Volunteers", "Tennessee Volunteers", "UT Vols", "Vols"])] }
      : question
  );
}

function finalQuestion(value: unknown) {
  return asRecord(value) as unknown as AverageFanQuestion;
}

function selectedFan(value: unknown, sport: unknown): AverageFanFan | null {
  const allowed: readonly string[] = sport === "nba" ? AVERAGE_FAN_NBA_FANS : AVERAGE_FAN_FANS;
  return typeof value === "string" && allowed.includes(value)
    ? value as AverageFanFan
    : null;
}

function resolvedRows(state: JsonRecord) {
  return records(state.resolved);
}

function boardScoreFromResolved(resolved: readonly JsonRecord[]) {
  const misses = resolved
    .filter((row) => row.correct !== true && row.saved !== true)
    .map((row) => Number(row.order));
  return scoreAverageFanBoard(misses);
}

function resolveQuestion(
  context: OfficialDailyRuntimeContext,
  question: AverageFanQuestion,
  fan: AverageFanFan,
  playerAnswer: string,
  copied: boolean,
): OfficialDailyAdvanceResult {
  const state = context.publicState;
  const resolved = resolvedRows(state);
  const fanResult = averageFanFanAnswer(question, fan);
  const correct = averageFanAnswersMatch(question, playerAnswer);
  const saveAvailable = state.save_used !== true;
  const saveConsumed = !correct && saveAvailable;
  const saved = saveConsumed && fanResult.correct;
  const nextResolved = [...resolved, {
    question: averageFanPublicQuestion(question),
    player_answer: playerAnswer,
    fan_answer: fanResult.answer,
    correct,
    copied,
    peek_used: state.peek_answer != null,
    save_consumed: saveConsumed,
    saved,
    order: resolved.length + 1,
    correct_answer: question.answer,
    explanation: question.explanation,
  }];
  const boardScore = boardScoreFromResolved(nextResolved);
  return {
    submissionState: { final_submission: null },
    publicState: {
      ...state,
      phase: "reveal",
      resolved: nextResolved,
      current_question: averageFanPublicQuestion(question),
      copy_used: state.copy_used === true || copied,
      save_used: state.save_used === true || saveConsumed,
      peek_answer: null,
      board_score: boardScore,
      last_resolution: nextResolved.at(-1) ?? null,
    },
    complete: false,
    finalSubmission: null,
  };
}

function finalSubmission(
  context: OfficialDailyRuntimeContext,
  outcome: "walk-away" | "correct" | "wrong",
) {
  const state = context.publicState;
  const fan = selectedFan(state.fan, context.privateSetupEvidence.sport);
  if (!fan) throw new Error("Average Fan selected fan is unavailable.");
  const resolved = resolvedRows(state);
  if (resolved.length !== AVERAGE_FAN_BOARD_QUESTION_COUNT) throw new Error("Average Fan board must be complete before Final settlement.");
  const boardScore = boardScoreFromResolved(resolved);
  const score = scoreAverageFanFinal(boardScore, outcome);
  return {
    proof: String(context.privateSetupEvidence.proof ?? ""),
    fan,
    sport: String(context.privateSetupEvidence.sport ?? ""),
    board_score: boardScore,
    final_outcome: outcome,
    normalized_score: score,
    native_score: score,
    unsaved_miss_question_numbers: resolved
      .filter((row) => row.correct !== true && row.saved !== true)
      .map((row) => Number(row.order)),
    board_question_ids: resolved.map((row) => String(asRecord(row.question).id ?? "")),
    final_question_id: String(asRecord(context.privateSetupEvidence.final_question).id ?? ""),
    saves: resolved.filter((row) => row.saved === true).length,
  };
}

export function advanceAverageFanDailyRuntime(
  context: OfficialDailyRuntimeContext,
  action: JsonRecord,
): OfficialDailyAdvanceResult {
  const state = context.publicState;
  if (state.complete === true) throw new Error("The official Average Fan run is already complete.");
  const phase = String(state.phase ?? "fan-select");
  const questions = fullQuestions(context.privateSetupEvidence.questions);
  const final = finalQuestion(context.privateSetupEvidence.final_question);
  const fan = selectedFan(state.fan, context.privateSetupEvidence.sport);

  if (action.fan != null) {
    if (phase !== "fan-select") throw new Error("Average Fan classmate selection is already locked.");
    const nextFan = selectedFan(action.fan, context.privateSetupEvidence.sport);
    if (!nextFan) throw new Error("Average Fan classmate is invalid.");
    return {
      submissionState: { final_submission: null },
      publicState: { ...state, phase: "board", fan: nextFan },
      complete: false,
      finalSubmission: null,
    };
  }

  if (phase === "board" && action.question_id != null) {
    if (!fan) throw new Error("Average Fan classmate must be selected first.");
    const id = String(action.question_id);
    const resolvedIds = new Set(resolvedRows(state).map((row) => String(asRecord(row.question).id ?? "")));
    const question = questions.find((row) => row.id === id);
    if (!question || resolvedIds.has(id)) throw new Error("That Average Fan board tile is unavailable.");
    return {
      submissionState: { final_submission: null },
      publicState: {
        ...state,
        phase: "question",
        current_question: averageFanPublicQuestion(question),
        peek_answer: null,
        last_resolution: null,
      },
      complete: false,
      finalSubmission: null,
    };
  }

  if (phase === "question") {
    if (!fan) throw new Error("Average Fan classmate is unavailable.");
    const currentId = String(asRecord(state.current_question).id ?? "");
    const question = questions.find((row) => row.id === currentId);
    if (!question) throw new Error("Average Fan current question is unavailable.");

    if (action.peek === true) {
      if (state.peek_used === true) throw new Error("Average Fan Peek has already been used.");
      const fanResult = averageFanFanAnswer(question, fan);
      return {
        submissionState: { final_submission: null },
        publicState: { ...state, peek_used: true, peek_answer: fanResult.answer },
        complete: false,
        finalSubmission: null,
      };
    }

    if (action.copy === true) {
      if (state.copy_used === true) throw new Error("Average Fan Copy has already been used.");
      const fanResult = averageFanFanAnswer(question, fan);
      return resolveQuestion(context, question, fan, fanResult.answer, true);
    }

    if (typeof action.answer === "string" && action.answer.trim()) {
      return resolveQuestion(context, question, fan, action.answer.trim(), false);
    }
    throw new Error("Average Fan answer action is invalid.");
  }

  if (phase === "reveal" && action.continue === true) {
    const resolved = resolvedRows(state);
    const last = resolved.at(-1) ?? {};
    const unsavedMisses = resolved.filter((row) => row.correct !== true && row.saved !== true);
    const firstUnsavedMiss = last.correct !== true
      && last.saved !== true
      && unsavedMisses.length === 1
      && state.verdict_shown !== true;

    if (firstUnsavedMiss) {
      return {
        submissionState: { final_submission: null },
        publicState: {
          ...state,
          phase: "verdict",
          verdict_shown: true,
          current_question: null,
          last_resolution: null,
        },
        complete: false,
        finalSubmission: null,
      };
    }

    if (resolved.length >= AVERAGE_FAN_BOARD_QUESTION_COUNT) {
      return {
        submissionState: { final_submission: null },
        publicState: {
          ...state,
          phase: "final-decision",
          current_question: null,
          last_resolution: null,
          final_subject: final.subject,
        },
        complete: false,
        finalSubmission: null,
      };
    }
    return {
      submissionState: { final_submission: null },
      publicState: {
        ...state,
        phase: "board",
        current_question: null,
        last_resolution: null,
      },
      complete: false,
      finalSubmission: null,
    };
  }

  if (phase === "verdict" && action.continue === true) {
    const resolved = resolvedRows(state);
    if (resolved.length >= AVERAGE_FAN_BOARD_QUESTION_COUNT) {
      return {
        submissionState: { final_submission: null },
        publicState: {
          ...state,
          phase: "final-decision",
          final_subject: final.subject,
        },
        complete: false,
        finalSubmission: null,
      };
    }
    return {
      submissionState: { final_submission: null },
      publicState: { ...state, phase: "board" },
      complete: false,
      finalSubmission: null,
    };
  }

  if (phase === "final-decision" && action.final_decision != null) {
    const decision = String(action.final_decision);
    if (decision === "walk-away") {
      const submission = finalSubmission(context, "walk-away");
      return {
        submissionState: { final_submission: submission },
        publicState: {
          ...state,
          complete: true,
          phase: "result",
          final_outcome: "walk-away",
          final_score: submission.normalized_score,
        },
        complete: true,
        finalSubmission: submission,
      };
    }
    if (decision === "go") {
      return {
        submissionState: { final_submission: null },
        publicState: {
          ...state,
          phase: "final-question",
          final_question: averageFanPublicQuestion(final),
        },
        complete: false,
        finalSubmission: null,
      };
    }
    throw new Error("Average Fan Final decision is invalid.");
  }

  if (phase === "final-question" && typeof action.answer === "string" && action.answer.trim()) {
    const correct = averageFanAnswersMatch(final, action.answer.trim());
    const outcome = correct ? "correct" : "wrong";
    const submission = finalSubmission(context, outcome);
    return {
      submissionState: { final_submission: submission },
      publicState: {
        ...state,
        complete: true,
        phase: "final-reveal",
        final_question: averageFanPublicQuestion(final),
        final_player_answer: action.answer.trim(),
        final_correct_answer: final.answer,
        final_explanation: final.explanation,
        final_outcome: outcome,
        final_score: submission.normalized_score,
      },
      complete: true,
      finalSubmission: submission,
    };
  }

  throw new Error(`Average Fan action is not valid during ${phase}.`);
}
