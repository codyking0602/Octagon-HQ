import { useEffect, useMemo, useRef, useState } from "react";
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
import { challengeCadenceNote, isWeeklyChallengePeriod } from "./challengeCadencePresentation";
import { todayChallengeAdapter } from "./todaysChallengeAdapters";
import { TodayChallengeRepositoryError } from "./todayChallengeRepository";
import { FootballSpecialDailyHubMark, footballSpecialDailyStyle, footballSpecialDailyThemeForDay } from "./footballSpecialDailyTheme";
import { useTodayChallengeRuntime } from "./useTodayChallengeRuntime";
import { useTodayChallengeOverview } from "./useTodayChallengeOverview";
import { DailyAnswerDetail } from "./TodayChallengeHub";
import { MemberMiniAvatar } from "../members/MemberMiniAvatar";
import type { TodayChallengeLeaderboard, TodayChallengeProjection, TodayChallengeSport } from "./todayChallengeRepository";
import type { ReactNode } from "react";
import "../../styles/play-v2.css";
import "../../styles/football-special-daily.css";

const GAME_COPY: Record<string, string> = {
  "gm-football": "Build a three-year dynasty",
  "wheel-football": "Spin. Draft. Compete.",
  "wheel-ufc": "Build your fight roster",
  "draft-room": "Outbid your rivals",
  "auction": "Build your collection",
  "find-leader": "Find the hidden statistical leader",
  "who-am-i": "Guess from the clues",
  "higher-lower": "Head-to-head comparisons",
  "average-fan": "Beat the fan and clear the board",
  "sports-feud": "Clear two boards, then Fast Money",
  "millionaire": "Eight questions. Three lifelines.",
  "bar-trivia": "Three rounds and Last Call",
  "wavelength": "Find the hidden number",
  "hit-the-number": "Build a lineup to hit the target",
  "blind-resume": "Choose the stronger résumé",
};

function shortName(title: string) {
  return title === "Wheel of Football" ? "Wheel of Football" : title === "Wheel of UFC" ? "Wheel of UFC" : title;
}

