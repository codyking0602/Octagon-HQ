import { buildMillionaireCasualRun } from "./millionaireDailyRuntime";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Navigate, useNavigate } from "react-router-dom";
import { useIdentity } from "../identity/IdentityProvider";
import { casualChallengeLeagueMatches, frozenRecord, useCasualProfileChallenge } from "./casualProfileChallenge";
import { CasualChallengeUnavailable } from "./CasualChallengeUnavailable";
import { canPreviewNbaWhoAmI } from "../nba/NbaWhoAmIOwnerGate";
import { createNbaMillionaireRun } from "../nba/nbaMillionaireBank";
import { createReplaySeed, loadLineupHistory, replayLineupIdentity, rememberLineup, recordLineupCompletion } from "./lineupModel";
import { MILLIONAIRE_LEVELS, type MillionaireChoiceId } from "../games/millionaireAuthority";
import {
  advanceMillionaireRuntime,
  createMillionaireState,
  currentMillionaireQuestion,
  millionaireCanWalkAway,
  type MillionaireLifeline,
  type MillionaireRun,
  type MillionaireState,
  type MillionaireTransitionResult,
} from "../games/millionaireEngine";
import {
  MILLIONAIRE_ANSWER_REVEAL_HOLD_MS,
  MILLIONAIRE_BASE_PTS,
  MILLIONAIRE_DOUBLE_DIP_MISS_MS,
  MILLIONAIRE_REVEAL_DELAY_MS,
  MILLIONAIRE_TIME_BANK_MS,
  millionaireCasualRun,
  millionaireLeagueLabel,
  millionaireMoneyLabel,
  millionaireHostAsset,
  nextNbaMillionaireHostNumber,
  MILLIONAIRE_NBA_STUDIO_ASSET,
  millionaireCentralDateKey,
  millionaireTimeLabel,
  millionaireTimeoutTransition,
  type MillionaireLeague,
} from "./MillionaireCasualModel";
import "./MillionaireCasualPage.css";
import "./MillionaireCasualPolish.css";
import "./MillionairePortrait.css";
import "./MillionairePortraitRefine.css";
import "./MillionaireFixedStage.css";
import "../../styles/nba-millionaire.css";

export type MillionaireCasualActionRecord =
  | { type: "answer"; choiceId: MillionaireChoiceId }
  | { type: "use_lifeline"; lifeline: MillionaireLifeline }
  | { type: "walk_away" }
  | { type: "timeout" };

export type MillionaireCasualSettledResult = {
  outcome: "won" | "lost" | "walked-away";
  finalMoney: number;
  score: number;
  completedQuestions: number;
  firstMissQuestion: number | null;
  lifelinesUsed: number;
  timeRemainingMs: number;
  actionHistory: readonly MillionaireCasualActionRecord[];
};

type MillionaireCasualPageProps = {
  scope: "ufc" | "football" | "mlb" | "nba";
  dailyPreview?: boolean;
  onSettled?: (result: MillionaireCasualSettledResult) => void;
  runOverride?: MillionaireRun;
  accessMode?: "owner-review" | "production";
};
type PlayPhase = "answering" | "locked" | "revealed" | "settled";
type RevealState = { result: MillionaireTransitionResult; selectedChoiceId: MillionaireChoiceId | null } | null;

const lifelines: readonly { id: MillionaireLifeline; label: string; icon: string }[] = [
  { id: "fifty-fifty", label: "50:50", icon: "50:50" },
  { id: "stat-sheet", label: "STAT SHEET", icon: "▥" },
  { id: "double-dip", label: "DOUBLE DIP", icon: "↝" },
];

function HQMark({ onClick }: { onClick: () => void }) {
  return (
    <button className="millionaire-hq" type="button" onClick={onClick} aria-label="Back to games">
      <span aria-hidden="true" className="millionaire-hq__mark">⬡</span>
      <strong>THE HQ</strong>
    </button>
  );
}

function StudioBackdrop() {
  return (
    <>
      <div className="millionaire-arena" aria-hidden="true">
        <i className="millionaire-beam millionaire-beam--one" />
        <i className="millionaire-beam millionaire-beam--two" />
        <i className="millionaire-beam millionaire-beam--three" />
      </div>
      <div className="millionaire-crowd" aria-hidden="true" />
    </>
  );
}

