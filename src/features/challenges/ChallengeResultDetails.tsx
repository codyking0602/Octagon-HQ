import { type HitTheNumberResultStatus } from "../play/hitTheNumberEngine";
import { NbaGmMatchReport } from "./NbaGmMatchReport";
import type { NbaGmChallengeRecap } from "../nba/nbaGmChallengeRecap";
import { getPlayFighter } from "../play/playFighterPool";
import { resultScore, type ChallengeJson, type PlayChallenge } from "./challengeModel";

interface NamedChoice {
  id: string;
  name: string;
}

interface HitNumberSelection {
  fighterId: string;
  name?: string;
  value: number;
}

function record(value: ChallengeJson): { [key: string]: ChallengeJson } | null {
  return value && !Array.isArray(value) && typeof value === "object" ? value : null;
}

function strings(value: ChallengeJson) {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function numbers(value: ChallengeJson) {
  return Array.isArray(value) ? value.filter((item): item is number => typeof item === "number" && Number.isFinite(item)) : [];
}

function namedChoices(value: ChallengeJson): NamedChoice[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const row = record(item);
    return row && typeof row.id === "string" && typeof row.name === "string"
      ? [{ id: row.id, name: row.name }]
      : [];
  });
}

function hitNumberSelections(value: ChallengeJson): HitNumberSelection[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const row = record(item);
    return row
      && typeof row.fighterId === "string"
      && typeof row.value === "number"
      && Number.isFinite(row.value)
      ? [{
        fighterId: row.fighterId,
        name: typeof row.name === "string" ? row.name : undefined,
        value: row.value,
      }]
      : [];
  });
}

function nameMap(value: ChallengeJson) {
  return new Map(namedChoices(value).map((item) => [item.id, item.name]));
}

function scoreVerdict(challenge: PlayChallenge, creatorName: string, responderName: string) {
  const creatorScore = resultScore(challenge.creatorResult);
  const responderScore = resultScore(challenge.responderResult);
  if (creatorScore === null || responderScore === null) return "Matchup complete";
  if (creatorScore === responderScore) return "Tie game";
  return creatorScore > responderScore ? `${creatorName} wins` : `${responderName} wins`;
}

function hitTheNumberOutcome(result: ChallengeJson) {
  const row = record(result);
  const status = row?.status;
  const distance = row?.distance;
  if (
    (status !== "perfect" && status !== "under" && status !== "bust")
    || typeof distance !== "number"
    || !Number.isFinite(distance)
    || distance < 0
  ) return null;
  return { status: status as HitTheNumberResultStatus, distance };
}

function hitTheNumberVerdict(challenge: PlayChallenge, creatorName: string, responderName: string) {
  const creator = hitTheNumberOutcome(challenge.creatorResult);
  const responder = hitTheNumberOutcome(challenge.responderResult);
  if (!creator || !responder) return "Matchup complete";

  const rank = { bust: 0, under: 1, perfect: 2 } as const;
  const creatorRank = rank[creator.status];
  const responderRank = rank[responder.status];
  if (creatorRank !== responderRank) {
    return creatorRank > responderRank ? `${creatorName} wins` : `${responderName} wins`;
  }
  if (creator.distance === responder.distance) return "Tie game";
  return creator.distance < responder.distance ? `${creatorName} wins` : `${responderName} wins`;
}

function higherLowerOutcome(result: ChallengeJson) {
  const row = record(result);
  const correct = typeof row?.correct === "number" && Number.isFinite(row.correct)
    ? row.correct
    : resultScore(result);
  const timeMs = typeof row?.timeMs === "number" && Number.isFinite(row.timeMs) && row.timeMs >= 0
    ? row.timeMs
    : null;
  if (correct === null) return null;
  return { correct, timeMs };
}

function higherLowerVerdict(challenge: PlayChallenge, creatorName: string, responderName: string) {
  const creator = higherLowerOutcome(challenge.creatorResult);
  const responder = higherLowerOutcome(challenge.responderResult);
  if (!creator || !responder) return "Matchup complete";
  if (creator.correct !== responder.correct) {
    return creator.correct > responder.correct ? `${creatorName} wins` : `${responderName} wins`;
  }
  if (creator.timeMs === null || responder.timeMs === null || creator.timeMs === responder.timeMs) return "Tie game";
  return creator.timeMs < responder.timeMs ? `${creatorName} wins on time` : `${responderName} wins on time`;
}