/** Only the current published challenge; the server guards answer reveal. */
export function CurrentChallengeActions({ children, projection, leaderboard, loading, sport, controlsId }: {
  children: ReactNode; projection: TodayChallengeProjection; leaderboard: TodayChallengeLeaderboard | null;
  loading: boolean; sport: TodayChallengeSport; controlsId: string;
}) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const entry = leaderboard?.unlocked ? leaderboard.entries.find(row => row.profileId === selected) : undefined;
  return <>
    <div className="play-v2__daily-actions">
      {children}
      <button type="button" aria-expanded={open} aria-controls={controlsId} onClick={() => setOpen(value => !value)}>
        {open ? "HIDE STANDINGS" : "STANDINGS"} ↗
      </button>
    </div>
    {open ? <div id={controlsId} className="play-v2__daily-leaders">
      {loading ? <p>Loading standings…</p> : !leaderboard?.unlocked
        ? <p>Finish your official game to unlock scores and results.</p>
        : !leaderboard.entries.length ? <p>No official finishes yet.</p>
        : leaderboard.entries.slice().sort((a,b) => a.rank-b.rank).map(row => (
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
  const weekly = isWeeklyChallengePeriod(projection?.centralDay, projection?.scheduleVersion);
  const cadenceNote = challengeCadenceNote(projection?.centralDay, projection?.scheduleVersion);
  const dailyRoute = sport === "football" ? "/football/today" : adapter?.dailyRoute ?? "/play";
  const ownLeaderboardEntry = overview.leaderboard?.entries.find((entry) => entry.isCurrentUser);
  const officialDailyScore = dailyOfficialDisplayScore(projection, ownLeaderboardEntry?.normalizedScore);
  return (
    <section className="play-v2__daily" aria-label="Weekly Challenge" data-sport={sport}
      data-special-daily={specialTheme?.rivalryAccent ? "red-river" : specialTheme ? "team" : undefined}
      style={specialTheme ? footballSpecialDailyStyle(specialTheme) : undefined}>
      <div className="play-v2__section-top">
        <span>WEEKLY CHALLENGE</span>
        <span className="play-v2__daily-status">{completed ? "COMPLETE" : saved ? "IN PROGRESS" : weeklyAuctionGate ? "WEEKLY FIRST" : weekly ? "OFFICIAL WEEKLY" : "OFFICIAL CHALLENGE"}</span>
      </div>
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
          <div className="play-v2__daily-row">
            <div className="play-v2__daily-title">
              <h2>{title}</h2>
              <span>{completed
                ? "Official result saved"
                : saved ? "Your progress is saved" : "One official attempt · save as you play"}</span>
            </div>
            {completed ? (
              <div className="play-v2__daily-score"><strong>{officialDailyScore}</strong><span>/100</span></div>
            ) : (
              <span className="play-v2__daily-arrow" aria-hidden="true">↗</span>
            )}
          </div>
          {cadenceNote ? <p className="play-v2__muted">{cadenceNote}</p> : null}
          <CurrentChallengeActions key={projection.id} projection={projection} leaderboard={overview.leaderboard}
            loading={overview.leaderboardLoading} sport={sport} controlsId="play-v2-daily-leaders">
            <button type="button" onClick={() => navigate(dailyRoute)}>
              {completed ? "VIEW RESULT" : saved ? "RESUME CHALLENGE" : weekly ? "PLAY THIS WEEK" : "PLAY CURRENT GAME"} →
            </button>
          </CurrentChallengeActions>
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

/** Shared Game Room matchup treatment for UFC, Football and NBA. */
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
    return status !== "completed" && status !== "declined";
  });
  const visible = detailsOpen ? allMatchups : openMatchups.slice(0, 3);
  const yourTurn = openMatchups.filter((challenge) =>
    challenge.recipientId === activeProfile?.id
    && challenge.responderResult === null
    && new Date(challenge.expiresAt).getTime() > Date.now()
    && ["new", "opened"].includes(challengeStatus(challenge, activeProfile!.id))
  ).length;

  // Home's challenge badge lands directly on this section, after the Play tab has mounted.
  useEffect(() => {
    if (location.hash !== "#challenge-center" || loading) return;
    document.getElementById("challenge-center")?.scrollIntoView({ behavior: "smooth", block: "start" });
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
    if (status === "completed") return "Completed · view results";
    if (status === "declined") return "Ended";
    if (direction === "received" && status === "new") return "Your response needed · accept invitation";
    if (turnBased && status === "opened") return "Match in progress · check whose turn";
    if (direction === "received") return "Your turn · finish the challenge";
    if (status === "waiting") return "Invitation pending · waiting for opponent";
    return "Waiting for opponent's result";
  }

  return (
    <section id="challenge-center" className="play-v2__matchups" aria-label="Your Matchups">
      <div className="play-v2__section-top">
        <span>YOUR MATCHUPS</span>
        {yourTurn > 0 ? <button className="play-v2__pending-badge" type="button"
          aria-label={`${yourTurn} matchups awaiting your turn`}
          onClick={() => document.getElementById("challenge-center")?.scrollIntoView({ behavior: "smooth", block: "start" })}>
          {yourTurn} YOUR TURN
        </button> : null}
        <button type="button" onClick={() => setDetailsOpen((open) => !open)} aria-expanded={detailsOpen}>
          {detailsOpen ? "SHOW LESS" : "VIEW ALL"} ↗
        </button>
      </div>
      {detailsOpen ? (
        <div className="play-v2__matchup-tools">
          <span>{allMatchups.length} total · {openMatchups.length} active</span>
          <button type="button" disabled={loading} onClick={() => void refresh()}>REFRESH ↻</button>
        </div>
      ) : null}
      {error ? <p className="play-v2__muted" role="status">{error} <button type="button" onClick={() => void refresh()}>RETRY</button></p> : null}
      {loading && !allMatchups.length ? <p className="play-v2__muted">Loading your matchups…</p> :
        !visible.length ? <p className="play-v2__muted">{detailsOpen ? "No matchups yet." : "No open matchups. Challenge a friend from the Game Room."}</p> :
          <div className="play-v2__matchup-list">
            {visible.map((challenge) => {
              const partner = profiles.find((p) => p.id === challengeCounterpartId(challenge, activeProfile!.id));
              const status = challengeStatus(challenge, activeProfile!.id);
              const direction = challengeDirection(challenge, activeProfile!.id);
              const ended = status === "completed" || status === "declined";
              const cancellable = status === "new" && direction === "received" || status === "waiting" && direction === "sent";
              const canRemove = detailsOpen && (ended || cancellable || !["gm-football", "wheel-football", "wheel-ufc", "auction", "draft-room"].includes(challenge.gameId));
              return (
                <div className="play-v2__matchup-item" key={challenge.code}>
                  <button type="button" className="play-v2__matchup-row" onClick={() => openMatch(challenge)}
                    aria-label={challenge.gameTitle + " vs " + (partner?.displayName ?? "Friend") + " · " + statusLabel(challenge)}>
                    <span className="play-v2__matchup-avatar">
                      {partner?.avatarPhotoData ? <img src={partner.avatarPhotoData} alt="" /> : partner?.initials ?? "HQ"}
                    </span>
                    <span className="play-v2__matchup-copy">
                      <strong>{challenge.gameTitle} vs {partner?.displayName ?? "Friend"}</strong>
                      <small>{statusLabel(challenge)}</small>
                    </span>
                    {direction === "received" && new Date(challenge.expiresAt).getTime() > Date.now() && (status === "new" || status === "opened")
                      ? <span className="play-v2__matchup-alert">YOUR TURN</span>
                      : <span aria-hidden="true">↗</span>}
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
            {!detailsOpen && openMatchups.length > 3 ? (
              <button type="button" className="play-v2__more" onClick={() => setDetailsOpen(true)}>
                VIEW {openMatchups.length - 3} MORE MATCHUPS →
              </button>
            ) : null}
          </div>
      }
    </section>
  );
}

function WeeklyCurrent({}: Record<string, never>) {
  return (
    <section className="play-v2__weekly play-v2__weekly--compact" aria-label="Monthly NFL GM Challenge">
      <Link className="play-v2__weekly-link" to="/football/weekly-gm">
        <span className="play-v2__weekly-copy">
          <small>MONTHLY FEATURED · FOOTBALL</small>
          <strong>NFL GM CHALLENGE</strong>
        </span>
        <b>PLAY THIS MONTH →</b>
      </Link>
      <Link className="play-v2__weekly-standings" to="/football/weekly-gm#monthly-standings">STANDINGS ↗</Link>
    </section>
  );
}

function GameRoom({ sport }: { sport: PlaySport }) {
  const navigate = useNavigate();
  const [expanded, setExpanded] = useState(false);
  const games = playLandingGameIds(sport).map((id) => playGameDefinition(id, sport));
  return (
    <section className="play-v2__room" aria-label="Game Room">
      <button type="button" className="play-v2__room-heading play-v2__room-toggle" aria-expanded={expanded} aria-controls="casual-game-grid" onClick={() => setExpanded(open => !open)}>
        <span className="play-v2__room-title"><small>Game Room</small><strong>Casual Games</strong></span>
        <span>{games.length} GAMES</span><span aria-hidden="true">{expanded ? "▴" : "▾"}</span>
      </button>
      {expanded ? <div id="casual-game-grid" className="play-v2__room-grid">
        {games.map((game) => (
          <button type="button" key={game.id} className="play-v2__game"
            onClick={() => navigate(playLandingDestination(sport, game.id))}>
            <span className="play-v2__game-mark" aria-hidden="true">{game.icon}</span>
            <strong>{shortName(game.title)}</strong>
            <small>{GAME_COPY[game.id] ?? game.description}</small>
            <span className="play-v2__game-arrow" aria-hidden="true">↗</span>
          </button>
        ))}
      </div> : null}
    </section>
  );
}

export default function PlayV2Page({ sport }: { sport: PlaySport }) {
  const identity = useIdentity();
  const profileId = identity.status === "ready" ? identity.profile?.id : null;
  return (
    <div className="page play-v2" data-sport={sport} data-testid="play-v2-hub">
      <header className="play-v2__heading">
        <div><h1>Play</h1></div>
      </header>
      {sport === "football" ? <WeeklyCurrent /> : null}
      {profileId ? (
        <>
          <DailyCompact sport={sport} profileId={profileId} />
        </>
      ) : (
        <section className="play-v2__daily" aria-label="Weekly Challenge" data-sport={sport}>
          <div className="play-v2__section-top">
            <span>WEEKLY CHALLENGE</span>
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
      <GameRoom sport={sport} />
      {profileId ? <MatchupsCompact sport={sport} /> : null}
    </div>
  );
}