function LeagueChooser({ onChoose, onBack }: { onChoose: (league: "nfl" | "cfb") => void; onBack: () => void }) {
  return (
    <div className="millionaire-shell millionaire-shell--chooser">
      <StudioBackdrop />
      <HQMark onClick={onBack} />
      <section className="millionaire-league-chooser" aria-labelledby="millionaire-league-title">
        <p>FOOTBALL DAILY</p>
        <h1 id="millionaire-league-title">MILLIONAIRE</h1>
        <span>Choose your game</span>
        <div>
          <button type="button" onClick={() => onChoose("nfl")}><strong>NFL</strong><small>Pro Football</small></button>
          <button type="button" onClick={() => onChoose("cfb")}><strong>CFB</strong><small>College Football</small></button>
        </div>
      </section>
    </div>
  );
}

function millionaireSurfaceLabel(league: MillionaireLeague): string {
  return league === "mlb" ? "MLB PLAYOFF CHALLENGE" : `${millionaireLeagueLabel(league)} DAILY`;
}

function MillionaireRulesIntro({ league, onStart, onBack, casual = false }: { league: MillionaireLeague; onStart: () => void; onBack: () => void; casual?: boolean }) {
  const run = useMemo(() => millionaireCasualRun(league), [league]);

  return (
    <div className={`millionaire-shell millionaire-shell--rules millionaire-shell--${league}`}>
      <StudioBackdrop />
      <HQMark onClick={onBack} />
      <section className="millionaire-rules" aria-labelledby="millionaire-rules-title">
        <header>
          <span>{league === "mlb" ? "MLB PLAYOFF CHALLENGE" : <>{millionaireLeagueLabel(league)} {casual ? "CASUAL" : "DAILY"}</>}</span>
          <h1 id="millionaire-rules-title">MILLIONAIRE</h1>
          <p>8 questions. $500 to $1,000,000.</p>
        </header>

        <div className="millionaire-rules__body">
          <section className="millionaire-rules__ladder" aria-label="Money and points ladder">
            {MILLIONAIRE_LEVELS.slice().reverse().map((level, reverseIndex) => {
              const index = 7 - reverseIndex;
              const checkpoint = level === "Q3" || level === "Q6";
              return (
                <div key={level} className={checkpoint ? "is-checkpoint" : ""}>
                  <b>{index + 1}</b>
                  <strong>{millionaireMoneyLabel(run[index]!.money)}</strong>
                  <span>{MILLIONAIRE_BASE_PTS[level]} PTS</span>
                  {checkpoint ? <small>CHECKPOINT</small> : null}
                </div>
              );
            })}
          </section>

          <section className="millionaire-rules__how" aria-label="How to play">
            <h2>HOW TO PLAY</h2>
            <div className="millionaire-rules__quick">
              <p><strong>{millionaireTimeLabel(MILLIONAIRE_TIME_BANK_MS)} TIME BANK</strong><span>Shared across all 8. Time only breaks leaderboard ties.</span></p>
              <p><strong>$5,000 CHECKPOINT</strong><span>Clear Q3. Miss Q4–Q6: winnings lock at $5,000.</span></p>
              <p><strong>$100,000 CHECKPOINT</strong><span>Clear Q6. Miss Q7–Q8: winnings lock at $100,000.</span></p>
              <p><strong>MISS A QUESTION</strong><span>Your Millionaire run ends, but you finish all 8 questions for your score.</span></p>
              <p><strong>WALK AWAY</strong><span>Before Q8, bank $500,000 / 90 PTS. Play it: miss = 85 PTS, hit = 100 PTS before lifeline deductions.</span></p>
            </div>
            <h3>LIFELINES</h3>
            <div className="millionaire-rules__lifelines">
              <p><b>50:50</b><span>Remove 2 wrong answers.</span></p>
              <p><b>STAT SHEET</b><span>Extra clue.</span></p>
              <p><b>DOUBLE DIP</b><span>2 attempts; no walk-away.</span></p>
            </div>
            <small>Each lifeline can be used once and costs 2 PTS. No lifelines on Q8. 50:50 and Double Dip cannot be used on the same question.</small>
          </section>
        </div>

        <button className="millionaire-rules__start" type="button" onClick={onStart}>START GAME</button>
      </section>
    </div>
  );
}