function higherLowerScoreLabel(result: ChallengeJson) {
  const outcome = higherLowerOutcome(result);
  if (!outcome) return "DONE";
  if (outcome.timeMs === null) return `${outcome.correct}/10`;
  const seconds = outcome.timeMs / 1000;
  const formattedTime = seconds < 60
    ? `${seconds.toFixed(1)}s`
    : `${Math.floor(seconds / 60)}:${(seconds % 60).toFixed(1).padStart(4, "0")}`;
  return `${outcome.correct}/10 · ${formattedTime}`;
}

function overlapCount(left: readonly string[], right: readonly string[]) {
  const rightSet = new Set(right);
  return left.filter((value) => rightSet.has(value)).length;
}

function keepCutLineup(challenge: PlayChallenge) {
  const setup = record(challenge.setup);
  const legacy = namedChoices(setup?.lineup ?? null);
  const legacyNames = new Map(legacy.map((fighter) => [fighter.id, fighter.name]));
  const lineupIds = strings(setup?.lineupIds ?? null);
  return lineupIds.length > 0
    ? lineupIds.map((id) => ({ id, name: getPlayFighter(id)?.name ?? legacyNames.get(id) ?? id }))
    : legacy;
}

function keepCutDecisions(result: ChallengeJson, lineupIds: readonly string[]) {
  const row = record(result);
  const legacyDecisions = strings(row?.decisions ?? null);
  if (legacyDecisions.length === lineupIds.length) return legacyDecisions;
  const keptIds = new Set(strings(row?.keptIds ?? null));
  return lineupIds.map((id) => keptIds.has(id) ? "keep" : "cut");
}

export function challengeResultVerdict(
  challenge: PlayChallenge,
  creatorName: string,
  responderName: string,
) {
  const creator = record(challenge.creatorResult);
  const responder = record(challenge.responderResult);

  if (challenge.gameId === "blind-rank") {
    const creatorPlacements = strings(creator?.placements ?? null);
    const responderPlacements = strings(responder?.placements ?? null);
    const exactSlots = creatorPlacements.filter((fighterId, index) => responderPlacements[index] === fighterId).length;
    return `${exactSlots} of 5 slots matched`;
  }

  if (challenge.gameId === "keep-cut") {
    if (resultScore(challenge.creatorResult) !== null && resultScore(challenge.responderResult) !== null) {
      return scoreVerdict(challenge, creatorName, responderName);
    }
    const lineupIds = keepCutLineup(challenge).map((fighter) => fighter.id);
    const creatorDecisions = keepCutDecisions(challenge.creatorResult, lineupIds);
    const responderDecisions = keepCutDecisions(challenge.responderResult, lineupIds);
    const matches = creatorDecisions.filter((choice, index) => responderDecisions[index] === choice).length;
    return `${matches} of 8 calls matched`;
  }

  if (challenge.gameId === "better-than") {
    const creatorIds = namedChoices(creator?.selections ?? null).map((item) => item.id);
    const responderIds = namedChoices(responder?.selections ?? null).map((item) => item.id);
    return `${overlapCount(creatorIds, responderIds)} shared names`;
  }

  if (challenge.gameId === "hit-the-number") {
    return hitTheNumberVerdict(challenge, creatorName, responderName);
  }

  if (challenge.gameId === "higher-lower") {
    return higherLowerVerdict(challenge, creatorName, responderName);
  }

  return scoreVerdict(challenge, creatorName, responderName);
}

