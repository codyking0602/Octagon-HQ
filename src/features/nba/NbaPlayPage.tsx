import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { useIdentity } from "../identity/IdentityProvider";
import { MemberMiniAvatar } from "../members/MemberMiniAvatar";
import { MatchupsCompact } from "../play/PlayV2Page";
import { DailyAnswerDetail } from "../play/TodayChallengeHub";
import { dailyOfficialDisplayScore } from "../play/DailyTwoGameStatus";
import { useTodayChallengeOverview } from "../play/useTodayChallengeOverview";
import { useTodayChallengeRuntime } from "../play/useTodayChallengeRuntime";
import { createTodayChallengeRepository } from "../play/todayChallengeRepository";
import { canPreviewNbaWhoAmI } from "./NbaWhoAmIOwnerGate";
import {
  NBA_CASUAL_GAME_TYPES, NBA_DAILY_GAME_LABELS, NBA_DAILY_WEIGHTS,
  NBA_GAMES_LAUNCH_DAY, NBA_REGULAR_SEASON_LAST_DAY, nbaCanAccessPublicCasual, nbaCanAccessReleasedGames, nbaCentralDay,
  nbaOwnerPreviewDaily, nbaRegularSeasonDaily, type NbaDailyGame,
} from "./nbaDailySchedule";
import "../../styles/play-v2.css";
import "../../styles/nba-games-hub.css";

const NBA_GAME_ROUTES: Record<NbaDailyGame, string> = {
  average_fan: "/nba/average-fan",
  sports_feud: "/nba/sports-feud",
  millionaire: "/nba/millionaire",
  who_am_i: "/nba/who-am-i",
  find_leader: "/nba/find-the-leader",
  wavelength: "/nba/wavelength",
  bar_trivia: "/nba/bar-trivia",
  hit_the_number: "/nba/hit-the-number",
  higher_lower: "/nba/higher-lower",
};

const NBA_CASUAL_GAME_META: Record<(typeof NBA_CASUAL_GAME_TYPES)[number], { icon: string; description: string }> = {
  who_am_i: { icon: "?", description: "Guess from the clues" },
  find_leader: { icon: "#1", description: "Find the hidden statistical leader" },
  hit_the_number: { icon: "∑", description: "Build a lineup to hit the target" },
  higher_lower: { icon: "↕", description: "Compare NBA legends and seasons" },
  wavelength: { icon: "≈", description: "Find the hidden number" },
  average_fan: { icon: "AF", description: "Beat the fan and clear the board" },
  sports_feud: { icon: "F", description: "Clear two boards, then Fast Money" },
  millionaire: { icon: "$1M", description: "Eight questions. Three lifelines." },
  bar_trivia: { icon: "BT", description: "Three rounds and Last Call" },
};

function previewRoute(game: NbaDailyGame) {
  return NBA_GAME_ROUTES[game] + "?mode=daily";
}

const dailyGameOrder: readonly NbaDailyGame[] = [
  "average_fan", "sports_feud", "millionaire", "who_am_i", "find_leader",
  "wavelength", "bar_trivia", "hit_the_number", "higher_lower",
];

/**
 * Deliberately uses the exact UFC Play card primitives. The official NBA score
 * pipeline is still locked: never show browser-local preview results as ranked
 * attempts or invent standings, performance, or completion counts.
 */
