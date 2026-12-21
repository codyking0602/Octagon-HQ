import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useCasualProfileChallenge, frozenRecord } from "../play/casualProfileChallenge";
import { CasualChallengeUnavailable } from "../play/CasualChallengeUnavailable";
import { GameResultActions } from "../play/GameResultActions";
import { FootballWavelengthPresentation } from "../back-room/FootballWavelengthPresentation";
import {
  WAVELENGTH_OPINION_DISCLOSURE,
  clampWavelength,
  wavelengthScore,
} from "../play/wavelengthEngine";
import { recordLineupCompletion } from "../play/lineupModel";
import {
  nbaWavelengthCategoryLabel,
} from "./nbaWavelengthCatalog";
import {
  createNbaWavelengthCasualBoard,
  createNbaWavelengthDailyPreview,
  nbaWavelengthDay,
  nextNbaWavelengthClue,
  type NbaWavelengthBoard,
  type NbaWavelengthClue,
  type NbaWavelengthCompletedRound,
  type NbaWavelengthRound,
} from "./nbaWavelengthModel";
import "../../styles/nba-wavelength.css";

const presentationCopy = {
  resultEyebrow: "NBA WAVELENGTH · GAME RESULT",
  progressAriaLabel: "NBA Wavelength four-clue progress",
  guessAriaLabel: "NBA Wavelength guess from 1 to 100",
  categoryLabel: nbaWavelengthCategoryLabel,
  // The clue itself identifies the rated attribute. Do not show a second
  // question underneath that can contradict the apparent rating direction.
  clueDescriptor: () => "",
  disclosure: WAVELENGTH_OPINION_DISCLOSURE
    + " Ratings apply to the named dimension alone. Fame and basketball skill are not interchangeable.",
};

function completedRound(round: NbaWavelengthRound, guesses: number[]): NbaWavelengthCompletedRound {
  const finalGuess = guesses[3]!;
  return {
    target: round.target,
    score: wavelengthScore(finalGuess, round.target),
    finalGuess,
    guesses: [...guesses],
    clues: [...round.clues],
  };
}
function averageScore(rounds: readonly NbaWavelengthCompletedRound[]) {
  return Math.round(rounds.reduce((total, item) => total + item.score, 0) / rounds.length);
}
function freshBoard(daily: boolean, day: string) {
  return daily ? createNbaWavelengthDailyPreview(day) : createNbaWavelengthCasualBoard();
}

/**
 * Owner-only, unranked NBA preview. Uses Football/UFC Wavelength scoring and
 * presentation; does not import official Daily publication, RPCs or standings.
 */