export function challengeResultScoreLabel(challenge: PlayChallenge, result: ChallengeJson) {
  const row = record(result);
  const score = resultScore(result);
  if (challenge.gameId === "wavelength") return score === null ? "DONE" : String(score);
  if (challenge.gameId === "blind-resume") {
    if (score === null) return "DONE";
    const resultRecord = record(row?.record ?? null);
    const wins = typeof resultRecord?.wins === "number" ? resultRecord.wins : null;
    const losses = typeof resultRecord?.losses === "number" ? resultRecord.losses : null;
    if (wins !== null && losses !== null) return `${score}/100 · ${wins}-${losses}`;
    if (challenge.gameVersion !== "blind-resume-v3") return `${score}/5`;
    return `${score}/100`;
  }
  if (challenge.gameId === "find-leader") return score === null ? "DONE" : `${score}/10`;
  if (challenge.gameId === "blind-rank") return `${strings(row?.placements ?? null).length}/5`;
  if (challenge.gameId === "keep-cut") return score === null ? `${strings(row?.decisions ?? null).length}/8` : `${score}/100`;
  if (challenge.gameId === "better-than") {
    const count = typeof row?.claimCount === "number" ? row.claimCount : namedChoices(row?.selections ?? null).length;
    return `${count} NAMES`;
  }
  if (challenge.gameId === "hit-the-number") {
    const total = typeof row?.total === "number" && Number.isFinite(row.total) ? row.total : null;
    return total === null ? (score === null ? "DONE" : `${score}/100`) : String(total);
  }
  if (challenge.gameId === "higher-lower") return higherLowerScoreLabel(result);
  if (["who-am-i", "millionaire", "average-fan", "sports-feud", "bar-trivia"].includes(challenge.gameId)) return score === null ? "DONE" : `${score}/100`;
  if (challenge.gameId === "gm-football" || challenge.gameId === "gm-nba") return score === null ? "DONE" : score.toFixed(1);
  return "DONE";
}

function FindLeaderDetails({ challenge, creatorName, responderName }: DetailProps) {
  const setup = record(challenge.setup);
  const board = record(setup?.board ?? null);
  const candidates = namedChoices(board?.candidates ?? null);
  const names = new Map(candidates.map((fighter) => [fighter.id, fighter.name]));
  const leaderId = typeof board?.leaderId === "string" ? board.leaderId : "";

  function Path({ label, name, result }: { label: string; name: string; result: ChallengeJson }) {
    const row = record(result);
    const eliminated = strings(row?.eliminated ?? null);
    const fatalId = typeof row?.fatalId === "string" ? row.fatalId : null;
    return (
      <article className="challenge-detail-card">
        <header><span><small>{label}</small><strong>{name}</strong></span><b>{challengeResultScoreLabel(challenge, result)}</b></header>
        <div className="challenge-detail-label">ELIMINATION ORDER</div>
        <ol className="challenge-choice-list">
          {eliminated.map((fighterId, index) => (
            <li className={fighterId === fatalId ? "is-fatal" : ""} key={`${fighterId}-${index}`}>
              <span>{index + 1}</span><strong>{names.get(fighterId) ?? fighterId}</strong><em>{fighterId === fatalId ? "LEADER" : "SAFE"}</em>
            </li>
          ))}
        </ol>
        <p>{row?.perfect === true
          ? `Left ${names.get(leaderId) ?? "the leader"} standing.`
          : fatalId
            ? `Run ended on ${names.get(fatalId) ?? fatalId}.`
            : "Detailed history unavailable."}</p>
      </article>
    );
  }

  return challenge.responderResult ? (
    <div className="challenge-detail-columns">
      <Path label="SENDER PATH" name={creatorName} result={challenge.creatorResult} />
      <Path label="RESPONDER PATH" name={responderName} result={challenge.responderResult} />
    </div>
  ) : null;
}

