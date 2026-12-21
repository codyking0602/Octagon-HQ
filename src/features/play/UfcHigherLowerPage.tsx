import { HigherLowerIntro, HigherLowerRoundHeader, HigherLowerPrompt, HigherLowerChoices, HigherLowerFeedback } from "./HigherLowerStandard";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { usePlayChallenges } from "../challenges/ChallengeProvider";
import { useProfileChallengeMatch } from "../challenges/challengeRuntime";
import { asChallengeJson, challengeRecord, footballChallengeUrl } from "../back-room/footballChallengeRuntime";
import { GameResultActions } from "./GameResultActions";
import { FighterPhoto } from "../rankings/FighterPhoto";
import { createReplaySeed } from "./lineupModel";
import {
  createUfcHigherLowerBoard, parseUfcHigherLowerBoard, UFC_HIGHER_LOWER_VERSION, UFC_HIGHER_LOWER_QUESTION_COUNT,
  type UfcHigherLowerChoice, type UfcHigherLowerBoard,
} from "./ufcHigherLowerModel";
import "../../styles/football-higher-lower.css";
import "../../styles/ufc-higher-lower.css";
import "../../styles/higher-lower-standard.css";

type Answer = { questionId: string; choice: UfcHigherLowerChoice; correct: boolean };
function UfcCard({ name, context, portrait, value, hidden, revealed = false }: {
  name: string; context: string; portrait: string; value: string; hidden?: boolean; revealed?: boolean;
}) {
  return <article className={"higher-lower-card ufc-hl__card " + (hidden ? "is-hidden" : revealed ? "is-revealed" : "is-known")}>
    <div className="higher-lower-card__identity"><span>{context}</span></div>
    <div className="ufc-hl__portrait"><FighterPhoto name={name} src={portrait} /></div>
    <h3>{name}</h3><strong>{value}</strong>
  </article>;
}

