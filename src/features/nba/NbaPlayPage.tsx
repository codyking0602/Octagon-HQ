import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useIdentity } from "../identity/IdentityProvider";
import { CurrentChallengeActions, MatchupsCompact } from "../play/PlayV2Page";
import { challengeCadenceNote } from "../play/challengeCadencePresentation";
import { dailyOfficialDisplayScore } from "../play/DailyTwoGameStatus";
import { useTodayChallengeOverview } from "../play/useTodayChallengeOverview";
import { useTodayChallengeRuntime } from "../play/useTodayChallengeRuntime";
import { canPreviewNbaWhoAmI } from "./NbaWhoAmIOwnerGate";
import {
  NBA_CASUAL_GAME_TYPES, NBA_DAILY_GAME_LABELS, NBA_DAILY_WEIGHTS,
  NBA_GAMES_LAUNCH_DAY, NBA_REGULAR_SEASON_LAST_DAY, nbaCanAccessPublicCasual, nbaCanAccessReleasedGames, nbaCentralDay,
  nbaOwnerPreviewDaily, nbaPublicChallengeSlot, type NbaDailyGame,
} from "./nbaDailySchedule";
import { CasualGames, fullWeek, PlayHeading, periodText, WeeklyFeature, weeklyPeriod } from "../play/PlayNative";
import { PlayRecord } from "../play/PlayRecord";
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
  const { profile } = useIdentity();
  const day = nbaCentralDay();
  const owner = canPreviewNbaWhoAmI(profile);
  const published = nbaCanAccessReleasedGames(day);
  const casualPublic = nbaCanAccessPublicCasual(day);
  const slot = nbaPublicChallengeSlot(day);
  const ownerPreview = nbaOwnerPreviewDaily(day);
  const ownerTest = owner && !published && ownerPreview != null;
  const inauguralDaily = published && slot?.day === "2026-10-29";
  const inauguralDayNumber = day === "2026-10-29" ? 1 : day === "2026-10-30" ? 2 : 3;
  const featured = published ? slot?.gameType : owner ? ownerPreview ?? slot?.gameType : null;
  const [showOwnerCatalog, setShowOwnerCatalog] = useState(false);
  const [params] = useSearchParams();
  const hasRecord = Boolean(profile && day >= NBA_GAMES_LAUNCH_DAY);
  const record = hasRecord && params.get("record") === "1";
  const dailySport = ownerTest ? "nba_preview" : "nba";
  const dailyEnabled = (published || ownerTest) && Boolean(profile?.id);
  const runtime = useTodayChallengeRuntime({
    profileId: profile?.id ?? "signed-out", enabled: dailyEnabled, sport: dailySport,
  });
  const overview = useTodayChallengeOverview({
    profileId: profile?.id ?? "signed-out", enabled: dailyEnabled || record,
    projection: runtime.projection, sport: dailySport,
  });
  const dailyProjection = runtime.projection;
  const dailyGame = (dailyProjection?.gameType as NbaDailyGame | undefined) ?? featured;
  const dailyCompleted = Boolean(dailyProjection?.officialAttempt);
  const dailySaved = !dailyCompleted && Boolean(dailyProjection?.progressRevision);
  const dailyRoute = ownerTest ? "/nba/today?mode=owner-test" : "/nba/today";
  const ownStanding = dailyCompleted && overview.leaderboard?.unlocked ? overview.leaderboard.entries.find(entry => entry.isCurrentUser) : undefined;
  const dailyScore = dailyOfficialDisplayScore(dailyProjection, ownStanding?.normalizedScore);
  const weekly = weeklyPeriod(dailyProjection?.centralDay, dailyProjection?.scheduleVersion) || (!dailyProjection && day >= "2026-12-03");
  const cadenceNote = ownerTest ? null : challengeCadenceNote(dailyProjection?.centralDay ?? slot?.day, dailyProjection?.scheduleVersion ?? (day >= "2026-12-03" && day < "2026-12-07" ? "nba-daily-regular-v3-oct30-public" : undefined));

  return <div className="page play-v2 nba-games-hub" data-sport="nba" data-record={record} data-testid="nba-play-v2-hub">
    <PlayHeading member={hasRecord} record={record} />
    <div className="play-lead">
      {record && profile ? <PlayRecord profileId={profile.id} sport="nba" standings={overview.standings}
        currentDay={dailyProjection?.centralDay} loading={overview.standingsLoading} /> :
      <section className="play-v2__daily" aria-label="Weekly Challenge" data-sport="nba">
        {!dailyGame && <div className="play-v2__section-top">Game of the Week</div>}
        {dailyEnabled && runtime.loading && !dailyProjection ? (
          <p className="play-v2__muted" role="status">Loading the NBA challenge…</p>
        ) : dailyEnabled && !dailyProjection ? (
          <div className="play-v2__error">
            <p>{runtime.error instanceof Error ? runtime.error.message : "The NBA challenge is unavailable."}</p>
            <button type="button" onClick={() => void runtime.refresh()}>TRY AGAIN ↗</button>
          </div>
        ) : dailyGame ? <>
          {dailyProjection && profile ? <CurrentChallengeActions key={dailyProjection.id} projection={dailyProjection}
            leaderboard={overview.leaderboard} loading={overview.leaderboardLoading} retry={overview.refresh} sport={dailySport} controlsId="nba-play-daily-leaders">
            <WeeklyFeature game={dailyGame} title={NBA_DAILY_GAME_LABELS[dailyGame]}
              label={ownerTest ? "PRIVATE OWNER TEST" : dailyCompleted ? "Official result" : dailySaved ? "In progress" : weekly ? undefined : "Official challenge"}
              score={dailyScore} rank={ownerTest ? undefined : ownStanding?.rank}
              note={periodText(dailyProjection.centralDay, fullWeek(dailyProjection.scheduleVersion))}
              action={dailyCompleted ? "View result" : dailySaved ? "Resume challenge" : ownerTest ? "Play owner test" : weekly ? "Play challenge" : "Play current game"}
              onOpen={() => navigate(dailyRoute)} />
          </CurrentChallengeActions> : <WeeklyFeature game={dailyGame} title={NBA_DAILY_GAME_LABELS[dailyGame]}
            action="Play challenge" note={slot ? periodText(slot.day, weekly && day >= "2026-12-07") : "NBA"}
            onOpen={() => navigate(dailyRoute)} />}
          {ownerTest && <p className="play-v2__muted">Owner-only scored rehearsal · not ranked publicly</p>}
          {inauguralDaily ? `NBA launch · day ${inauguralDayNumber} of 3 · closes Oct 31` : null}
          {cadenceNote && dailyProjection && !fullWeek(dailyProjection.scheduleVersion) && <p className="play-v2__muted">{cadenceNote}</p>}
        </> : <>
          <div className="play-v2__daily-row">
            <div className="play-v2__daily-title">
              <h2>{day < NBA_GAMES_LAUNCH_DAY ? "NBA Challenge · October 30" : day > NBA_REGULAR_SEASON_LAST_DAY ? "NBA regular-season challenge is complete" : "NBA Challenge temporarily unavailable"}</h2>
              <span>{day < NBA_GAMES_LAUNCH_DAY
                ? "Official NBA Challenge begins October 30 · every 48 hours"
                 : day > NBA_REGULAR_SEASON_LAST_DAY ? "NBA Casual games remain open year-round" : "Please try again shortly or enjoy NBA Casual while we restore the challenge."}</span>
            </div>
          </div>
          <p className="play-v2__muted">NBA Cup Picks and all nine Casual games are available now.</p>
        </>}
      </section>}
      {profile && <MatchupsCompact sport="nba" />}
    </div>
    {!record && <CasualGames label="Casual Games" games={[
      ...NBA_CASUAL_GAME_TYPES.map(game => ({
        id: game, title: NBA_DAILY_GAME_LABELS[game], disabled: !owner && !casualPublic,
        open: () => navigate(NBA_GAME_ROUTES[game]),
      })),
      { id: "gm-nba", title: "NBA GM", open: () => navigate("/nba/gm") },
    ]} />}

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
