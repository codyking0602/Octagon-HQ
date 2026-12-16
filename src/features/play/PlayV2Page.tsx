import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { createFootballGmMatchRepository } from "./footballGmMatchRepository";
import { createWheelFootballRepository } from "./wheelFootballRepository";
import { usePlayChallenges } from "../challenges/ChallengeProvider";
import { challengeCounterpartId, challengeDirection, challengeStatus } from "../challenges/challengeModel";
import { challengePlayRoute, challengeSport } from "../challenges/challengeRuntime";
import { useIdentity } from "../identity/IdentityProvider";
import { isDailyRankKeepCombo } from "./DailyRankKeepComboStatus";
import { dailyOfficialDisplayScore } from "./DailyTwoGameStatus";
import { playLandingDestination, playLandingGameIds } from "./PlayLandingPresentation";
import { playGameDefinition, type PlaySport } from "./playRegistry";
import { challengeCadenceNote } from "./challengeCadencePresentation";
import { todayChallengeAdapter } from "./todaysChallengeAdapters";
import { TodayChallengeRepositoryError } from "./todayChallengeRepository";
import { FootballSpecialDailyHubMark, footballSpecialDailyStyle, footballSpecialDailyThemeForDay } from "./footballSpecialDailyTheme";
import { useTodayChallengeRuntime } from "./useTodayChallengeRuntime";
import { useTodayChallengeOverview } from "./useTodayChallengeOverview";
import { DailyAnswerDetail } from "./TodayChallengeHub";
import { MemberMiniAvatar } from "../members/MemberMiniAvatar";
import type { TodayChallengeLeaderboard, TodayChallengeProjection, TodayChallengeSport } from "./todayChallengeRepository";
import { CasualGames, fullWeek, periodText, PlayHeading, WeeklyFeature, weeklyPeriod } from "./PlayNative";
import { PlayRecord } from "./PlayRecord";
import "../../styles/play-v2.css";
import "../../styles/football-special-daily.css";