function WavelengthDetails({ challenge, creatorName, responderName }: DetailProps) {
  const setup = record(challenge.setup);
  const target = typeof setup?.target === "number" ? setup.target : null;

  function Path({ label, name, result }: { label: string; name: string; result: ChallengeJson }) {
    const row = record(result);
    const guesses = numbers(row?.guesses ?? null);
    const rounds = Array.isArray(row?.rounds) ? row.rounds : [];
    if (rounds.length) return <article className="challenge-detail-card"><header><span><small>{label}</small><strong>{name}</strong></span><b>{challengeResultScoreLabel(challenge, result)}</b></header>{rounds.map((entry, index) => { const game = record(entry); const path = numbers(game?.guesses ?? null); return <section key={index}><p>GAME {index + 1} · {String(game?.score ?? "—")}/100 · target {String(game?.target ?? "—")}</p><div className="challenge-number-path" aria-label={`${name} game ${index + 1} guess path`}>{path.map((guess, step) => <span key={step}><small>G{step + 1}</small><strong>{guess}</strong></span>)}</div></section>; })}</article>;
    return (
      <article className="challenge-detail-card">
        <header><span><small>{label}</small><strong>{name}</strong></span><b>{challengeResultScoreLabel(challenge, result)}</b></header>
        <div className="challenge-number-path" aria-label={`${name} guess path`}>
          {guesses.map((guess, index) => <span key={`${guess}-${index}`}><small>G{index + 1}</small><strong>{guess}</strong></span>)}
        </div>
        <p>Final guess {guesses.at(-1) ?? "—"}{target === null ? "" : ` · target ${target}`}.</p>
      </article>
    );
  }

  return challenge.responderResult ? (
    <div className="challenge-detail-columns">
      <Path label="SENDER PATH" name={creatorName} result={challenge.creatorResult} />
      <Path label="RESPONDER PATH" name={responderName} result={challenge.responderResult} />
    </div>
  ) : null;
}

function BlindResumeDetails({ challenge, creatorName, responderName }: DetailProps) {
  const setup = record(challenge.setup);
  const rounds = Array.isArray(setup?.rounds) ? setup.rounds : [];
  const creator = record(challenge.creatorResult);
  const responder = record(challenge.responderResult);
  const creatorPicks = Array.isArray(creator?.picks) ? creator.picks : [];
  const responderPicks = Array.isArray(responder?.picks) ? responder.picks : [];

  return (
    <div className="challenge-round-comparison">
      <header><span>ROUND</span><strong>{creatorName}</strong><strong>{responderName}</strong><em>MODEL</em></header>
      {rounds.map((item, index) => {
        const round = record(item);
        const fighterA = record(round?.fighterA ?? null);
        const fighterB = record(round?.fighterB ?? null);
        const names = new Map([
          [typeof fighterA?.id === "string" ? fighterA.id : "a", typeof fighterA?.name === "string" ? fighterA.name : "Fighter A"],
          [typeof fighterB?.id === "string" ? fighterB.id : "b", typeof fighterB?.name === "string" ? fighterB.name : "Fighter B"],
        ]);
        const creatorPick = record(creatorPicks[index] ?? null);
        const responderPick = record(responderPicks[index] ?? null);
        const winnerId = typeof round?.winnerId === "string" ? round.winnerId : "";
        return (
          <div key={`round-${index}`}>
            <span>R{index + 1}</span>
            <strong>{names.get(typeof creatorPick?.pickedId === "string" ? creatorPick.pickedId : "") ?? "—"}</strong>
            <strong>{names.get(typeof responderPick?.pickedId === "string" ? responderPick.pickedId : "") ?? "—"}</strong>
            <em>{names.get(winnerId) ?? "—"}</em>
          </div>
        );
      })}
    </div>
  );
}

function BlindRankDetails({ challenge, creatorName, responderName }: DetailProps) {
  const setup = record(challenge.setup);
  const names = nameMap(setup?.lineup ?? null);
  const creator = record(challenge.creatorResult);
  const responder = record(challenge.responderResult);
  const creatorPlacements = strings(creator?.placements ?? null);
  const responderPlacements = strings(responder?.placements ?? null);

  return (
    <div className="challenge-ranking-comparison">
      <header><span>RANK</span><strong>{creatorName}</strong><strong>{responderName}</strong></header>
      {[0, 1, 2, 3, 4].map((index) => (
        <div className={creatorPlacements[index] === responderPlacements[index] ? "is-match" : ""} key={index}>
          <span>#{index + 1}</span>
          <strong>{names.get(creatorPlacements[index] ?? "") ?? "—"}</strong>
          <strong>{names.get(responderPlacements[index] ?? "") ?? "—"}</strong>
        </div>
      ))}
    </div>
  );
}