function useFullscreenGameChrome() {
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previousOverflow; };
  }, []);
}

const MILLIONAIRE_STAGE_WIDTH = 1600;
const MILLIONAIRE_STAGE_HEIGHT = 900;
const MILLIONAIRE_MLB_STAGE_PLATE = "/assets/millionaire/ABD98D28-955F-4D95-B067-89E3D512952C.png";

function useMillionaireStageScale() {
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const syncScale = () => {
      const viewportWidth = window.visualViewport?.width ?? window.innerWidth;
      const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
      setScale(Math.min(viewportWidth / MILLIONAIRE_STAGE_WIDTH, viewportHeight / MILLIONAIRE_STAGE_HEIGHT));
    };

    syncScale();
    window.addEventListener("resize", syncScale);
    window.visualViewport?.addEventListener("resize", syncScale);
    return () => {
      window.removeEventListener("resize", syncScale);
      window.visualViewport?.removeEventListener("resize", syncScale);
    };
  }, []);

  return scale;
}

function MillionaireGame({
  league,
  onBack,
  onChangeLeague,
  onSettled,
  runOverride,
  onReplay,
  nbaHostNumber,
  casual = false,
  onChallenge, challengeStatus,
}: {
  league: MillionaireLeague;
  onBack: () => void;
  onChangeLeague?: () => void;
  onSettled?: (result: MillionaireCasualSettledResult) => void;
  runOverride?: MillionaireRun;
  onReplay?: () => void;
  nbaHostNumber?: number | null;
  casual?: boolean;
  onChallenge?: (run: MillionaireRun, result: MillionaireCasualSettledResult) => void;
  challengeStatus?: string;
}) {
  const settledResult = useRef<MillionaireCasualSettledResult | null>(null);
  const run = useMemo(() => runOverride ?? millionaireCasualRun(league), [league, runOverride]);
  const [gameState, setGameState] = useState<MillionaireState>(() => createMillionaireState(run));
  const [timeRemainingMs, setTimeRemainingMs] = useState(MILLIONAIRE_TIME_BANK_MS);
  const [phase, setPhase] = useState<PlayPhase>("answering");
  const [selectedChoiceId, setSelectedChoiceId] = useState<MillionaireChoiceId | null>(null);
  const [doubleDipFlashChoiceId, setDoubleDipFlashChoiceId] = useState<MillionaireChoiceId | null>(null);
  const [reveal, setReveal] = useState<RevealState>(null);
  const [statSheetOpen, setStatSheetOpen] = useState(false);
  const [statSheetText, setStatSheetText] = useState("");
  const [walkPromptOpen, setWalkPromptOpen] = useState(false);
  const [eliminationPromptOpen, setEliminationPromptOpen] = useState(false);
  const timerIds = useRef<number[]>([]);
  const timeoutQueued = useRef(false);
  const actionHistoryRef = useRef<MillionaireCasualActionRecord[]>([]);

  useFullscreenGameChrome();

  const currentQuestion = currentMillionaireQuestion(run, gameState);
  const level = currentQuestion?.level ?? MILLIONAIRE_LEVELS[Math.min(7, gameState.completedQuestions)]!;
  const levelNumber = gameState.currentQuestionIndex + 1;
  const q8 = level === "Q8";
  const stageScale = useMillionaireStageScale();
  const stageBackground = league === "mlb" ? MILLIONAIRE_MLB_STAGE_PLATE : league === "nba" ? MILLIONAIRE_NBA_STUDIO_ASSET : millionaireHostAsset(league);
  const nbaHostAsset = league === "nba" ? millionaireHostAsset("nba", undefined, nbaHostNumber ?? 1) : null;
  const usedLifelines = Object.values(gameState.lifelinesUsed).filter(Boolean).length;
  const nbaMoneyRunEnded = league === "nba" && gameState.firstMissQuestionIndex !== null;

  function schedule(callback: () => void, delay: number) {
    const id = window.setTimeout(() => {
      timerIds.current = timerIds.current.filter((value) => value !== id);
      callback();
    }, delay);
    timerIds.current.push(id);
  }

  useEffect(() => () => { timerIds.current.forEach((id) => window.clearTimeout(id)); }, []);

  useEffect(() => {
    if (phase !== "answering" || gameState.status !== "playing" || eliminationPromptOpen || timeRemainingMs <= 0) return undefined;
    const startedAt = performance.now();
    const startingMs = timeRemainingMs;
    const interval = window.setInterval(() => {
      setTimeRemainingMs(Math.max(0, startingMs - (performance.now() - startedAt)));
    }, 100);
    return () => window.clearInterval(interval);
  }, [phase, gameState.status, gameState.currentQuestionIndex, eliminationPromptOpen]);

  function emitSettled(nextState: MillionaireState) {
    if (nextState.status === "playing") return;
    const result: MillionaireCasualSettledResult = {
      outcome: nextState.status,
      finalMoney: nextState.finalMoney ?? 0,
      score: nextState.score,
      completedQuestions: nextState.completedQuestions,
      firstMissQuestion: nextState.firstMissQuestionIndex === null ? null : nextState.firstMissQuestionIndex + 1,
      lifelinesUsed: Object.values(nextState.lifelinesUsed).filter(Boolean).length,
      timeRemainingMs: Math.max(0, Math.floor(timeRemainingMs)),
      actionHistory: actionHistoryRef.current.map((action) => ({ ...action })),
    };
    settledResult.current = result;
    onSettled?.(result);
  }

  function settleAfterReveal(result: MillionaireTransitionResult) {
    setGameState(result.state);
    setReveal(null);
    setSelectedChoiceId(null);
    setDoubleDipFlashChoiceId(null);
    setStatSheetOpen(false);
    setStatSheetText("");
    timeoutQueued.current = false;
    const firstElimination = result.answerOutcome === "wrong"
      && result.state.status === "playing"
      && result.state.firstMissQuestionIndex === gameState.currentQuestionIndex;
    if (result.state.status !== "playing") {
      setWalkPromptOpen(false);
      setEliminationPromptOpen(false);
      setPhase("settled");
      emitSettled(result.state);
      return;
    }
    setPhase("answering");
    // All leagues acknowledge the first miss before continuing to score through Q8.
    setEliminationPromptOpen(firstElimination);
    setWalkPromptOpen(!firstElimination && millionaireCanWalkAway(result.state));
  }

  function queueReveal(result: MillionaireTransitionResult, choiceId: MillionaireChoiceId | null, delay = MILLIONAIRE_REVEAL_DELAY_MS[level]) {
    setPhase("locked");
    setSelectedChoiceId(choiceId);
    schedule(() => {
      setReveal({ result, selectedChoiceId: choiceId });
      setPhase("revealed");
      schedule(() => settleAfterReveal(result), MILLIONAIRE_ANSWER_REVEAL_HOLD_MS);
    }, delay);
  }

  useEffect(() => {
    if (timeRemainingMs > 0 || phase !== "answering" || gameState.status !== "playing" || timeoutQueued.current) return;
    timeoutQueued.current = true;
    actionHistoryRef.current.push({ type: "timeout" });
    queueReveal(millionaireTimeoutTransition(run, gameState), null);
  }, [timeRemainingMs, phase, gameState, run]);

  function answer(choiceId: MillionaireChoiceId) {
    if (phase !== "answering" || gameState.status !== "playing" || walkPromptOpen || eliminationPromptOpen || !currentQuestion) return;
    if (gameState.questionState.removedChoiceIds.includes(choiceId) || gameState.questionState.doubleDipWrongChoiceIds.includes(choiceId)) return;
    actionHistoryRef.current.push({ type: "answer", choiceId });
    const result = advanceMillionaireRuntime(run, gameState, { type: "answer", choiceId });
    if (result.answerOutcome === "double-dip-continue") {
      setGameState(result.state);
      setDoubleDipFlashChoiceId(choiceId);
      schedule(() => setDoubleDipFlashChoiceId(null), MILLIONAIRE_DOUBLE_DIP_MISS_MS);
      return;
    }
    queueReveal(result, choiceId);
  }

  function useLifeline(lifeline: MillionaireLifeline) {
    if (phase !== "answering" || gameState.status !== "playing" || walkPromptOpen || eliminationPromptOpen || q8) return;
    if (lifeline === "stat-sheet" && gameState.questionState.statSheetRevealed) return;
    const result = advanceMillionaireRuntime(run, gameState, { type: "use_lifeline", lifeline });
    actionHistoryRef.current.push({ type: "use_lifeline", lifeline });
    setGameState(result.state);
    if (result.lifelineReveal?.type === "stat-sheet") {
      setStatSheetText(result.lifelineReveal.text);
      setStatSheetOpen(true);
    }
  }

  function walkAway() {
    if (!millionaireCanWalkAway(gameState) || phase !== "answering") return;
    actionHistoryRef.current.push({ type: "walk_away" });
    const result = advanceMillionaireRuntime(run, gameState, { type: "walk_away" });
    setGameState(result.state);
    setWalkPromptOpen(false);
    setPhase("settled");
    emitSettled(result.state);
  }

  function restart() {
    if (onReplay) { onReplay(); return; }
    timerIds.current.forEach((id) => window.clearTimeout(id));
    timerIds.current = [];
    timeoutQueued.current = false;
    actionHistoryRef.current = [];
    setGameState(createMillionaireState(run));
    setTimeRemainingMs(MILLIONAIRE_TIME_BANK_MS);
    setPhase("answering");
    setSelectedChoiceId(null);
    setDoubleDipFlashChoiceId(null);
    setReveal(null);
    setStatSheetOpen(false);
    setStatSheetText("");
    setWalkPromptOpen(false);
    setEliminationPromptOpen(false);
  }

  const correctChoiceId = reveal?.result.questionReveal?.correctChoiceId ?? null;
  const answerOutcome = reveal?.result.answerOutcome ?? null;
  const explanation = reveal?.result.questionReveal?.explanation ?? "";
  const timerUrgency = timeRemainingMs <= 15_000 ? " is-critical" : timeRemainingMs <= 35_000 ? " is-low" : "";

  return (
    <div className={`millionaire-shell millionaire-shell--game millionaire-shell--fixed-stage millionaire-shell--${league} millionaire-shell--${level.toLowerCase()} millionaire-shell--${phase}${gameState.firstMissQuestionIndex !== null ? " millionaire-shell--eliminated" : ""}`}>
      <div
        className="millionaire-stage-canvas"
        style={{ transform: `translate(-50%, -50%) scale(${stageScale})` }}
      >
      <img className="millionaire-stage-background" src={stageBackground} alt="" aria-hidden="true" />
      {nbaHostAsset ? <img className="millionaire-nba-host" src={nbaHostAsset} alt="" aria-hidden="true" /> : null}
      <HQMark onClick={onBack} />
      <header className="millionaire-title"><span>{league === "mlb" ? "MLB PLAYOFF CHALLENGE" : <>{millionaireLeagueLabel(league)} {casual ? "CASUAL" : "DAILY"}</>}</span><strong>MILLIONAIRE</strong></header>
      <section className="millionaire-stakes" aria-label={nbaMoneyRunEnded ? "Locked winnings — money run ended" : `Question ${levelNumber} value`}><strong>{millionaireMoneyLabel(nbaMoneyRunEnded ? (gameState.finalMoney ?? 0) : (currentQuestion?.money ?? gameState.currentMoney))}</strong><span>{gameState.firstMissQuestionIndex === null ? `${MILLIONAIRE_BASE_PTS[level]} PTS` : "RECOVERY +5"}</span></section>
      <div className={`millionaire-clock${timerUrgency}`} aria-label={`${millionaireTimeLabel(timeRemainingMs)} remaining`}><div><strong>{millionaireTimeLabel(timeRemainingMs)}</strong><span>TIME BANK</span></div></div>

      <aside className="millionaire-lifelines" aria-label="Lifelines">
        {lifelines.map((lifeline) => {
          const usageKey = lifeline.id === "fifty-fifty" ? "fiftyFifty" : lifeline.id === "stat-sheet" ? "statSheet" : "doubleDip";
          const used = gameState.lifelinesUsed[usageKey];
          const incompatible = (lifeline.id === "fifty-fifty" && gameState.questionState.doubleDipActive) || (lifeline.id === "double-dip" && gameState.questionState.fiftyFiftyApplied);
          const activeDoubleDip = lifeline.id === "double-dip" && gameState.questionState.doubleDipActive;
          const disabled = q8 || used || incompatible || phase !== "answering" || walkPromptOpen || eliminationPromptOpen;
          return (
            <button key={lifeline.id} type="button" className={`${used ? "is-spent" : ""}${activeDoubleDip ? " is-active" : ""}`} disabled={disabled} onClick={() => useLifeline(lifeline.id)} aria-label={lifeline.label}>
              <b>{lifeline.icon}</b><span>{activeDoubleDip ? "2 PICKS" : lifeline.label}</span>
            </button>
          );
        })}
      </aside>

      <aside className="millionaire-ladder" aria-label="Money ladder">
        {MILLIONAIRE_LEVELS.slice().reverse().map((ladderLevel, reverseIndex) => {
          const index = 7 - reverseIndex;
          const completed = gameState.firstMissQuestionIndex === null
            ? index < gameState.currentQuestionIndex
            : index < gameState.firstMissQuestionIndex;
          const current = !nbaMoneyRunEnded && index === gameState.currentQuestionIndex && gameState.status === "playing";
          const missed = nbaMoneyRunEnded && index === gameState.firstMissQuestionIndex;
          const checkpoint = ladderLevel === "Q3" || ladderLevel === "Q6";
          return (
            <div key={ladderLevel} className={`${current ? "is-current" : ""}${completed ? " is-complete" : ""}${missed ? " is-missed" : ""}${checkpoint ? " is-checkpoint" : ""}`}>
              <b>{index + 1}</b><strong>{millionaireMoneyLabel(run[index]!.money)}</strong><span>{MILLIONAIRE_BASE_PTS[ladderLevel]} PTS</span>{checkpoint ? <small>CHECKPOINT</small> : null}
            </div>
          );
        })}
      </aside>

      {statSheetOpen ? (
        <section className="millionaire-stat-sheet" aria-label="Stat Sheet">
          <button type="button" onClick={() => setStatSheetOpen(false)} aria-label="Close Stat Sheet">×</button><span>STAT SHEET</span><strong>{millionaireLeagueLabel(league)}</strong><p>{statSheetText}</p>
        </section>
      ) : null}

      {eliminationPromptOpen ? (
        <section className="millionaire-decision millionaire-elimination" aria-label="Millionaire run ended">
          <span>YOU'LL NEVER BE A MILLIONAIRE.</span>
          <strong>Your money run is over.</strong>
          <p>{gameState.finalMoney ? `Winnings locked at ${millionaireMoneyLabel(gameState.finalMoney)}. ` : ""}Your score is still alive. Finish all 8 questions.</p>
          <div>
            <button type="button" className="is-play" onClick={() => setEliminationPromptOpen(false)}>
              <small>KEEP PLAYING</small><b>FINISH THE BOARD</b><em>{gameState.score} PTS SO FAR</em>
            </button>
          </div>
        </section>
      ) : null}

      {walkPromptOpen && currentQuestion && !eliminationPromptOpen ? (
        <section className="millionaire-decision" aria-label="Walk away decision">
          <span>WALK AWAY?</span><strong>You have {millionaireMoneyLabel(gameState.currentMoney)} guaranteed.</strong><p>Play for {millionaireMoneyLabel(currentQuestion.money)} or walk away now.</p>
          <div>
            <button type="button" className="is-play" onClick={() => setWalkPromptOpen(false)}><small>PLAY FOR</small><b>{millionaireMoneyLabel(currentQuestion.money)}</b><em>100 PTS · MISS 85</em></button>
            <button type="button" onClick={walkAway}><small>WALK AWAY WITH</small><b>{millionaireMoneyLabel(gameState.currentMoney)}</b><em>{MILLIONAIRE_BASE_PTS[MILLIONAIRE_LEVELS[Math.max(0, gameState.completedQuestions - 1)]!]} PTS</em></button>
          </div>
        </section>
      ) : null}

      {phase === "settled" ? (
        <section className="millionaire-results" aria-live="polite">
          <span>{gameState.status === "won" ? "MILLIONAIRE" : "YOU LEAVE WITH"}</span><strong>{millionaireMoneyLabel(gameState.finalMoney ?? 0)}</strong>
          <div className="millionaire-results__score"><b>{gameState.score}</b><small>PTS</small></div>
          <dl><div><dt>Questions correct</dt><dd>{gameState.completedQuestions} / 8</dd></div><div><dt>Millionaire run</dt><dd>{gameState.firstMissQuestionIndex === null ? (gameState.status === "won" ? "Cleared" : "Walked away") : `Ended Q${gameState.firstMissQuestionIndex + 1}`}</dd></div><div><dt>Lifelines used</dt><dd>{usedLifelines}{usedLifelines ? ` (-${usedLifelines * 2})` : ""}</dd></div><div><dt>Time remaining</dt><dd>{millionaireTimeLabel(timeRemainingMs)}</dd></div></dl>
          <div className="millionaire-results__actions">{onChallenge ? <button type="button" className="is-primary" onClick={() => { if (settledResult.current) onChallenge(run, settledResult.current); }}>CHALLENGE SOMEONE</button> : null}<button type="button" className={onChallenge ? undefined : "is-primary"} onClick={restart}>PLAY AGAIN</button>{onChangeLeague && !onChallenge ? <button type="button" onClick={onChangeLeague}>CHANGE LEAGUE</button> : null}<button type="button" onClick={onBack}>ALL GAMES</button></div>{onChallenge ? <small role="status">{challengeStatus}</small> : null}
        </section>
      ) : !walkPromptOpen ? (
        <>
          <section className={`millionaire-question${phase === "locked" ? " is-locked" : ""}`} aria-live="polite"><strong>{currentQuestion?.prompt}</strong>{phase === "revealed" && explanation ? <small>{explanation}</small> : null}</section>
          <div className="millionaire-answers" aria-label="Answer choices">
            {currentQuestion?.choices.map((choice) => {
              const removed = gameState.questionState.removedChoiceIds.includes(choice.id);
              const doubleDipSpent = gameState.questionState.doubleDipWrongChoiceIds.includes(choice.id);
              const selected = selectedChoiceId === choice.id;
              const correct = phase === "revealed" && choice.id === correctChoiceId;
              const wrong = (phase === "revealed" && selected && answerOutcome === "wrong" && choice.id !== correctChoiceId) || doubleDipFlashChoiceId === choice.id;
              const className = [removed ? "is-removed" : "", doubleDipSpent ? "is-double-dip-spent" : "", selected && phase === "locked" ? "is-selected" : "", correct ? "is-correct" : "", wrong ? "is-wrong" : ""].filter(Boolean).join(" ");
              return <button key={choice.id} type="button" className={className} disabled={phase !== "answering" || removed || doubleDipSpent || walkPromptOpen || eliminationPromptOpen} onClick={() => answer(choice.id)}><b>{choice.id}</b><span className={choice.text.length > 28 ? "is-long-answer" : undefined}>{choice.text}</span></button>;
            })}
          </div>
        </>
      ) : null}
      </div>
    </div>
  );
}