/** Only the current published challenge; the server guards answer reveal. */
export function CurrentChallengeActions({ children, projection, leaderboard, loading, sport, controlsId, retry }: {
  children: ReactNode; projection: TodayChallengeProjection; leaderboard: TodayChallengeLeaderboard | null;
  loading: boolean; sport: TodayChallengeSport; controlsId: string; retry: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const unlocked = projection.officialAttempt && leaderboard?.unlocked;
  const entry = unlocked ? leaderboard.entries.find(row => row.profileId === selected) : undefined;
  return <>
    {children}
    {projection.officialAttempt && <button type="button" className="play-standings" aria-expanded={open}
      aria-controls={open ? controlsId : undefined} onClick={() => setOpen(value => !value)}>
      {open ? "Hide standings" : "Standings"} · Provisional
    </button>}
    {open && projection.officialAttempt ? <div id={controlsId} className="play-v2__daily-leaders">
      {loading ? <p role="status">Loading standings…</p>
        : !leaderboard ? <button type="button" className="play-standings" onClick={retry}>Retry standings</button>
        : !unlocked ? <p>Standings are still locked.</p>
        : !leaderboard.entries.length ? <p>No official finishes yet.</p>
        : leaderboard.entries.slice().sort((a, b) => a.rank - b.rank).map(row => (
          <button key={row.profileId} type="button" className="play-v2__leader-row"
            aria-label={"View " + row.displayName + "'s official challenge result"} onClick={() => setSelected(row.profileId)}>
            <span className="play-v2__leader-name"><b>#{row.rank}</b>
              <MemberMiniAvatar displayName={row.displayName} avatarPhotoData={row.avatarPhotoData} />
              <span>{row.isCurrentUser ? "You" : row.displayName}</span></span>
            <strong>{row.normalizedScore}/100</strong>
          </button>
        ))}
    </div> : null}
    {entry ? <DailyAnswerDetail entry={entry} projection={projection} sport={sport} onClose={() => setSelected(null)} /> : null}
  </>;
}

function DailyCompact({ sport, profileId }: { sport: PlaySport; profileId: string }) {
  const navigate = useNavigate();
  const runtime = useTodayChallengeRuntime({ profileId, enabled: true, sport });
  const overview = useTodayChallengeOverview({
    profileId, enabled: true, projection: runtime.projection, sport,
  });
  const projection = runtime.projection;
  const specialTheme = sport === "football" && projection ? footballSpecialDailyThemeForDay(projection.centralDay) : null;
  const adapter = todayChallengeAdapter(projection?.gameType, sport);
  // The backend intentionally enforces Weekly Auction bids before an unstarted
  // Football Daily. Treat its typed gate as the next step, never a load failure.
  const weeklyAuctionGate = sport === "football" && !projection
    && runtime.error instanceof TodayChallengeRepositoryError
    && runtime.error.code === "WEEKLY_AUCTION_REQUIRED"
    ? runtime.error : null;
  const gatedAdapter = todayChallengeAdapter(weeklyAuctionGate?.previewGameType ?? undefined, sport);
  const title = projection && isDailyRankKeepCombo(projection)
    ? "Blind Rank + Keep/Cut" : adapter?.title ?? gatedAdapter?.title ?? "Weekly Challenge";
  const completed = Boolean(projection?.officialAttempt);
  const saved = !completed && Boolean(projection?.progressRevision);
  const weekly = weeklyPeriod(projection?.centralDay, projection?.scheduleVersion);
  const cadenceNote = challengeCadenceNote(projection?.centralDay, projection?.scheduleVersion);
  const dailyRoute = sport === "football" ? "/football/today" : adapter?.dailyRoute ?? "/play";
  const [params] = useSearchParams();
  if (params.get("record") === "1") return <PlayRecord profileId={profileId} sport={sport}
    standings={overview.standings} loading={overview.standingsLoading} currentDay={projection?.centralDay} />;
  const ownLeaderboardEntry = completed && overview.leaderboard?.unlocked
    ? overview.leaderboard.entries.find(entry => entry.isCurrentUser) : undefined;
  const officialDailyScore = dailyOfficialDisplayScore(projection, ownLeaderboardEntry?.normalizedScore);
  return (
    <section className="play-v2__daily" aria-label="Weekly Challenge" data-sport={sport}
      data-special-daily={specialTheme?.rivalryAccent ? "red-river" : specialTheme ? "team" : undefined}
      style={specialTheme ? footballSpecialDailyStyle(specialTheme) : undefined}>
      {!projection && <div className="play-v2__section-top">Game of the Week{weeklyAuctionGate && <span>WEEKLY FIRST</span>}</div>}
      {runtime.loading && !projection ? (
        <p className="play-v2__muted" role="status">Loading the official game…</p>
      ) : weeklyAuctionGate && gatedAdapter ? (
        <>
          <div className="play-v2__daily-row" data-daily-gate="weekly-auction">
            <div className="play-v2__daily-title">
              <h2>{title}</h2>
              <span>The Football challenge is published and ready.</span>
            </div>
          </div>
          <p className="play-v2__muted">Submit your Weekly Auction bids first to unlock your official challenge attempt.</p>
          <div className="play-v2__daily-actions">
            <button type="button" onClick={() => navigate("/football/today")}>COMPLETE WEEKLY BIDS →</button>
          </div>
        </>
      ) : !projection || !adapter ? (
        <div className="play-v2__error">
          <p>{runtime.error instanceof Error ? runtime.error.message : "Today's official game is unavailable."}</p>
          <button type="button" onClick={() => void runtime.refresh()}>TRY AGAIN ↗</button>
          <Link to={sport === "football" ? "/football/today" : "/play"}>OPEN CHALLENGE →</Link>
        </div>
      ) : (
        <>
          {specialTheme ? <FootballSpecialDailyHubMark theme={specialTheme} /> : null}
          <CurrentChallengeActions key={projection.id} projection={projection} leaderboard={overview.leaderboard}
            loading={overview.leaderboardLoading} retry={overview.refresh} sport={sport} controlsId="play-v2-daily-leaders">
            <WeeklyFeature title={title} game={isDailyRankKeepCombo(projection) ? "combo" : projection.gameType}
              score={officialDailyScore} rank={ownLeaderboardEntry?.rank}
              label={completed ? "Official result" : saved ? "In progress" : weekly ? undefined : "Official challenge"}
              note={periodText(projection.centralDay, fullWeek(projection.scheduleVersion))}
              action={completed ? "View result" : saved ? "Resume challenge" : weekly ? "Play challenge" : "Play current game"}
              onOpen={() => navigate(dailyRoute)} />
          </CurrentChallengeActions>
          {cadenceNote && !fullWeek(projection.scheduleVersion) && <p className="play-v2__muted">{cadenceNote}</p>}
          {specialTheme?.videoUrl ? (
            <a className="play-v2__rivalry-video" href={specialTheme.videoUrl}
              target="_blank" rel="noopener noreferrer" aria-label={specialTheme.rivalryAccent ? "Watch the Red River rivalry video on YouTube" : `Watch ${specialTheme.eventLabel} video on YouTube`}>
              <span>{specialTheme.eventLabel}</span><strong>{specialTheme.rivalryAccent ? "WATCH RIVALRY VIDEO ↗" : "WATCH EVENT VIDEO ↗"}</strong>
            </a>
          ) : null}
        </>
      )}
    </section>
  );
}

/** Shared matchup treatment for UFC, Football and NBA. */
export function MatchupsCompact({ sport }: { sport: PlaySport | "nba" }) {
  const { activeProfile, profiles, challenges, loading, error, refresh, markOpened, viewResults,
    dismissChallenge, cancelPendingAuction } = usePlayChallenges();
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [busyCode, setBusyCode] = useState<string | null>(null);
  const [searchParams] = useSearchParams();
  const handledCode = useRef("");
  const navigate = useNavigate();
  const location = useLocation();
  const wheelRepository = useMemo(() => createWheelFootballRepository(), []);
  const gmRepository = useMemo(() => createFootballGmMatchRepository(), []);
  const requestedCode = searchParams.get("challenge")?.trim().toUpperCase() ?? "";
  const allMatchups = useMemo(() => challenges
     .filter((challenge) => (challenge.gameVersion.startsWith("nba-") || challenge.playUrl.includes("/nba/") ? "nba" : challengeSport(challenge)) === sport
      && Boolean(activeProfile?.id)
      && (challenge.creatorId === activeProfile?.id || challenge.recipientId === activeProfile?.id)
      && !challenge.hiddenFor.includes(activeProfile!.id))
    .sort((a, b) => {
      const priority = (c: typeof a) => {
        const status = challengeStatus(c, activeProfile!.id);
        const direction = challengeDirection(c, activeProfile!.id);
        return status === "completed" || status === "declined" ? 4
          : direction === "received" && status === "new" ? 0
            : direction === "received" ? 1 : status === "opened" ? 2 : 3;
      };
      return priority(a) - priority(b) || b.createdAt.localeCompare(a.createdAt);
    }), [challenges, sport, activeProfile]);
  const openMatchups = allMatchups.filter((challenge) => {
    const status = challengeStatus(challenge, activeProfile!.id);
    const expires = Date.parse(challenge.expiresAt);
    return status !== "completed" && status !== "declined" && (!Number.isFinite(expires) || expires > Date.now());
  });
  const record = searchParams.get("record") === "1";
  const visible = record || detailsOpen ? allMatchups : openMatchups.slice(0, 3);

  // Home's challenge badge lands directly on this section, after the Play tab has mounted.
  useEffect(() => {
    if (location.hash !== "#challenge-center" || loading) return;
    document.getElementById("challenge-center")?.scrollIntoView({ behavior: "instant", block: "start" });
  }, [location.hash, loading]);

  // Preserve shared challenge deep links without mounting the old Challenge Center.
  useEffect(() => {
    if (!requestedCode || !activeProfile || loading) return;
    const match = allMatchups.find((challenge) => challenge.code === requestedCode);
    if (!match) return;
    const key = activeProfile.id + ":" + requestedCode;
    if (handledCode.current === key) return;
    handledCode.current = key;
    const status = challengeStatus(match, activeProfile.id);
    const direction = challengeDirection(match, activeProfile.id);
    if (status === "completed" && !["gm-football", "wheel-football", "wheel-ufc", "auction", "draft-room"].includes(match.gameId)) {
      viewResults(match.code);
    } else if (direction === "received" || ["gm-football", "wheel-football", "wheel-ufc", "auction", "draft-room"].includes(match.gameId)) {
      if (direction === "received" && !["gm-football", "wheel-football", "wheel-ufc"].includes(match.gameId)) void markOpened(match.code);
      navigate(challengePlayRoute(match), { replace: true });
    } else {
      setDetailsOpen(true);
    }
  }, [activeProfile, allMatchups, loading, markOpened, navigate, requestedCode, viewResults]);

  function openMatch(challenge: typeof allMatchups[number]) {
    if (!activeProfile) return;
    const status = challengeStatus(challenge, activeProfile.id);
    const direction = challengeDirection(challenge, activeProfile.id);
    const serverOwned = ["gm-football", "wheel-football", "wheel-ufc", "auction", "draft-room"].includes(challenge.gameId);
    if (status === "completed" && !serverOwned) {
      viewResults(challenge.code);
    } else if (serverOwned || direction === "received") {
      if (direction === "received" && !["gm-football", "wheel-football", "wheel-ufc"].includes(challenge.gameId)) {
        void markOpened(challenge.code);
      }
      navigate(challengePlayRoute(challenge));
    } else {
      setDetailsOpen(true);
    }
  }

  async function removeMatch(challenge: typeof allMatchups[number]) {
    if (!activeProfile || busyCode) return;
    setBusyCode(challenge.code);
    try {
      const status = challengeStatus(challenge, activeProfile.id);
      const direction = challengeDirection(challenge, activeProfile.id);
      if (direction === "sent" && status === "waiting" && ["auction", "draft-room"].includes(challenge.gameId)) {
        await cancelPendingAuction(challenge);
      } else if (["gm-football", "wheel-football"].includes(challenge.gameId)
        && (status === "waiting" && direction === "sent" || status === "new" && direction === "received")) {
        if (challenge.gameId === "gm-football") await gmRepository?.cancel(challenge.code);
        else await wheelRepository?.decline(challenge.code);
        await refresh();
      } else {
        await dismissChallenge(challenge.code);
      }
    } finally {
      setBusyCode(null);
    }
  }

  function statusLabel(challenge: typeof allMatchups[number]) {
    const status = challengeStatus(challenge, activeProfile!.id);
    const direction = challengeDirection(challenge, activeProfile!.id);
    const turnBased = ["gm-football", "wheel-football", "wheel-ufc"].includes(challenge.gameId);
    if (status === "completed") return "View results";
    if (status === "declined" || Date.parse(challenge.expiresAt) <= Date.now()) return "Ended";
    if (direction === "received" && status === "new") return "View invite";
    if (status === "opened" && (turnBased || challenge.gameId === "draft-room" || challenge.gameId === "auction")) return "Open match";
    return direction === "received" ? "Your turn" : "Waiting";
  }

  const failure = error ? <p className="play-v2__muted" role="status">
    {error} <button type="button" onClick={() => void refresh()}>RETRY</button>
  </p> : null;
  if (!visible.length) return failure ?? (loading
    ? <p className="play-v2__muted" role="status">Loading your matchups…</p> : null);
  return (
    <section id="challenge-center" className="play-v2__matchups" aria-label="Your Matchups">
      <div className="play-match-heading">
        <h2>Your Matchups</h2>
        {!record && openMatchups.length > 0 && <button type="button" onClick={() => setDetailsOpen(!detailsOpen)} aria-expanded={detailsOpen}>
          {detailsOpen ? "Show less" : "View all"} ›
        </button>}
      </div>
      {detailsOpen || record ? (
        <div className="play-v2__matchup-tools">
          <span>{allMatchups.length} total · {openMatchups.length} active</span>
          <button type="button" disabled={loading} onClick={() => void refresh()}>REFRESH ↻</button>
        </div>
      ) : null}
      {failure}
      <div className="play-v2__matchup-list">
        {visible.map((challenge) => {
          const partner = profiles.find((p) => p.id === challengeCounterpartId(challenge, activeProfile!.id));
          const status = challengeStatus(challenge, activeProfile!.id);
          const direction = challengeDirection(challenge, activeProfile!.id);
          const ended = status === "completed" || status === "declined";
          const cancellable = status === "new" && direction === "received" || status === "waiting" && direction === "sent";
          const canRemove = (detailsOpen || record) && (ended || cancellable || !["gm-football", "wheel-football", "wheel-ufc", "auction", "draft-room"].includes(challenge.gameId));
          return (
            <div className="play-v2__matchup-item" key={challenge.code}>
              <button type="button" className="play-v2__matchup-row" onClick={() => openMatch(challenge)}
                aria-label={challenge.gameTitle + " vs " + (partner?.displayName ?? "Friend") + " · " + statusLabel(challenge)}>
                <MemberMiniAvatar displayName={partner?.displayName ?? "Friend"} initials={partner?.initials}
                  avatarPhotoData={partner?.avatarPhotoData} />
                <span className="play-v2__matchup-copy">
                  <strong>{partner?.displayName ?? "Friend"}</strong>
                  <small>{challenge.gameTitle}</small>
                </span>
                <span className="play-match-action">{statusLabel(challenge)} ›</span>
              </button>
              {canRemove ? (
                <button type="button" className="play-v2__matchup-remove" disabled={busyCode === challenge.code}
                  onClick={() => void removeMatch(challenge)}>
                  {cancellable ? direction === "received" ? "DECLINE" : "CANCEL" : "REMOVE"}
                </button>
              ) : null}
            </div>
          );
        })}
        {!record && !detailsOpen && openMatchups.length > 3 ? (
          <button type="button" className="play-v2__more" onClick={() => setDetailsOpen(true)}>
            VIEW {openMatchups.length - 3} MORE MATCHUPS →
          </button>
        ) : null}
      </div>
    </section>
  );
}

function GameRoom({ sport }: { sport: PlaySport }) {
  const navigate = useNavigate();
  const gm = useRef<HTMLDialogElement>(null);
  const games = playLandingGameIds(sport).map(id => {
    const game = playGameDefinition(id, sport);
    return {
      id, title: game.title,
      open: () => id === "gm-football" ? gm.current?.showModal() : navigate(playLandingDestination(sport, game.id)),
    };
  });
  return <CasualGames games={games} label="Casual Games">
    {sport === "football" && <dialog ref={gm} aria-labelledby="gm-title" className="play-gm">
      <form method="dialog"><h2 id="gm-title">NFL GM</h2><button type="submit" aria-label="Close">×</button></form>
      <Link to="/football/weekly-gm">Monthly NFL GM Challenge →</Link>
      <Link to="/football/weekly-gm#monthly-standings">Monthly standings →</Link>
      <Link to={playLandingDestination(sport, "gm-football")}>Solo &amp; head-to-head →</Link>
    </dialog>}
  </CasualGames>;
}

export default function PlayV2Page({ sport }: { sport: PlaySport }) {
  const identity = useIdentity();
  const profileId = identity.status === "ready" ? identity.profile?.id : null;
  const [params] = useSearchParams();
  const record = Boolean(profileId) && params.get("record") === "1";
  return (
    <div className="page play-v2" data-sport={sport} data-record={record} data-testid="play-v2-hub">
      <PlayHeading member={Boolean(profileId)} record={record} />
      <div className="play-lead">
        {profileId ? (
          <DailyCompact sport={sport} profileId={profileId} />
        ) : (
          <section className="play-v2__daily" aria-label="Weekly Challenge" data-sport={sport}>
            <div className="play-v2__section-top">
              <span>Game of the Week</span>
              <span className="play-v2__daily-status">SIGN IN</span>
            </div>
            {identity.status === "loading" ? (
              <p className="play-v2__muted" role="status">Loading your HQ profile…</p>
            ) : (
              <>
                <h2>Play the weekly challenge</h2>
                <p className="play-v2__muted">Sign in to save your challenge progress and personal results.</p>
                {identity.status === "unconfigured" ? (
                  <p className="play-v2__muted">Profiles are temporarily unavailable.</p>
                ) : (
                  <div className="play-v2__daily-actions">
                    <button type="button" onClick={identity.openDialog}>SIGN IN OR JOIN →</button>
                  </div>
                )}
              </>
            )}
          </section>
        )}
        {profileId ? <MatchupsCompact sport={sport} /> : null}
      </div>
      {!record && <GameRoom sport={sport} />}
    </div>
  );
}