function KeepCutDetails({ challenge, creatorName, responderName }: DetailProps) {
  const lineup = keepCutLineup(challenge);
  const lineupIds = lineup.map((fighter) => fighter.id);
  const creatorDecisions = keepCutDecisions(challenge.creatorResult, lineupIds);
  const responderDecisions = keepCutDecisions(challenge.responderResult, lineupIds);

  return (
    <div className="challenge-call-comparison">
      <header><span>FIGHTER</span><strong>{creatorName}</strong><strong>{responderName}</strong></header>
      {lineup.map((fighter, index) => (
        <div className={creatorDecisions[index] === responderDecisions[index] ? "is-match" : ""} key={fighter.id}>
          <span>{fighter.name}</span>
          <strong className={`is-${creatorDecisions[index] ?? "none"}`}>{creatorDecisions[index]?.toUpperCase() ?? "—"}</strong>
          <strong className={`is-${responderDecisions[index] ?? "none"}`}>{responderDecisions[index]?.toUpperCase() ?? "—"}</strong>
        </div>
      ))}
    </div>
  );
}

function BetterThanDetails({ challenge, creatorName, responderName }: DetailProps) {
  const creator = record(challenge.creatorResult);
  const responder = record(challenge.responderResult);
  const creatorList = namedChoices(creator?.selections ?? null);
  const responderList = namedChoices(responder?.selections ?? null);
  const creatorIds = new Set(creatorList.map((fighter) => fighter.id));
  const responderIds = new Set(responderList.map((fighter) => fighter.id));
  const shared = creatorList.filter((fighter) => responderIds.has(fighter.id));
  const creatorOnly = creatorList.filter((fighter) => !responderIds.has(fighter.id));
  const responderOnly = responderList.filter((fighter) => !creatorIds.has(fighter.id));

  function List({ title, rows }: { title: string; rows: NamedChoice[] }) {
    return <section className="challenge-name-list"><header><span>{title}</span><strong>{rows.length}</strong></header>{rows.map((fighter) => <div key={fighter.id}>{fighter.name}</div>)}</section>;
  }

  return (
    <div className="challenge-better-than-comparison">
      <List title="SHARED NAMES" rows={shared} />
      <div className="challenge-detail-columns">
        <List title={`${creatorName.toUpperCase()} ONLY`} rows={creatorOnly} />
        <List title={`${responderName.toUpperCase()} ONLY`} rows={responderOnly} />
      </div>
    </div>
  );
}

function HitTheNumberDetails({ challenge, creatorName, responderName }: DetailProps) {
  const outerSetup = record(challenge.setup);
  const setup = record(outerSetup?.publicSetup ?? null) ?? outerSetup;
  const target = typeof setup?.target === "number" && Number.isFinite(setup.target) ? setup.target : null;
  const pickCount = typeof setup?.pickCount === "number" && Number.isFinite(setup.pickCount) ? setup.pickCount : null;
  const statLabel = challenge.summary.split(" · ")[0]?.trim() || "UFC stat";

  function Path({ label, name, result }: { label: string; name: string; result: ChallengeJson }) {
    const row = record(result);
    const total = typeof row?.total === "number" && Number.isFinite(row.total) ? row.total : null;
    const outcome = hitTheNumberOutcome(result);
    const distance = outcome?.distance ?? null;
    const score = resultScore(result);
    const status = outcome?.status ?? "";
    const selections = hitNumberSelections(row?.selections ?? null);
    const resultLine = status === "perfect"
      ? "EXACT HIT"
      : status === "bust"
        ? `BUST${distance === null ? "" : ` · ${distance} OVER`}`
        : distance === null
          ? "FINAL"
          : `${distance} AWAY`;

    return (
      <article className="challenge-detail-card">
        <header>
          <span><small>{label}</small><strong>{name}</strong></span>
          <b>{total ?? "—"}</b>
        </header>
        <div className="challenge-detail-label">PICKS · {statLabel.toUpperCase()}</div>
        <ol className="challenge-choice-list" aria-label={`${name} picks`}>
          {selections.map((selection, index) => (
            <li key={`${selection.fighterId}-${index}`}>
              <span>{index + 1}</span>
              <strong>{selection.name ?? getPlayFighter(selection.fighterId)?.name ?? selection.fighterId}</strong>
              <em>{selection.value}</em>
            </li>
          ))}
        </ol>
        <p>{resultLine}{score === null ? "" : ` · GAME SCORE ${score}/100`}</p>
      </article>
    );
  }

  return challenge.responderResult ? (
    <div className="challenge-better-than-comparison">
      <section className="challenge-game-banner" aria-label="Hit the Number target">
        <span>TARGET</span>
        <strong>{target ?? "—"}</strong>
        <small>{statLabel.toUpperCase()}{pickCount === null ? "" : ` · PICK ${pickCount}`} · CLOSEST WITHOUT GOING OVER</small>
      </section>
      <div className="challenge-detail-columns">
        <Path label="SENDER" name={creatorName} result={challenge.creatorResult} />
        <Path label="RESPONDER" name={responderName} result={challenge.responderResult} />
      </div>
    </div>
  ) : null;
}