export default function UfcHigherLowerPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const sharedSeed = params.get("seed");
  const challenges = usePlayChallenges();
  const match = useProfileChallengeMatch("higher-lower");
  const storedBoard = useMemo(() => parseUfcHigherLowerBoard(challengeRecord(match.challenge?.setup)?.board), [match.challenge?.setup]);
  const [status, setStatus] = useState("");
  const elapsed = useRef(0);
  const activeSince = useRef<number | null>(null);
  const [board, setBoard] = useState<UfcHigherLowerBoard | null>(() =>
    !match.code && sharedSeed ? createUfcHigherLowerBoard(sharedSeed) : null);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [revealed, setRevealed] = useState<UfcHigherLowerChoice | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const [finished, setFinished] = useState(false);
  useEffect(() => {
    if (!storedBoard) return;
    if (timer.current) clearTimeout(timer.current);
    setBoard(storedBoard); setIndex(0); setAnswers([]); setRevealed(null); setFinished(false);
  }, [match.challenge?.code]);
  useEffect(() => {
    if (!board || finished) return;
    elapsed.current = 0;
    activeSince.current = document.visibilityState === "visible" ? performance.now() : null;
    const pause = () => { if (activeSince.current !== null) { elapsed.current += performance.now() - activeSince.current; activeSince.current = null; } };
    const resume = () => { if (activeSince.current === null && document.visibilityState === "visible") activeSince.current = performance.now(); };
    const visibility = () => document.visibilityState === "visible" ? resume() : pause();
    document.addEventListener("visibilitychange", visibility); window.addEventListener("pagehide", pause); window.addEventListener("pageshow", resume);
    return () => { pause(); document.removeEventListener("visibilitychange", visibility); window.removeEventListener("pagehide", pause); window.removeEventListener("pageshow", resume); };
  }, [board, finished]);
  const [resultTimeMs, setResultTimeMs] = useState(0);
  const hits = useMemo(() => answers.filter(a => a.correct).length, [answers]);
  useLayoutEffect(() => {
    if (board && !finished) window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [index, board?.seed, finished]);

  function start() {
    if (timer.current) clearTimeout(timer.current);
    if (match.code) { navigate("/play/higher-lower", { replace: true }); }
    setBoard(createUfcHigherLowerBoard(createReplaySeed("ufc-higher-lower")));
    setStatus(""); setResultTimeMs(0);
    setIndex(0); setAnswers([]); setRevealed(null); setFinished(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function answer(choice: UfcHigherLowerChoice) {
    if (!board || revealed || finished) return;
    const item = board.questions[index]!;
    const correct = item.answer === choice;
    const nextAnswers = [...answers, { questionId: item.id, choice, correct }];
    setAnswers(nextAnswers);
    setRevealed(choice);
    timer.current = setTimeout(() => {
      if (index + 1 === UFC_HIGHER_LOWER_QUESTION_COUNT) {
        const timeMs = Math.max(1, Math.round(elapsed.current + (activeSince.current === null ? 0 : performance.now() - activeSince.current)));
        const score = nextAnswers.filter(a => a.correct).length;
        setResultTimeMs(timeMs); setFinished(true);
        match.submitResult(asChallengeJson({ score, correct: score, timeMs, answers: nextAnswers }));
      }
      else setIndex(prev => prev + 1);
      setRevealed(null);
    }, 650);
  }
  async function challengeSomeone() {
    if (!board || !finished || match.code) return;
    setStatus(await challenges.beginChallenge({ gameId: "higher-lower", gameVersion: UFC_HIGHER_LOWER_VERSION, gameTitle: "UFC Higher or Lower", summary: `UFC · ${hits}/10`, setup: asChallengeJson({ board }), creatorResult: asChallengeJson({ score: hits, correct: hits, timeMs: resultTimeMs, answers }), shareTitle: "UFC Higher or Lower Challenge", shareText: "Play the exact same 10 UFC comparisons.", shareUrl: footballChallengeUrl("/play/higher-lower", { seed: board.seed }) }));
  }
  const shell = "page football-higher-lower ufc-higher-lower";
  if (match.code && (!match.challenge || !storedBoard)) return <main className={shell}><section className="higher-lower-loading"><h1>HIGHER OR LOWER</h1><p>{challenges.loading ? "Loading the frozen challenge board…" : "This challenge is unavailable."}</p><button type="button" onClick={() => navigate("/play")}>BACK TO GAMES</button></section></main>;
  if (!board) return <main className={shell}>
    <HigherLowerIntro sport="UFC" onStart={start} />
  </main>;

  if (finished) return <main className={shell}>
    <section className="higher-lower-result">
      <p className="eyebrow">{hits === 10 ? "PERFECT BOARD" : "FINAL RESULT"}</p>
      <h1>{hits} / 10</h1>
      <strong>{hits === 10 ? "FLAWLESS" : hits >= 7 ? "STRONG WORK" : "RUN IT BACK"}</strong>
      <p>10 UFC-only matchups. Accuracy first; time breaks ties. {(resultTimeMs / 1000).toFixed(1)}s</p>
    </section>
    <section className="higher-lower-review">
      <header><span>COMPARISON + FINAL NUMBERS</span><strong>YOUR CALL</strong><em>ANSWER</em></header>
      {board.questions.map((q, idx) => <div key={q.id} className={answers[idx]?.correct ? "is-correct" : "is-wrong"}>
        <span className="higher-lower-review__question">
          <small>Q{idx + 1} · {q.metricLabel}</small>
          <span className="higher-lower-review__matchup">
            <span><b>{q.known.name}</b><em>{q.known.formattedValue}</em></span>
            <i aria-hidden="true">→</i>
            <span><b>{q.hidden.name}</b><em>{q.hidden.formattedValue}</em></span>
          </span>
        </span>
        <strong>{answers[idx]?.choice.toUpperCase()}</strong><em>{q.answer.toUpperCase()}</em>
      </div>)}
    </section>
    {match.code ? <div className="higher-lower-controls"><button type="button" onClick={start}>NEW BOARD</button><button type="button" onClick={() => navigate("/play")}>ALL GAMES</button></div> : <GameResultActions onChallenge={() => void challengeSomeone()} onReplay={start} onAllGames={() => navigate("/play")} replayLabel="NEW BOARD" status={status} />}
  </main>;

  const current = board.questions[index]!;
  const correct = revealed === current.answer;
  return <main className={shell}>
    <HigherLowerRoundHeader sport="UFC" index={index} correct={hits}
      completed={index + (revealed ? 1 : 0)}
      onBack={() => navigate("/play")} backLabel="Back to UFC Play" />
    <HigherLowerPrompt category={current.category} metric={current.metricLabel} />
    <section className="higher-lower-matchup">
      <UfcCard name={current.known.name} context={current.known.context} portrait={current.known.photoSrc} value={current.known.formattedValue} />
      <div className="higher-lower-vs">VS</div>
      <UfcCard name={current.hidden.name} context={current.hidden.context} portrait={current.hidden.photoSrc} value={revealed ? current.hidden.formattedValue : "?"} hidden={!revealed} revealed={Boolean(revealed)} />
    </section>
    <HigherLowerChoices revealed={revealed} answer={current.answer} onChoose={answer} />
    <HigherLowerFeedback correct={revealed === null ? null : correct}
      detail={revealed ? current.hidden.name + ": " + current.hidden.formattedValue : undefined} />
  </main>;
}