type FrozenNbaWavelength = { board: NbaWavelengthBoard; rounds: [NbaWavelengthRound, NbaWavelengthRound] };
export function parseFrozenNbaWavelength(value: unknown): FrozenNbaWavelength | null {
  const setup = frozenRecord(value), board = frozenRecord(setup?.board);
  if (!setup || setup.league !== "nba" || !board || typeof board.seed !== "string" || !Array.isArray(board.rounds) || board.rounds.length !== 2 || !Array.isArray(setup.rounds) || setup.rounds.length !== 2 || !frozenRecord(board.identity) || !frozenRecord(board.versions)) return null;
  const validClue = (value: unknown) => { const c = frozenRecord(value); return c && typeof c.id === "string" && typeof c.text === "string" && typeof c.rating === "number"; };
  if (!setup.rounds.every((item, index) => { const round = frozenRecord(item), original = frozenRecord((board.rounds as unknown[])[index]); return round && original && typeof round.target === "number" && round.target >= 1 && round.target <= 100 && round.target === original.target && Array.isArray(round.clues) && round.clues.length === 4 && round.clues.every(validClue) && Array.isArray(original.clues) && original.clues.length === 1 && frozenRecord(original.clues[0])?.id === frozenRecord(round.clues[0])?.id; })) return null;
  return setup as unknown as FrozenNbaWavelength;
}
export default function NbaWavelengthPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const daily = searchParams.get("mode") === "daily";
  const match = useCasualProfileChallenge("wavelength", "nba", !daily);
  const frozen = parseFrozenNbaWavelength(match.setup);
  if (match.code && !frozen) return <CasualChallengeUnavailable loading={match.loading} onBack={() => navigate("/nba")} />;
  return <NbaWavelengthExperience key={match.code || "casual"} daily={daily} match={match} frozen={frozen} />;
}
function NbaWavelengthExperience({ daily, match, frozen }: { daily: boolean; match: ReturnType<typeof useCasualProfileChallenge>; frozen: FrozenNbaWavelength | null }) {
  const navigate = useNavigate();
  const day = nbaWavelengthDay();
  const [board, setBoard] = useState<NbaWavelengthBoard>(() => frozen?.board ?? freshBoard(daily, day));
  const [roundIndex, setRoundIndex] = useState(0);
  const [round, setRound] = useState<NbaWavelengthRound>(() => board.rounds[0]);
  const [guesses, setGuesses] = useState<number[]>([]);
  const [guess, setGuess] = useState(50);
  const [completed, setCompleted] = useState<NbaWavelengthCompletedRound[]>([]);
  const [roundComplete, setRoundComplete] = useState(false);

  function scrollToTop() {
    window.scrollTo?.({ top: 0, behavior: "smooth" });
  }

  function reset(nextBoard: NbaWavelengthBoard) {
    setBoard(nextBoard);
    setRoundIndex(0);
    setRound(nextBoard.rounds[0]);
    setGuesses([]);
    setGuess(50);
    setCompleted([]);
    setRoundComplete(false);
    scrollToTop();
  }

  function nextGame() {
    if (!roundComplete || roundIndex !== 0) return;
    setRoundIndex(1);
    setRound(board.rounds[1]);
    setGuesses([]);
    setGuess(50);
    setRoundComplete(false);
    scrollToTop();
  }

  function lockGuess() {
    if (roundComplete || guesses.length >= 4) return;
    const locked = clampWavelength(guess);
    const nextGuesses = [...guesses, locked];
    setGuesses(nextGuesses);
    if (nextGuesses.length === 4) {
      const rounds = [...completed, completedRound(round, nextGuesses)];
      setCompleted(rounds);
      setRoundComplete(true);
      if (rounds.length === 2 && frozen) {
        match.submit({ score: averageScore(rounds), rounds });
      } else if (rounds.length === 2 && !daily) {
        // Casual's browser-local replay history only. NEVER an official Daily attempt.
        recordLineupCompletion(board.identity, {
          rounds,
          averageScore: averageScore(rounds),
          version: board.versions.game,
        });
      }
      scrollToTop();
      return;
    }

    // A second game never repeats the first game's actual clues or people.
    const previousClues = [
      ...completed.flatMap(item => item.clues),
      // Reserve Game 2's opening identity while generating Game 1's adaptive path.
      ...(roundIndex === 0 ? board.rounds[1].clues : []),
    ];
    const excluded = {
      clueIds: previousClues.map(item => item.id),
      subjects: previousClues.map(item => item.subject),
    };
    const next: NbaWavelengthClue = frozen?.rounds[roundIndex]?.clues[nextGuesses.length] ?? nextNbaWavelengthClue(
      round,
      locked,
      nextGuesses.length,
      board.seed + "|game-" + (roundIndex + 1),
      guesses,
      excluded,
    );
    setRound(current => ({ ...current, clues: [...current.clues, next] }));
    setGuess(locked);
  }

  const score = roundComplete ? completed[roundIndex]?.score : null;
  const finished = roundComplete && roundIndex === 1 && completed.length === 2;
  const pageClass = "page football-debate-page football-wavelength-page wavelength-page"
    + " nba-wavelength-page wavelength-page--nba"
    + (!roundComplete ? " wavelength-page--playing" : "");
  return (
    <main className={pageClass} data-sport="nba" data-testid="nba-wavelength-owner-preview">
      <div className="nba-wavelength-preview-label" role="status">
        <span>{daily ? "OWNER DAILY PREVIEW" : "NBA CASUAL"}</span>
        <span>{daily ? "UNRANKED · NOT SAVED" : "NO OFFICIAL DAILY SCORE"}</span>
      </div>
      <div className="nba-wavelength-game-count" aria-label={"Game " + (roundIndex + 1) + " of 2"}>
        <span>NBA WAVELENGTH</span>
        <strong>{"GAME " + (roundIndex + 1) + " OF 2"}</strong>
      </div>
      {roundComplete && score !== null ? (
        <>
          <FootballWavelengthPresentation
            clues={round.clues}
            guesses={guesses}
            guess={guesses[3]!}
            result={{ score, target: round.target }}
            copy={presentationCopy}
          />
          {roundIndex === 0 ? (
            <section className="nba-wavelength-intermission">
              <p className="eyebrow">GAME 1 COMPLETE</p>
              <p>The next hidden number is new. Your two final scores are averaged.</p>
              <button type="button" className="primary-action" onClick={nextGame}>
                START GAME 2 →
              </button>
            </section>
          ) : null}
          {finished ? (
            <section className="nba-wavelength-series-result" aria-label="NBA Wavelength preview average">
              <p className="eyebrow">{daily ? "DAILY PREVIEW · UNRANKED" : "CASUAL RESULT"}</p>
              <strong className="nba-wavelength-series-score">{averageScore(completed)}<small>/100</small></strong>
              <div className="nba-wavelength-scores">
                <span>GAME 1 <b>{completed[0]!.score}</b></span>
                <span>GAME 2 <b>{completed[1]!.score}</b></span>
              </div>
              <p>Both games count equally. Only each game's fourth guess is scored.</p>
              {match.canSend ? <GameResultActions onChallenge={() => void match.send("nba", "Wavelength", { board, rounds: completed.map(({ target, clues }) => ({ target, clues })) }, { score: averageScore(completed), rounds: completed } as { score: number; rounds: NbaWavelengthCompletedRound[] })} onReplay={() => reset(freshBoard(false, day))} onAllGames={() => navigate("/nba")} replayLabel="NEW LINEUP" status={match.status} /> : <div className="nba-wavelength-actions">
                <button type="button" className="primary-action" onClick={() => frozen ? navigate(match.route, { replace: true }) : reset(freshBoard(daily, day))}>
                  {daily ? "REPLAY TODAY" : "NEW LINEUP"}
                </button>
                <button type="button" className="find-secondary-action" onClick={() => navigate("/nba")}>
                  ALL NBA GAMES
                </button>
              </div>}
            </section>
          ) : null}
        </>
      ) : (
        <FootballWavelengthPresentation
          clues={round.clues}
          guesses={guesses}
          guess={guess}
          onGuessChange={value => setGuess(clampWavelength(value))}
          onLock={lockGuess}
          copy={presentationCopy}
        />
      )}
    </main>
  );
}