function WhoAmIDetails({ challenge, creatorName, responderName }: DetailProps) {
  const setup = record(challenge.setup);
  const round = record(setup?.round ?? null);
  const hiddenSubject = record(round?.hiddenSubject ?? null);
  const answer = typeof hiddenSubject?.name === "string" ? hiddenSubject.name : "Who Am I answer";

  function Path({ label, name, result }: { label: string; name: string; result: ChallengeJson }) {
    const row = record(result);
    const outcome = typeof row?.outcomeLabel === "string" ? row.outcomeLabel : "COMPLETE";
    const cluesUsed = typeof row?.cluesUsed === "number" ? row.cluesUsed : null;
    const naturalMisses = typeof row?.naturalMisses === "number" ? row.naturalMisses : null;
    const rescueMisses = typeof row?.rescueMisses === "number" ? row.rescueMisses : null;
    return (
      <article className="challenge-detail-card">
        <header>
          <span><small>{label}</small><strong>{name}</strong></span>
          <b>{challengeResultScoreLabel(challenge, result)}</b>
        </header>
        <div className="challenge-detail-label">{outcome}</div>
        <p>
          {cluesUsed === null ? "Round complete" : `${cluesUsed} clues used`}
          {naturalMisses === null ? "" : ` · ${naturalMisses} natural miss${naturalMisses === 1 ? "" : "es"}`}
          {rescueMisses ? ` · ${rescueMisses} recovery miss${rescueMisses === 1 ? "" : "es"}` : ""}
        </p>
      </article>
    );
  }

  return challenge.responderResult ? (
    <div className="challenge-better-than-comparison">
      <section className="challenge-game-banner" aria-label="Who Am I answer">
        <span>ANSWER</span>
        <strong>{answer}</strong>
        <small>Both players received the same hidden identity and clue progression.</small>
      </section>
      <div className="challenge-detail-columns">
        <Path label="SENDER" name={creatorName} result={challenge.creatorResult} />
        <Path label="RESPONDER" name={responderName} result={challenge.responderResult} />
      </div>
    </div>
  ) : null;
}

function HigherLowerDetails({ challenge, creatorName, responderName }: DetailProps) {
  const setup = record(challenge.setup);
  const board = record(setup?.board ?? null);
  const questions = Array.isArray(board?.questions) ? board.questions : [];
  const creator = record(challenge.creatorResult);
  const responder = record(challenge.responderResult);
  const creatorAnswers = Array.isArray(creator?.answers) ? creator.answers : [];
  const responderAnswers = Array.isArray(responder?.answers) ? responder.answers : [];

  const answerChoice = (answers: ChallengeJson[], index: number) => {
    const row = record(answers[index] ?? null);
    return typeof row?.choice === "string" ? row.choice.toUpperCase() : "—";
  };

  return challenge.responderResult ? (
    <div className="challenge-better-than-comparison">
      <section className="challenge-game-banner" aria-label="Higher or Lower challenge rules">
        <span>FINAL</span>
        <strong>{challengeResultVerdict(challenge, creatorName, responderName)}</strong>
        <small>Accuracy first. Completion time only breaks an accuracy tie.</small>
      </section>
      <div className="challenge-round-comparison">
        <header><span>Q</span><strong>{creatorName}</strong><strong>{responderName}</strong><em>ANSWER</em></header>
        {questions.map((item, index) => {
          const question = record(item);
          const hidden = record(question?.hidden ?? null);
          const name = typeof hidden?.name === "string" ? hidden.name : `Question ${index + 1}`;
          const answer = typeof question?.answer === "string" ? question.answer.toUpperCase() : "—";
          return (
            <div key={typeof question?.id === "string" ? question.id : `higher-lower-${index}`}>
              <span title={name}>Q{index + 1}</span>
              <strong>{answerChoice(creatorAnswers, index)}</strong>
              <strong>{answerChoice(responderAnswers, index)}</strong>
              <em>{answer}</em>
            </div>
          );
        })}
      </div>
    </div>
  ) : null;
}

