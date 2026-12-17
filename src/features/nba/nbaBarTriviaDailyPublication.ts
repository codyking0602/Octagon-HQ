import type { OfficialDailySetupPublication } from "../play/todaysChallengeRuntime";
import { BAR_TRIVIA_MAX_SCORE, createBarTriviaState, pickBarTriviaDoubleRound, type BarTriviaDoubleRound, type BarTriviaQuestion } from "../games/barTriviaEngine";
import { BAR_TRIVIA_DAILY_SCORING_VERSION, buildApprovedBarTriviaWeeklyRun } from "../play/barTriviaDailyRuntime";
import { stableLineupHash, seededLineupRandom } from "../play/lineupModel";
import { buildNbaBarTriviaDailyBoard } from "./nbaBarTriviaDailyRotation";
import { NBA_BAR_TRIVIA_QUESTION_BANK } from "./nbaBarTriviaQuestionBank";

export const NBA_BAR_TRIVIA_DAILY_CONTENT_VERSION = "nba-bar-trivia-server-v1";

function publicQuestion(question: BarTriviaQuestion) {
  return {
    id: question.id, league: question.league, round: question.round,
    difficulty: question.difficulty, category: question.category,
    prompt: question.prompt, choices: [...question.choices], contentType: question.contentType,
  };
}

export function barTriviaPublication(day: string, scheduleVersion: string, ordinal: number): OfficialDailySetupPublication {
  const { questions, doubleRound } = buildNbaBarTriviaDailyBoard(ordinal, day);
  return publishBarTriviaBoard(day, scheduleVersion, ordinal, questions, doubleRound);
}

export function approvedNbaBarTriviaWeeklyPublication(
  day: string, scheduleVersion: string, ordinal: number, approvedQuestionIds: readonly string[],
): OfficialDailySetupPublication {
  if (!Number.isSafeInteger(ordinal) || ordinal < 0) throw new Error("NBA Bar Trivia Premier Weekly ordinal is invalid.");
  const run = buildApprovedBarTriviaWeeklyRun(NBA_BAR_TRIVIA_QUESTION_BANK, "nba", day, scheduleVersion, approvedQuestionIds);
  const doubleRound = pickBarTriviaDoubleRound(seededLineupRandom(
    "nba-bar-trivia-premier-weekly-v1", scheduleVersion, day, "double-round",
  ));
  const safeRun = run.map((question,index)=>({...question,id:`premier-bar-trivia-q${index+1}`}));
  const publication = publishBarTriviaBoard(day, scheduleVersion, ordinal, safeRun, doubleRound, run.map(q=>q.id));
  return {...publication,privateSetupEvidence:{...publication.privateSetupEvidence,source_question_ids:run.map(q=>q.id)}};
}

function publishBarTriviaBoard(
  day: string, scheduleVersion: string, ordinal: number,
  questions: readonly BarTriviaQuestion[], doubleRound: BarTriviaDoubleRound,
  proofIds: readonly string[] = questions.map(q=>q.id),
): OfficialDailySetupPublication {
  const initial = createBarTriviaState(doubleRound);
  const proof = `${NBA_BAR_TRIVIA_DAILY_CONTENT_VERSION}:${stableLineupHash(
    [scheduleVersion, day, ordinal, doubleRound, ...proofIds].join("|"),
  )}`;

  return {
    setupKey: `${NBA_BAR_TRIVIA_DAILY_CONTENT_VERSION}:${scheduleVersion}:${day}:${ordinal}`,
    contentVersion: NBA_BAR_TRIVIA_DAILY_CONTENT_VERSION,
    scoringVersion: BAR_TRIVIA_DAILY_SCORING_VERSION,
    publicSetup: {
      league: "nba",
      question_count: questions.length,
      initial_state: {
        complete: initial.complete, index: initial.index,
        score: initial.score, raw_score: initial.rawScore,
        streak: initial.streak, best_streak: initial.bestStreak,
        correct_count: initial.correctCount, wager: initial.wager,
        double_round: doubleRound, answers: [],
        current_question: questions[0] ? publicQuestion(questions[0]) : null,
        last_result: null, last_question: null,
      },
    },
    revealSetup: {
      league: "nba",
      questions: questions.map(q => ({ ...publicQuestion(q), answer: q.answer, explanation: q.explanation })),
    },
    privateSetupEvidence: { league: "nba", questions, double_round: doubleRound, proof },
    privateGradingEvidence: { league: "nba", proof, max_score: BAR_TRIVIA_MAX_SCORE },
  };
}
