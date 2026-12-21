import { omitEditorialRetirements, PREMIER_BAR_TRIVIA_RETIRED_IDS } from "./premierEditorialRetirements";
import { NBA_BAR_TRIVIA_QUESTION_BANK } from "../nba/nbaBarTriviaQuestionBank";
import { NBA_BAR_TRIVIA_CURRENT_EVENTS } from "../nba/nbaBarTriviaCurrentEvents";
import { useMemo, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { casualChallengeLeagueMatches, frozenRecord, useCasualProfileChallenge } from "./casualProfileChallenge";
import { CasualChallengeUnavailable } from "./CasualChallengeUnavailable";
import {
  BAR_TRIVIA_MAX_WAGER,
  BAR_TRIVIA_RECENT_MEMORY_SIZE,
  buildBarTriviaRun,
  createBarTriviaState,
  pickBarTriviaDoubleRound,
  setBarTriviaWager,
  submitBarTriviaAnswer,
  type BarTriviaAnswerResult,
  type BarTriviaDoubleRound,
  type BarTriviaLeague,
  type BarTriviaQuestion,
  type BarTriviaState,
} from "../games/barTriviaEngine";
import { BAR_TRIVIA_QUESTION_BANK } from "./barTriviaQuestionBank";
import {
  BarTriviaGameView,
  type BarTriviaScene,
  type BarTriviaScope,
} from "./BarTriviaGameView";

export type BarTriviaSettledResult = {
  score: number;
  rawScore: number;
  correctCount: number;
  bestStreak: number;
  wager: number;
  doubleRound: BarTriviaDoubleRound;
  answers: readonly BarTriviaAnswerResult[];
};

function storageKey(league: BarTriviaLeague) {
  return `octagon:bar-trivia:${league}:recent:v1`;
}

function recentQuestionIds(league: BarTriviaLeague) {
  if (typeof window === "undefined") return [] as string[];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(storageKey(league)) ?? "[]");
    return Array.isArray(parsed)
      ? parsed.filter((value): value is string => typeof value === "string")
      : [];
  } catch {
    return [];
  }
}

function rememberQuestionIds(league: BarTriviaLeague, ids: readonly string[]) {
  if (typeof window === "undefined") return;
  const next = [...new Set([...ids, ...recentQuestionIds(league)])]
    .slice(0, BAR_TRIVIA_RECENT_MEMORY_SIZE);
  try {
    window.localStorage.setItem(storageKey(league), JSON.stringify(next));
  } catch {
    // Casual play remains available if local storage is unavailable.
  }
}

function buildRun(league: BarTriviaLeague) {
  return buildBarTriviaRun(omitEditorialRetirements(league === "nba" ? [...NBA_BAR_TRIVIA_QUESTION_BANK, ...NBA_BAR_TRIVIA_CURRENT_EVENTS] : BAR_TRIVIA_QUESTION_BANK, PREMIER_BAR_TRIVIA_RETIRED_IDS), league, {
    recentQuestionIds: recentQuestionIds(league),
  });
}

type BarTriviaCasualProps = {
  scope: BarTriviaScope;
  runOverride?: readonly BarTriviaQuestion[];
  doubleRoundOverride?: BarTriviaDoubleRound;
  onSettled?: (result: BarTriviaSettledResult) => void;
  resultActions?: ReactNode;
  ownerNote?: string | null;
};

type FrozenBarTrivia = { league: BarTriviaLeague; run: readonly BarTriviaQuestion[]; doubleRound: BarTriviaDoubleRound };
export function parseFrozenBarTrivia(scope: BarTriviaScope, value: unknown): FrozenBarTrivia | null {
  const setup = frozenRecord(value);
  if (!setup || !casualChallengeLeagueMatches(scope, setup.league) || !Array.isArray(setup.run) || setup.run.length !== 10
    || !["round1", "round2", "round3"].includes(String(setup.doubleRound))) return null;
  if (!setup.run.every((item, index) => { const q = frozenRecord(item); return q && q.league === setup.league && typeof q.id === "string" && typeof q.prompt === "string" && Array.isArray(q.choices) && q.choices.length === 4 && typeof q.answer === "string" && q.choices.includes(q.answer) && q.round === (index === 9 ? "last-call" : `round${Math.floor(index / 3) + 1}`); })) return null;
  return setup as unknown as FrozenBarTrivia;
}

export default function BarTriviaCasualPage(props: BarTriviaCasualProps) {
  const navigate = useNavigate();
  const match = useCasualProfileChallenge("bar-trivia", props.scope, props.ownerNote === null && !props.runOverride && !props.onSettled);
  const frozen = parseFrozenBarTrivia(props.scope, match.setup);
  if (match.code && !frozen) return <CasualChallengeUnavailable loading={match.loading} onBack={() => navigate(match.route.replace(/\/bar-trivia$/, ""))} />;
  return <BarTriviaExperience key={match.code || "casual"} {...props} match={match} frozen={frozen} />;
}

