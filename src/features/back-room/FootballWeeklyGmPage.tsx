import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { MemberMiniAvatar } from "../members/MemberMiniAvatar";
import { canViewWeeklyGmScenario, canViewWeeklyGmTotal, canViewWeeklyGmStandingResult } from "./footballWeeklyGmVisibility";
import { useIdentity } from "../identity/IdentityProvider";
import { isFootballWeeklyBuildQbPreviewOwner } from "../play/footballWeeklyBuildQbPreviewAccess";
import FootballGmModePage from "./FootballGmModePage";
import { FootballGmFranchiseReport } from "./FootballGmFranchiseReport";
import { createFootballWeeklyGmRepository, type WeeklyGmResult, type WeeklyGmScenario, type WeeklyGmState } from "./footballWeeklyGmRepository";
import type { PersistedRun } from "./FootballGmModePage";
import { footballGmMoney, footballGmPlayerById } from "./footballGmEngine";
import { OCT27_WEEKLY_GM_START, oct27WeeklyGmCandidates, oct27WeeklyGmAllows, oct27WeeklyGmScouting } from "./footballWeeklyGmOct27";
import { footballGmRepriceLabel } from "./footballGmScouting";
import "../../styles/football-gm-mode.css";
import "../../styles/football-weekly-gm.css";

function formatWeek(week: string) {
  const date = new Date(week + "T12:00:00Z");
  const end = week >= "2026-12-01" ? new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0, 12)) : new Date(date.getTime() + 6 * 86400000);
  const format = (value: Date) => value.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  return format(date) + "–" + format(end);
}

const OCT13_SCENARIOS: { id: WeeklyGmScenario; title: string; quarterback: string; development: string }[] = [
  { id: "elite", title: "ELITE FRANCHISE", quarterback: "Josh Allen", development: "Steady development" },
  { id: "young", title: "YOUNG FRANCHISE", quarterback: "Jaxson Dart", development: "Guaranteed breakout" },
];

const OCT20_SCENARIOS: typeof OCT13_SCENARIOS = [
  { id: "elite", title: "VETERAN CHALLENGE", quarterback: "Dak Prescott", development: "Guaranteed 92 → 89 OVR · regression" },
  { id: "young", title: "RISING FRANCHISE", quarterback: "Michael Penix Jr.", development: "Guaranteed 78 → 83 OVR · progression" },
];

const OCT27_SCENARIOS: typeof OCT13_SCENARIOS = [
  { id: "elite", title: "CHOOSE YOUR RECEIVER", quarterback: "WR Run", development: "Pick your starting receiver." },
  { id: "young", title: "CHOOSE YOUR RUNNING BACK", quarterback: "RB Run", development: "Pick your starting running back." },
];

const NOV03_STANDARD_SCENARIOS: typeof OCT13_SCENARIOS = [
  { id: "elite", title: "FRANCHISE 1", quarterback: "THE GM", development: "Build your seven-player core with the standard NFL wheel." },
  { id: "young", title: "FRANCHISE 2", quarterback: "THE GM", development: "Build a second independent seven-player core." },
];

function scenariosForWeek(weekStart: string, preview: boolean) {
  if (!preview && weekStart >= "2026-11-03") return NOV03_STANDARD_SCENARIOS;
  if (!preview && weekStart === OCT27_WEEKLY_GM_START) return OCT27_SCENARIOS;
  if (!preview && weekStart === "2026-10-20") return OCT20_SCENARIOS;
  return OCT13_SCENARIOS;
}