function FootballGmDetails({ challenge, creatorName, responderName }: DetailProps) {
  const creator = record(challenge.creatorResult);
  const responder = record(challenge.responderResult);
  const creatorSeasons = Array.isArray(creator?.seasons) ? creator.seasons : [];
  const responderSeasons = Array.isArray(responder?.seasons) ? responder.seasons : [];

  const seasonValue = (rows: ChallengeJson[], index: number, key: "teamGrade" | "finish") => {
    const row = record(rows[index] ?? null);
    const value = row?.[key];
    if (key === "teamGrade" && typeof value === "number" && Number.isFinite(value)) return value.toFixed(1);
    return typeof value === "string" ? value : "—";
  };

  return (
    <div className="challenge-better-than-comparison">
      <section className="challenge-game-banner" aria-label="The GM challenge result">
        <span>3-YEAR GM SCORE</span>
        <strong>{challengeResultVerdict(challenge, creatorName, responderName)}</strong>
        <small>Three team grades plus average postseason bonus decide the matchup.</small>
      </section>
      <div className="challenge-round-comparison">
        <header><span>YEAR</span><strong>{creatorName}</strong><strong>{responderName}</strong><em>FINISH</em></header>
        {[0, 1, 2].map((index) => (
          <div key={index}>
            <span>Y{index + 1}</span>
            <strong>{seasonValue(creatorSeasons, index, "teamGrade")}</strong>
            <strong>{seasonValue(responderSeasons, index, "teamGrade")}</strong>
            <em>
              {seasonValue(creatorSeasons, index, "finish")}
              {" / "}
              {seasonValue(responderSeasons, index, "finish")}
            </em>
          </div>
        ))}
      </div>
    </div>
  );
}

function NbaGmDetails({
  challenge, creatorName, responderName, nbaGmRecap, nbaGmLoading, nbaGmError,
}: DetailProps) {
  if (nbaGmRecap) return <NbaGmMatchReport report={nbaGmRecap}
    creatorName={creatorName} responderName={responderName} />;

  if (nbaGmLoading) return <p className="nba-gm-match__loading" role="status">
    Loading the complete franchise results…
  </p>;

  const creator = record(challenge.creatorResult);
  const responder = record(challenge.responderResult);
  const creatorSeasons = Array.isArray(creator?.seasons) ? creator.seasons : [];
  const responderSeasons = Array.isArray(responder?.seasons) ? responder.seasons : [];
  const season = (rows: ChallengeJson[], index: number) => record(rows[index] ?? null);
  const recap = (row: ReturnType<typeof record>) => {
    const grade = typeof row?.overall === "number" ? row.overall : "—";
    const recordLine = typeof row?.wins === "number" && typeof row?.losses === "number"
      ? `${row.wins}–${row.losses}` : "—";
    return `${grade} OVR · ${recordLine}`;
  };
  return <section className="nba-gm-match__fallback" aria-label="NBA GM summary">
    <p role="status">{nbaGmError || "Full franchise details are not available for this result."}</p>
    <div className="challenge-round-comparison">
      <header><span>YEAR</span><strong>{creatorName}</strong><strong>{responderName}</strong><em>FINISH</em></header>
      {[0, 1, 2].map(index => {
        const mine = season(creatorSeasons, index), theirs = season(responderSeasons, index);
        return <div key={index}>
          <span>Y{index + 1}</span>
          <strong>{recap(mine)}</strong><strong>{recap(theirs)}</strong>
          <em>{typeof mine?.finish === "string" ? mine.finish : "—"} / {typeof theirs?.finish === "string" ? theirs.finish : "—"}</em>
        </div>;
      })}
    </div>
  </section>;
}