function BarTriviaExperience({
  scope,
  runOverride,
  doubleRoundOverride,
  onSettled,
  resultActions,
  ownerNote, match, frozen,
}: BarTriviaCasualProps & { match: ReturnType<typeof useCasualProfileChallenge>; frozen: FrozenBarTrivia | null }) {
  const navigate = useNavigate();
  const fixedLeague: BarTriviaLeague | null = scope === "ufc" ? "ufc" : scope === "mlb" ? "mlb" : scope === "nba" ? "nba" : null;
  const [league, setLeague] = useState<BarTriviaLeague | null>(frozen?.league ?? fixedLeague);
  const [scene, setScene] = useState<BarTriviaScene>(scope === "football" && !frozen ? "league" : "intro");
  const [run, setRun] = useState<readonly BarTriviaQuestion[]>([]);
  const [state, setState] = useState<BarTriviaState>(() => createBarTriviaState());
  const [lastResult, setLastResult] = useState<BarTriviaAnswerResult | null>(null);
  const [wagerDraft, setWagerDraft] = useState(BAR_TRIVIA_MAX_WAGER);
  const [settled, setSettled] = useState(false);

  const backRoute = scope === "ufc" ? "/play" : scope === "mlb" ? "/mlb" : scope === "nba" ? "/nba" : "/football";
  const displayedIndex = lastResult ? Math.max(0, state.index - 1) : state.index;
  const question = run[displayedIndex] ?? null;

  const availableCounts = useMemo(() => ({
    nfl: BAR_TRIVIA_QUESTION_BANK.filter((item) => item.league === "nfl").length,
    cfb: BAR_TRIVIA_QUESTION_BANK.filter((item) => item.league === "cfb").length,
    ufc: BAR_TRIVIA_QUESTION_BANK.filter((item) => item.league === "ufc").length,
    mlb: runOverride?.length ?? 0,
    nba: runOverride?.length ?? NBA_BAR_TRIVIA_QUESTION_BANK.length,
  }), [runOverride]);

  function selectLeague(nextLeague: BarTriviaLeague) {
    setLeague(nextLeague);
    setScene("intro");
  }

  function startGame() {
    if (!league) return;
    if (league === "mlb" && !runOverride) return;
    const nextRun = frozen?.run ?? runOverride ?? buildRun(league);
    if (!runOverride && !frozen) rememberQuestionIds(league, nextRun.map((item) => item.id));
    setRun(nextRun);
    setState(createBarTriviaState(frozen?.doubleRound ?? doubleRoundOverride ?? pickBarTriviaDoubleRound()));
    setLastResult(null);
    setWagerDraft(BAR_TRIVIA_MAX_WAGER);
    setSettled(false);
    setScene("round-intro");
  }

  function answer(choice: string) {
    if (!question || lastResult) return;
    const transition = submitBarTriviaAnswer(run, state, choice);
    setState(transition.state);
    setLastResult(transition.result);
  }

  function advance() {
    if (!lastResult) return;
    setLastResult(null);

    if (state.complete) {
      if (!settled) {
        setSettled(true);
        const result: BarTriviaSettledResult = {
          score: state.score,
          rawScore: state.rawScore,
          correctCount: state.correctCount,
          bestStreak: state.bestStreak,
          wager: state.wager ?? 0,
          doubleRound: state.doubleRound,
          answers: state.answers,
        };
        onSettled?.(result);
        match.submit(result);
      }
      setScene("result");
      return;
    }
    if (state.index === 9) {
      setScene("wager");
      return;
    }
    if (state.index === 3 || state.index === 6) {
      setScene("round-intro");
      return;
    }
    setScene("question");
  }

  function lockWager() {
    setState((current) => setBarTriviaWager(current, wagerDraft));
    setLastResult(null);
    setScene("question");
  }

  function changeLeague() {
    setLeague(null);
    setRun([]);
    setState(createBarTriviaState());
    setLastResult(null);
    setSettled(false);
    setScene("league");
  }

  function challengeSomeone() {
    if (!league || !state.complete) return;
    void match.send(league, "Bar Trivia", { run, doubleRound: state.doubleRound }, { score: state.score, rawScore: state.rawScore, correctCount: state.correctCount, bestStreak: state.bestStreak, wager: state.wager ?? 0, doubleRound: state.doubleRound, answers: state.answers } as BarTriviaSettledResult);
  }
  return (
    <BarTriviaGameView
      scope={scope}
      league={league}
      scene={scene}
      state={state}
      question={question}
      lastResult={lastResult}
      wagerDraft={wagerDraft}
      availableCounts={availableCounts}
      onBack={() => navigate(backRoute)}
      onSelectLeague={selectLeague}
      onStart={startGame}
      onShowQuestions={() => setScene("question")}
      onAnswer={answer}
      onAdvance={advance}
      onWagerChange={setWagerDraft}
      onLockWager={lockWager}
      onPlayAgain={onSettled ? undefined : frozen ? () => navigate(match.route, { replace: true }) : startGame}
      onChangeLeague={scope === "football" && !frozen ? changeLeague : undefined}
      resultActions={resultActions ?? (match.canSend ? <>
        <button className="bar-trivia__primary" type="button" onClick={challengeSomeone}>CHALLENGE SOMEONE</button>
        <button className="bar-trivia__secondary" type="button" onClick={startGame}>PLAY AGAIN</button>
        <button className="bar-trivia__text-button" type="button" onClick={() => navigate(backRoute)}>ALL GAMES</button>
        <small role="status">{match.status}</small>
      </> : undefined)}
      ownerNote={ownerNote === undefined ? "Owner-only Casual preview. No Daily result, streak, or leaderboard write." : ownerNote}
    />
  );
}