export default function FootballWeeklyGmPage({ preview = false }: { preview?: boolean } = {}) {
  const identity = useIdentity();
  const location = useLocation();
  const isOwner = isFootballWeeklyBuildQbPreviewOwner(identity.profile);
  const repository = useMemo(() => createFootballWeeklyGmRepository(preview), [preview]);
  const [state, setState] = useState<WeeklyGmState | null>(null);
  const [playing, setPlaying] = useState<WeeklyGmScenario | null>(null);
  const [choosing, setChoosing] = useState<WeeklyGmScenario | null>(null);
  const [selectedOpeningId, setSelectedOpeningId] = useState<string | null>(null);
  const [detail, setDetail] = useState<WeeklyGmResult | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (state && location.hash === "#monthly-standings") document.getElementById("monthly-standings")?.scrollIntoView({ block: "start" }); }, [state, location.hash]);

  useEffect(() => {
    if (detail) document.getElementById("weekly-gm-result")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [detail]);
  useEffect(() => {
    if (choosing) document.getElementById("weekly-gm-choose-player")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [choosing]);

  async function refresh() {
    if (!repository) throw new Error("Sign in to play the Monthly GM Challenge.");
    setState(await repository.load());
  }
  useEffect(() => {
    let active = true;
    if (!identity.ready || (preview && !isOwner)) return;
    if (!repository) {
      setError("Sign in to play the Monthly GM Challenge.");
      return;
    }
    void repository.load().then((next) => {
      if (active) setState(next);
    }).catch((failure: unknown) => {
      if (active) setError(failure instanceof Error ? failure.message : "Weekly GM could not load.");
    });
    return () => { active = false; };
  }, [repository, identity.ready, preview, isOwner]);

  async function open(scenario: WeeklyGmScenario) {
    if (!repository || !state || busy) return;
    if (state.status !== "active") return;
    if (!state.attempts[scenario] && !preview && state.week_start === OCT27_WEEKLY_GM_START) {
      setChoosing(scenario);
      setSelectedOpeningId(null);
      return;
    }
    setError("");
    setBusy(true);
    try {
      const attempt = state.attempts[scenario] ?? await repository.start(scenario);
      setState((current) => current ? { ...current, attempts: { ...current.attempts, [scenario]: attempt } } : current);
      setPlaying(scenario);
      setDetail(null);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Unable to begin the franchise.");
    } finally {
      setBusy(false);
    }
  }

  async function confirmOpening() {
    if (!repository || !state || !choosing || !selectedOpeningId || busy
      || state.status !== "active" || state.week_start !== OCT27_WEEKLY_GM_START
      || !oct27WeeklyGmAllows(choosing, selectedOpeningId)) return;
    setBusy(true);
    setError("");
    try {
      const attempt = await repository.start(choosing, selectedOpeningId);
      setState((current) => current ? { ...current, attempts: { ...current.attempts, [choosing]: attempt } } : current);
      setPlaying(choosing);
      setChoosing(null);
      setSelectedOpeningId(null);
      setDetail(null);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Unable to confirm franchise selection.");
    } finally {
      setBusy(false);
    }
  }

  async function inspect(scenario: WeeklyGmScenario, profileId: string | null = null) {
    if (!repository || (profileId && !canViewWeeklyGmScenario(state?.attempts ?? {}, scenario, preview))) return;
    setError("");
    try {
      setDetail(await repository.result(profileId, scenario));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "That result is not available.");
    }
  }

  if (preview && !identity.ready) return <div className="page football-gm-page"><section className="surface-card">Loading owner GM preview…</section></div>;
  if (preview && !isOwner) return <div className="page football-gm-page"><section className="surface-card"><h1>OWNER-ONLY PLAYTEST</h1><p>This production test is reserved for the Octagon HQ owner.</p><Link to="/football/weekly-gm">Monthly GM Challenge</Link></section></div>;

  const isOct27Week = !preview && state?.week_start === OCT27_WEEKLY_GM_START;
  const isStandardWeek = !preview && Boolean(state?.week_start && state.week_start >= "2026-11-03");
  const scenarios = scenariosForWeek(state?.week_start ?? "2026-10-13", preview);
  const attempt = playing ? state?.attempts[playing] : null;
  if (playing && state && attempt && state.status === "active") {
    return (
      <>
        <div className="page football-gm-page">
          <section className="surface-card" style={{ padding: 16, marginBottom: 12 }}>
            <button type="button" onClick={() => { setPlaying(null); void refresh().catch(() => {}); }}>← MONTHLY CHALLENGE</button>
            <h2>{(isStandardWeek ? "THE GM" : isOct27Week ? footballGmPlayerById(attempt.starting_player_id ?? "")?.name : scenarios.find((scenario) => scenario.id === playing)?.quarterback)?.toUpperCase()} · {preview ? "LIVE OWNER TEST" : "OFFICIAL RUN"}</h2>
            <p>{preview ? "Real production gameplay, scoring, saves, and result screens. Test attempts stay outside the official standings." : `One official attempt · ${isStandardWeek ? "Seven" : "Six"} random wheel spins · Normal player-specific development over three seasons.`}</p>
            {error ? <p role="alert">{error}</p> : null}
          </section>
        </div>
        <FootballGmModePage
          key={playing + ":" + attempt.seed}
          weeklyRun={{
            scenario: playing,
            seed: attempt.seed,
            savedState: attempt.state,
            startingPlayerId: isOct27Week ? attempt.starting_player_id : null,
            // Keep the already-started October 13 championship on its original rules.
            legacyFreeAgency: state.week_start < "2026-10-20",
            onBack: () => { setPlaying(null); void refresh().catch(() => {}); },
            save: async (run: PersistedRun, score: number | null) => {
              if (!repository) throw new Error("Weekly GM is not connected.");
              await repository.save(playing, attempt.seed, run, score);
              if (score !== null) {
                void refresh().catch((failure: unknown) =>
                  setError(failure instanceof Error ? failure.message : "Standings could not refresh."));
              }
            },
          }}
        />
      </>
    );
  }

  if (!state) return (
    <div className="page football-gm-page"><section className="surface-card">
      <h1>MONTHLY NFL GM</h1><p>{error || "Loading monthly challenge…"}</p>
      {error ? <button type="button" onClick={() => void refresh().catch((failure: unknown) => setError(String(failure)))}>RETRY</button> : null}
    </section></div>
  );

  const myTotal = (state.attempts.elite?.score ?? 0) + (state.attempts.young?.score ?? 0);
  return (
    <div className="page football-gm-page football-weekly-gm">
          <section className="surface-card football-weekly-gm__intro">
            <Link to={preview ? "/football/weekly-gm" : "/football"}>← {preview ? "OFFICIAL GM CHALLENGE" : "FOOTBALL PLAY"}</Link>
            <p className="eyebrow">{preview ? "OWNER PLAYTEST" : "MONTHLY FEATURED"}</p>
            <h1>{preview ? "TEST MONTHLY GM" : "NFL GM CHALLENGE"}</h1>
            <p className="football-weekly-gm__summary">{formatWeek(state.week_start)} · $150M cap · {isStandardWeek ? "Seven" : "Six"} spins each</p>
            <p className="football-weekly-gm__progress">
              <strong>{myTotal.toFixed(1)} / 200</strong>
              <span>{Number(state.attempts.elite?.completed ?? false) + Number(state.attempts.young?.completed ?? false)} of 2 completed</span>
            </p>
            <small>{preview ? "Owner test entries stay separate" :
              state.status === "closed" ? "Challenge closed · Your results" :
              state.status === "upcoming" ? "Challenge opens soon" :
              `Closes ${new Date(state.closes_at).toLocaleString("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })} Central`}</small>
            {preview ? <button type="button" disabled={busy} onClick={() => {
              if (!window.confirm("Reset both owner test franchises? Official Weekly GM is unaffected.")) return;
              setBusy(true);
              void repository?.resetPreview().then(() => { setDetail(null); return refresh(); })
                .catch((failure: unknown) => setError(String(failure))).finally(() => setBusy(false));
            }}>RESET OWNER TEST ATTEMPTS</button> : null}
          </section>
          <div className="football-weekly-gm__scenarios">
            {scenarios.map((scenario) => {
              const item = state.attempts[scenario.id];
              return (
                <section className="surface-card football-weekly-gm__franchise" key={scenario.id}>
                  <p className="eyebrow">{scenario.title}</p>
                  <h2>{isOct27Week && item?.starting_player_id
                    ? footballGmPlayerById(item.starting_player_id)?.name ?? scenario.quarterback
                    : scenario.quarterback}</h2>
                  <p>{scenario.development}</p>
                  <strong>{item?.completed ? item.score?.toFixed(1) + " / 100" : item ? "IN PROGRESS" : "NOT STARTED"}</strong>
                  {item?.completed ? <button type="button" onClick={() => void inspect(scenario.id)}>VIEW RESULT →</button>
                    : state.status === "active" ? (
                      <button className="primary-action" disabled={busy} type="button" onClick={() => void open(scenario.id)}>
                        {item ? "RESUME" : "START"} FRANCHISE →
                      </button>
                    ) : null}
                </section>
              );
            })}
          </div>
          {isOct27Week && choosing ? (
            <section id="weekly-gm-choose-player" className="surface-card football-weekly-gm__picker">
              <div className="football-weekly-gm__picker-heading">
                <span><p className="eyebrow">FIRST FRANCHISE DECISION</p>
                <h2>CHOOSE YOUR {choosing === "elite" ? "WIDE RECEIVER" : "RUNNING BACK"}</h2></span>
                <button type="button" onClick={() => { setChoosing(null); setSelectedOpeningId(null); }}>CANCEL</button>
              </div>
              <p>Scout the salary, contract term, talent, outlook and repricing risk before making your franchise pick. Each player's development is simulated normally, with no guaranteed result.</p>
              <details className="football-weekly-gm__scout-key">
                <summary>WHAT DO THE SCOUTING BADGES MEAN?</summary>
                <p><strong>ELITE / IMPACT</strong> describe current talent. Exact overall ratings stay hidden, just as in regular GM.</p>
                <p><strong>HIGH UPSIDE / RISING / STEADY / BOOM/BUST / DECLINE RISK</strong> summarize player-specific development probabilities, not guaranteed improvement or decline.</p>
                <p><strong>1YR</strong> means the salary reprices in the offseason; LOW / MED / HIGH REPRICE estimates the increase. <strong>3YR · SALARY LOCKED</strong> means the existing salary stays fixed over the three-season run.</p>
              </details>
              <div className="football-weekly-gm__picker-list" role="group" aria-label="Approved franchise starters">
                {oct27WeeklyGmCandidates(choosing).map((player) => {
                  const scout = oct27WeeklyGmScouting(player);
                  return (
                    <button key={player.id} type="button"
                      className={selectedOpeningId === player.id ? "is-selected" : ""}
                      aria-pressed={selectedOpeningId === player.id}
                      onClick={() => setSelectedOpeningId(player.id)}>
                      <span className="football-weekly-gm__picker-identity">
                        <small>{player.team} · {player.position} · AGE {player.age}</small>
                        <strong>{player.name}</strong>
                        <span className="football-weekly-gm__picker-badges">
                          <em className="is-tier">{scout.tier}</em>
                          <em className={scout.outlook === "DECLINE RISK" ? "is-risk" : "is-outlook"}>{scout.outlook}</em>
                          <em>{player.gameContract}</em>
                          <em className={`risk-${player.extensionRisk.toLowerCase()}`}>{footballGmRepriceLabel(player.extensionRisk)}</em>
                        </span>
                      </span>
                      <span className="football-weekly-gm__picker-contract"><b>{footballGmMoney(player.salaryApy)}</b><small>PER YEAR</small></span>
                    </button>
                  );
                })}
              </div>
              <button className="primary-action football-weekly-gm__confirm" type="button"
                disabled={!selectedOpeningId || busy} onClick={() => void confirmOpening()}>
                {selectedOpeningId ? "CONFIRM " + (footballGmPlayerById(selectedOpeningId)?.name ?? "PLAYER").toUpperCase() + " →" : "SELECT A PLAYER TO CONTINUE"}
              </button>
              <small>Selection is final for this official run. After confirmation, six normal team-wheel picks complete your seven-player core.</small>
            </section>
          ) : null}
      {!preview ? <section id="monthly-standings" className="surface-card football-weekly-gm__standings">
          <div className="football-weekly-gm__standings-title"><span className="eyebrow">CURRENT CHALLENGE</span><span>{state.leaderboard.length} GMs</span></div>
          <h2>MONTHLY GM STANDINGS</h2>
          {!state.leaderboard.length ? <p>No official results yet.</p> : <div className="football-weekly-gm__leader-list">
            {state.leaderboard.map(entry => <div key={entry.profile_id} className="football-weekly-gm__entry">
              <div className="football-weekly-gm__entry-main">
                <span className="football-weekly-gm__entry-identity"><MemberMiniAvatar displayName={entry.display_name} />
                  <strong>{canViewWeeklyGmTotal(state.attempts) ? "#" + entry.rank + " · " : ""}{entry.display_name}{entry.profile_id === identity.profile?.id ? " · YOU" : ""}</strong></span>
                <b>{canViewWeeklyGmTotal(state.attempts) ? entry.total_score.toFixed(1) + " / 200" : entry.completed_runs + " / 2 complete"}</b>
              </div>
              <div className="football-weekly-gm__entry-scores">
                {scenarios.map(({ id, title }) => {
                  const score = id === "elite" ? entry.elite_score : entry.young_score;
                  return score == null ? null : canViewWeeklyGmStandingResult(entry, state.attempts, id) ? (
                    <button type="button" key={id} onClick={() => void inspect(id, entry.profile_id)}>{title}: {score.toFixed(1)} ↗</button>
                  ) : <span key={id}>{title}: LOCKED</span>;
                })}
              </div>
            </div>)}
          </div>}
          {!canViewWeeklyGmTotal(state.attempts) ? <p>Finish each franchise to reveal that franchise’s scores. Finish both to compare totals.</p> : null}
        </section> : null}
      {detail ? <section id="weekly-gm-result" className="football-weekly-gm__detail">
        <button type="button" onClick={() => setDetail(null)}>← CLOSE FRANCHISE RESULTS</button>
        <FootballGmFranchiseReport name={detail.display_name} run={detail.state} />
      </section> : null}
      {error ? <p role="alert">{error}</p> : null}
      <p className="football-weekly-gm__casual">Want more spins? <Link to="/football/gm-mode">Play unlimited Casual GM →</Link></p>
    </div>
  );
}