export default function NbaPlayPage() {
  const navigate = useNavigate();
  const { profile, status } = useIdentity();
  const day = nbaCentralDay();
  const owner = canPreviewNbaWhoAmI(profile);
  const published = nbaCanAccessReleasedGames(day);
  const casualPublic = nbaCanAccessPublicCasual(day);
  const slot = nbaRegularSeasonDaily(day);
  const ownerPreview = nbaOwnerPreviewDaily(day);
  const ownerTest = owner && !published && ownerPreview != null;
  const inauguralDaily = published && slot?.day === "2026-10-29";
  const inauguralDayNumber = day === "2026-10-29" ? 1 : day === "2026-10-30" ? 2 : 3;
  const featured = published ? slot?.gameType : owner ? ownerPreview ?? slot?.gameType : null;
  const [showOwnerCatalog, setShowOwnerCatalog] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [showDailyStandings, setShowDailyStandings] = useState(false);
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null);
  const dailySport = ownerTest ? "nba_preview" : "nba";
  const dailyEnabled = (published || ownerTest) && Boolean(profile?.id);
  const runtime = useTodayChallengeRuntime({
    profileId: profile?.id ?? "signed-out", enabled: dailyEnabled, sport: dailySport,
  });
  const overview = useTodayChallengeOverview({
    profileId: profile?.id ?? "signed-out", enabled: dailyEnabled,
    projection: runtime.projection, sport: dailySport,
  });
  const dailyProjection = runtime.projection;
  const dailyGame = (dailyProjection?.gameType as NbaDailyGame | undefined) ?? featured;
  const dailyCompleted = Boolean(dailyProjection?.officialAttempt);
  const dailySaved = !dailyCompleted && Boolean(dailyProjection?.progressRevision);
  const dailyRoute = ownerTest ? "/nba/today?mode=owner-test" : "/nba/today";
  const ownStanding = overview.leaderboard?.entries.find(entry => entry.isCurrentUser);
  const dailyScore = dailyOfficialDisplayScore(dailyProjection, ownStanding?.normalizedScore);
  const selectedStanding = overview.leaderboard?.entries.find(entry => entry.profileId === selectedProfileId) ?? null;
  const repository = useMemo(() => createTodayChallengeRepository(undefined, ownerTest ? "nba_preview" : "nba"), [ownerTest]);
  const history = useQuery({
    queryKey: ["nba", ownerTest ? "owner-test-history" : "official-daily-history", profile?.id ?? "signed-out"],
    queryFn: () => repository!.loadHistory(),
    enabled: (published || ownerTest) && Boolean(profile?.id) && Boolean(repository),
    refetchOnMount: "always",
  });
  const savedScores = (history.data ?? []).map(row => row.normalizedScore).filter(Number.isFinite);
  const completed = savedScores.length;
  const average = completed ? Math.round(savedScores.reduce((sum, score) => sum + score, 0) / completed) : null;
  const dailyWins = (published || ownerTest)
    ? overview.standings?.entries.find(entry => entry.isCurrentUser)?.wins
    : undefined;

  return <div className="page play-v2 nba-games-hub" data-sport="nba" data-testid="nba-play-v2-hub">
    <header className="play-v2__heading">
      <div><span>NBA PLAY</span><h1>Play</h1></div>
    </header>

    <section className="play-v2__daily" aria-label="Today's Challenge" data-sport="nba">
      <div className="play-v2__section-top">
        <span>TODAY'S CHALLENGE</span>
        <span className="play-v2__daily-status">{ownerTest ? "PRIVATE OWNER TEST" : !published && day > NBA_REGULAR_SEASON_LAST_DAY ? "SEASON COMPLETE" : !published && casualPublic ? "STARTS OCT 30" : dailyCompleted ? "COMPLETE" : dailySaved ? "IN PROGRESS" : published ? "OFFICIAL DAILY" : "STARTS OCT 30"}</span>
      </div>
      {dailyEnabled && runtime.loading && !dailyProjection ? (
        <p className="play-v2__muted" role="status">Loading today's NBA game…</p>
      ) : dailyEnabled && !dailyProjection ? (
        <div className="play-v2__error">
          <p>{runtime.error instanceof Error ? runtime.error.message : "Today's NBA game is unavailable."}</p>
          <button type="button" onClick={() => void runtime.refresh()}>TRY AGAIN ↗</button>
        </div>
      ) : dailyGame ? <>
        <div className="play-v2__daily-row">
          <div className="play-v2__daily-title">
            <h2>{NBA_DAILY_GAME_LABELS[dailyGame]}</h2>
            <span>{dailyCompleted
              ? ownStanding ? "#" + ownStanding.rank + " today" : ownerTest ? "Private test score saved" : "Official result saved"
              : dailySaved ? "Your progress is saved"
              : ownerTest ? "Owner-only scored rehearsal · not ranked publicly"
              : inauguralDaily ? `NBA launch · day ${inauguralDayNumber} of 3 · closes Oct 31`
              : slot?.isPublicationDay ? "New every other day · 48-hour window" : "Day 2 of 2 · challenge still open"}</span>
          </div>
          {dailyCompleted
            ? <div className="play-v2__daily-score"><strong>{dailyScore}</strong><span>/100</span></div>
            : <span className="play-v2__daily-arrow" aria-hidden="true">↗</span>}
        </div>
        <div className="play-v2__daily-actions">
          <button type="button" onClick={() => navigate(dailyRoute)}>
            {dailyCompleted ? "VIEW RESULT" : dailySaved ? "RESUME DAILY" : ownerTest ? "PLAY OWNER TEST" : "PLAY TODAY"} →
          </button>
          <button type="button" aria-expanded={showDailyStandings} aria-controls="nba-play-daily-leaders"
            onClick={() => setShowDailyStandings(open => !open)}>
            {showDailyStandings ? "HIDE STANDINGS" : "TODAY'S STANDINGS"} ↗
          </button>
        </div>
        {showDailyStandings ? <div id="nba-play-daily-leaders" className="play-v2__daily-leaders">
          {overview.leaderboardLoading ? <p>Loading today's standings…</p>
            : !overview.leaderboard?.unlocked ? <p>Finish today's game to unlock standings.</p>
              : !overview.leaderboard.entries.length ? <p>No completed scores yet.</p>
                : overview.leaderboard.entries.slice().sort((a, b) => a.rank - b.rank).map(entry => (
                  <button key={entry.profileId} type="button" className="play-v2__leader-row"
                    aria-label={"View " + entry.displayName + "'s NBA Daily result"}
                    onClick={() => setSelectedProfileId(entry.profileId)}>
                    <span className="play-v2__leader-name"><b>#{entry.rank}</b>
                       <MemberMiniAvatar displayName={entry.displayName} avatarPhotoData={entry.avatarPhotoData} />
                       <span>{entry.isCurrentUser ? "You" : entry.displayName}</span></span>
                    <strong>{entry.normalizedScore}/100</strong>
                  </button>
                ))}
        </div> : null}
        {selectedStanding && dailyProjection ? <DailyAnswerDetail
          entry={selectedStanding} projection={dailyProjection} sport="nba"
          onClose={() => setSelectedProfileId(null)} /> : null}
      </> : <>
        <div className="play-v2__daily-row">
          <div className="play-v2__daily-title">
            <h2>{day < NBA_GAMES_LAUNCH_DAY ? "NBA Daily · October 30" : day > NBA_REGULAR_SEASON_LAST_DAY ? "NBA regular-season Daily is complete" : "NBA Daily temporarily unavailable"}</h2>
            <span>{day < NBA_GAMES_LAUNCH_DAY
              ? "Official NBA Daily begins October 30 · every 48 hours"
               : day > NBA_REGULAR_SEASON_LAST_DAY ? "NBA Casual games remain open year-round" : "Please try again shortly or enjoy NBA Casual while we restore today\u0027s challenge."}</span>
          </div>
        </div>
        <p className="play-v2__muted">NBA Cup Picks and all nine Casual games are available now.</p>
      </>}
    </section>

    {profile ? <MatchupsCompact sport="nba" /> : (
      <section className="play-v2__matchups" aria-label="Your Matchups">
        <div className="play-v2__section-top"><span>YOUR MATCHUPS</span></div>
        <p className="play-v2__muted">{status === "loading" ? "Loading your HQ profile…" : "Sign in to see your matchups."}</p>
      </section>
    )}

    <section className="play-v2__room" aria-label="Game Room">
      <button type="button" className="play-v2__room-heading play-v2__room-toggle" aria-expanded={expanded} aria-controls="nba-casual-game-grid" onClick={() => setExpanded(open => !open)}>
        <span className="play-v2__room-title"><small>Game Room</small><strong>Casual Games</strong></span>
        <span>{NBA_CASUAL_GAME_TYPES.length + 1} GAMES</span><span aria-hidden="true">{expanded ? "▴" : "▾"}</span>
      </button>
      {expanded ? <div id="nba-casual-game-grid" className="play-v2__room-grid">
        <button type="button" className="play-v2__game"
          onClick={() => navigate("/nba/gm")}>
          <span className="play-v2__game-mark" aria-hidden="true">GM</span>
          <strong>NBA GM</strong>
          <small>Build your seven-player franchise · 3 seasons</small>
          <span className="play-v2__game-arrow" aria-hidden="true">↗</span>
        </button>
        {NBA_CASUAL_GAME_TYPES.map(game => {
          const meta = NBA_CASUAL_GAME_META[game];
          return <button key={game} type="button" className="play-v2__game"
            disabled={!owner && !casualPublic} onClick={() => navigate(NBA_GAME_ROUTES[game])}>
            <span className="play-v2__game-mark" aria-hidden="true">{meta.icon}</span>
            <strong>{NBA_DAILY_GAME_LABELS[game]}</strong>
            <small>{meta.description}</small>
            <span className="play-v2__game-arrow" aria-hidden="true">↗</span>
          </button>;
        })}

      </div> : null}
    </section>

    <section className="play-v2__performance" aria-label="Your Play Performance">
      <div className="play-v2__section-top">
        <span>YOUR PLAY PERFORMANCE</span>
        <span className="nba-games-hub__pending-label">{ownerTest ? "PRIVATE TEST SCORES" : "OFFICIAL SCORES ONLY"}</span>
      </div>
      <div className="play-v2__metrics">
        <div><span>DAILY AVERAGE</span><strong>{(published || ownerTest) && average !== null ? average : "—"}</strong><small>/100</small></div>
        <div><span>COMPLETED</span><strong>{published || ownerTest ? completed : "—"}</strong><small>{ownerTest ? "test games" : "official games"}</small></div>
        <div><span>DAILY WINS</span><strong>{dailyWins ?? "—"}</strong><small>first-place finishes</small></div>
      </div>
      {ownerTest ? <p className="play-v2__muted">Your server-saved test results reset from view at launch; they never count toward public NBA standings.</p> : !published ? <p className="play-v2__muted">Your NBA scores will appear here after official Daily results are enabled. Private previews do not count.</p> : null}
    </section>

    {owner && !published ? <section className="nba-games-hub__owner-tools" aria-label="Historical owner preview catalog">
      <button type="button" className="nba-games-hub__owner-toggle"
        onClick={() => setShowOwnerCatalog(open => !open)} aria-expanded={showOwnerCatalog}>
        Daily Test Catalog <span>{showOwnerCatalog ? "HIDE" : "SHOW ALL NINE"} ↗</span>
      </button>
      {showOwnerCatalog ? <div className="nba-games-hub__catalog">
        {dailyGameOrder.map(game => (
          <Link key={game} to={previewRoute(game)}>
            <span>{NBA_DAILY_GAME_LABELS[game]}</span>
            <small>{NBA_DAILY_WEIGHTS[game]}× WEIGHT · PREVIEW ↗</small>
          </Link>
        ))}
      </div> : null}
    </section> : null}
  </div>;
}