interface DetailProps {
  challenge: PlayChallenge;
  creatorName: string;
  responderName: string;
  nbaGmRecap?: NbaGmChallengeRecap | null;
  nbaGmLoading?: boolean;
  nbaGmError?: string;
}

function TriviaChallengeDetails({ challenge, creatorName, responderName }: DetailProps) {
  const setup = record(challenge.setup);
  const game = challenge.gameId;
  function Path({ name, result }: { name: string; result: ChallengeJson }) {
    const row = record(result);
    const stats = game === "millionaire" ? [["Questions correct", row?.completedQuestions], ["Final money", row?.finalMoney], ["Lifelines used", row?.lifelinesUsed]] : game === "average-fan" ? [["Board clears", row?.boardClears], ["Saves", row?.saves], ["Final outcome", row?.finalOutcome]] : game === "sports-feud" ? [["Main boards", row?.main], ["Fast Money", row?.fastMoney]] : [["Correct", row?.correctCount], ["Best streak", row?.bestStreak], ["Last Call wager", row?.wager]];
    const answers = game === "average-fan" ? row?.resolved : game === "sports-feud" ? row?.fastMoneyResults : game === "millionaire" ? row?.actionHistory : row?.answers;
    const questions = Array.isArray(setup?.run) ? setup.run : [];
    return <article className="challenge-detail-card"><header><strong>{name}</strong><b>{challengeResultScoreLabel(challenge, result)}</b></header>{stats.map(([label, value]) => <p key={String(label)}>{String(label)}: {typeof value === "number" || typeof value === "string" ? String(value) : "—"}</p>)}{Array.isArray(answers) ? <details><summary>Answer history</summary>{answers.map((item, index) => { const a = record(item); const q = record(questions.find(entry => record(entry)?.id === a?.questionId) ?? null); const label = a?.prompt ?? q?.prompt ?? (game === "millionaire" ? a?.type : `Answer ${index + 1}`); const choice = a?.playerAnswer ?? a?.choice ?? a?.submittedText ?? a?.choiceId ?? a?.lifeline; return <p key={index}>{typeof label === "string" ? label : `Answer ${index + 1}`}{typeof choice === "string" ? ` · ${choice}` : ""}{typeof a?.correct === "boolean" ? (a.correct ? " ✓" : " ✕") : typeof a?.points === "number" ? ` · ${a.points} pts` : ""}</p>; })}</details> : null}</article>;
  }
  return <div className="challenge-detail-columns"><Path name={creatorName} result={challenge.creatorResult} /><Path name={responderName} result={challenge.responderResult} /></div>;
}

export function ChallengeResultDetails(props: DetailProps) {
  if (!props.challenge.responderResult) return null;
  if (props.challenge.gameId === "find-leader") return <FindLeaderDetails {...props} />;
  if (props.challenge.gameId === "wavelength") return <WavelengthDetails {...props} />;
  if (props.challenge.gameId === "blind-resume") return <BlindResumeDetails {...props} />;
  if (props.challenge.gameId === "blind-rank") return <BlindRankDetails {...props} />;
  if (props.challenge.gameId === "keep-cut") return <KeepCutDetails {...props} />;
  if (props.challenge.gameId === "better-than") return <BetterThanDetails {...props} />;
  if (props.challenge.gameId === "hit-the-number") return <HitTheNumberDetails {...props} />;
  if (props.challenge.gameId === "higher-lower") return <HigherLowerDetails {...props} />;
  if (props.challenge.gameId === "who-am-i") return <WhoAmIDetails {...props} />;
  if (props.challenge.gameId === "gm-football") return <FootballGmDetails {...props} />;
  if (props.challenge.gameId === "gm-nba") return <NbaGmDetails {...props} />;
  if (["millionaire", "average-fan", "sports-feud", "bar-trivia"].includes(props.challenge.gameId)) return <TriviaChallengeDetails {...props} />;
  return null;
}