/** Freeze explicit league identity: legacy question IDs are not a reliable league namespace. */
export function freezeMillionaireRun(league: MillionaireLeague, run: MillionaireRun) {
  return run.map(question => ({ ...question, casualLeague: league }));
}

export function parseFrozenMillionaire(scope: MillionaireCasualPageProps["scope"], value: unknown): { league: MillionaireLeague; run: MillionaireRun } | null {
  const setup = frozenRecord(value);
  if (!setup || !casualChallengeLeagueMatches(scope, setup.league) || !Array.isArray(setup.run) || setup.run.length !== 8) return null;
  if (!setup.run.every((item, index) => { const q = frozenRecord(item); return q && q.sport === (scope === "football" ? "football" : setup.league) && q.casualLeague === setup.league && q.level === MILLIONAIRE_LEVELS[index] && typeof q.id === "string" && typeof q.prompt === "string" && typeof q.correctChoiceId === "string" && Array.isArray(q.choices) && q.choices.length === 4 && q.choices.some(choice => frozenRecord(choice)?.id === q.correctChoiceId) && frozenRecord(q.fiftyFifty) && frozenRecord(q.lifelineCompatibility); })) return null;
  return setup as unknown as { league: MillionaireLeague; run: MillionaireRun };
}

export default function MillionaireCasualPage({
  scope,
  onSettled,
  runOverride,
  dailyPreview = false,
  accessMode = "owner-review",
}: MillionaireCasualPageProps) {
  const identity = useIdentity();
  const navigate = useNavigate();
  const match = useCasualProfileChallenge("millionaire", scope, accessMode === "production" && !dailyPreview && !onSettled && !runOverride);
  const frozen = parseFrozenMillionaire(scope, match.setup);
  const [footballLeague, setFootballLeague] = useState<"nfl" | "cfb" | null>(null);
  const [gameStarted, setGameStarted] = useState(false);
  const [nbaSeed, setNbaSeed] = useState(() => createReplaySeed("nba-millionaire"));
  const [nbaHostNumber, setNbaHostNumber] = useState<number | null>(null);
  const nbaDay = millionaireCentralDateKey();
  const nbaRun = useMemo(() => {
    if (scope !== "nba") return null;
    if (dailyPreview) return createNbaMillionaireRun(`nba-daily-preview:${nbaDay}`);
    return createNbaMillionaireRun(nbaSeed, loadLineupHistory("nba-millionaire", "casual").entries.flatMap(entry => entry.itemIds));
  }, [scope, nbaSeed, dailyPreview, nbaDay]);
  useEffect(() => {
    if (scope !== "nba" || dailyPreview || !nbaRun) return;
    rememberLineup(replayLineupIdentity("nba-millionaire", nbaSeed, "casual"), nbaRun.map(q => q.id));
  }, [scope, nbaSeed, dailyPreview, nbaRun]);
  const backRoute = scope === "ufc" ? "/play" : scope === "mlb" ? "/mlb" : scope === "nba" ? "/nba" : "/football";

  const productionAccess = accessMode === "production" && !dailyPreview;
  if (productionAccess ? (scope === "mlb" && !identity.profile) : (!identity.profile || (scope === "nba" ? !canPreviewNbaWhoAmI(identity.profile) : !identity.profile.canControlPicks))) {
    return <Navigate to={backRoute} replace />;
  }

  const casual = productionAccess && scope !== "mlb";
  if (match.code) {
    if (!frozen) return <CasualChallengeUnavailable loading={match.loading} onBack={() => navigate(backRoute)} />;
    return createPortal(<MillionaireGame key={match.code} league={frozen.league} casual runOverride={frozen.run} onBack={() => navigate(backRoute)} onReplay={() => navigate(match.route, { replace: true })} onSettled={match.submit} />, document.body);
  }
  let content;
  if (scope === "football" && footballLeague === null) {
    content = <LeagueChooser onChoose={(league) => { setFootballLeague(league); setNbaSeed(createReplaySeed("millionaire")); setGameStarted(false); }} onBack={() => navigate(backRoute)} />;
  } else {
    const league: MillionaireLeague = scope === "ufc" ? "ufc" : scope === "mlb" ? "mlb" : scope === "nba" ? "nba" : footballLeague!;
    const casualRun = casual && (league === "ufc" || league === "nfl" || league === "cfb") ? buildMillionaireCasualRun(league, nbaSeed) : undefined;
    const introBack = scope === "football" ? () => setFootballLeague(null) : () => navigate(backRoute);
    const changeLeague = scope === "football" ? () => { setGameStarted(false); setFootballLeague(null); } : undefined;
    content = gameStarted
      ? <MillionaireGame
          key={league === "nba" ? `${league}-${dailyPreview ? "daily" : nbaSeed}-host-${nbaHostNumber ?? 0}` : casual ? `${league}-${nbaSeed}` : league}
          league={league}
          casual={casual}
          onBack={() => navigate(backRoute)}
          onChangeLeague={changeLeague}
          onSettled={(result) => {
            if (scope === "nba" && !dailyPreview) recordLineupCompletion(replayLineupIdentity("nba-millionaire", nbaSeed, "casual"), result);
            onSettled?.(result);
          }}
          onReplay={scope === "nba" || casual ? () => {
            if (scope === "nba") setNbaHostNumber(nextNbaMillionaireHostNumber(window.localStorage));
            if (!dailyPreview) setNbaSeed(createReplaySeed(`${league}-millionaire`));
          } : undefined}
          nbaHostNumber={nbaHostNumber}
          onChallenge={match.canSend ? (run, result) => void match.send(league, "Millionaire", { run: freezeMillionaireRun(league, run) }, result) : undefined}
          challengeStatus={match.status}
          runOverride={runOverride ?? nbaRun ?? casualRun ?? undefined}
        />
      : <MillionaireRulesIntro league={league} casual={casual} onStart={() => {
          if (scope === "nba") setNbaHostNumber(nextNbaMillionaireHostNumber(window.localStorage));
          setGameStarted(true);
        }} onBack={introBack} />;
  }

  return createPortal(content, document.body);
}
