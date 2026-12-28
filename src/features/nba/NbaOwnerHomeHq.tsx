import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { NBA_REGULAR_SEASON_LAST_DAY, nbaCanAccessReleasedGames, nbaCentralDay,
  nbaPublicChallengeSlot, NBA_DAILY_GAME_LABELS } from "./nbaDailySchedule";
import { PicksEntry, WeeklyRow } from "../home/HomeEntries";
import type { Scorecard } from "../home/homePicks";
import { loadNbaHomePicks } from "./nbaHomePicks";
import { NBA_CUP_HOME_END, nbaCupHomeVisible } from "./nbaHomeSeason";
import { CUP_BRACKET_LOCK_AT, CUP_GROUP_FINAL_AT } from "./nbaCup2026";
import { useTodayChallengeRuntime } from "../play/useTodayChallengeRuntime";
import { useTodayChallengeOverview } from "../play/useTodayChallengeOverview";

import { nbaSpotlightWeekLabel, readVerifiedNbaWeekly, type NbaWeeklySpotlight } from "./nbaWeeklySpotlight";
import { CenterStage } from "../home/spotlight/CenterStage";
import { SpotlightPortrait } from "../home/spotlight/SpotlightPortrait";
import { nbaTeamColor, nbaTeamLogoSrc, nbaTeamSecondaryColor } from "./nbaTeamBranding";
import { NBA_FUTURES_LOCK_AT, NBA_TEAMS } from "./nbaFutures";
import type { CSSProperties } from "react";
import "../../styles/nba-owner-home.css";

export function NbaOwnerHomeHq({ profileId, signedIn, chooser, hideChampionship = false }: { profileId: string; signedIn: boolean; chooser?: React.ReactNode; hideChampionship?: boolean }) {
  const [card, setCard] = useState<Scorecard | null>(null);
  const [picksVisible, setPicksVisible] = useState(() => nbaCupHomeVisible());
  const [weekly, setWeekly] = useState<NbaWeeklySpotlight | null>(null);
  const playerTeamId = weekly?.player.teamId ?? NBA_TEAMS.find(team=>team.name===weekly?.player.team)?.id;
  const day = nbaCentralDay();
  const publishedDaily = nbaCanAccessReleasedGames(day);
  const officialSlot = publishedDaily ? nbaPublicChallengeSlot(day) : null;
  const dailyType = officialSlot?.gameType;
  const dailyEnabled = Boolean(dailyType);
  // Home reflects public official Daily only. Owner rehearsals remain isolated on
  // their explicit test route and cannot be mistaken for ranked NBA results.
  const daily = useTodayChallengeRuntime({
    profileId, enabled: signedIn && dailyEnabled, sport: "nba",
  });
  const dailyOverview = useTodayChallengeOverview({
    profileId, enabled: signedIn && dailyEnabled,
    projection: daily.projection, sport: "nba",
  });

  useEffect(() => {
    let timer: number | undefined;
    const refresh = () => {
      window.clearTimeout(timer);
      const now = Date.now();
      setPicksVisible(nbaCupHomeVisible(now));
      if (now < NBA_CUP_HOME_END) timer = window.setTimeout(refresh, Math.min(NBA_CUP_HOME_END - now, 2 ** 31 - 1));
    };
    refresh();
    document.addEventListener("visibilitychange", refresh);
    return () => { window.clearTimeout(timer); document.removeEventListener("visibilitychange", refresh); };
  }, []);
  useEffect(() => {
    if (!signedIn || !picksVisible) return;
    let revision = 0;
    let timer: number | undefined;
    let lastRead = 0;
    function refresh() {
      const request = ++revision;
      lastRead = Date.now();
      void loadNbaHomePicks(profileId).then(value => {
        if (request === revision) setCard(value);
      }).catch(() => {
        if (request === revision) setCard({
          label: "Basketball picks", headline: "Picks unavailable", detail: "Open Picks to retry",
        });
      });
      window.clearTimeout(timer);
      const next = [Date.parse(NBA_FUTURES_LOCK_AT), CUP_GROUP_FINAL_AT, CUP_BRACKET_LOCK_AT]
        .find(at => at > lastRead);
      if (next && next - lastRead < 2 ** 31) timer = window.setTimeout(refresh, next - lastRead);
    }
    function resume() {
      if (document.visibilityState === "visible" && Date.now() - lastRead > 60_000) refresh();
    }
    refresh();
    document.addEventListener("visibilitychange", resume);
    return () => {
      revision++;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [profileId, signedIn, picksVisible]);
  useEffect(() => {
    let live = true;
    void fetch("/nba-weekly/active.json", { cache: "no-store" })
      .then(r => r.ok ? r.json() : null)
      .then(raw => { if (live) setWeekly(readVerifiedNbaWeekly(raw)); })
      .catch(() => { if (live) setWeekly(null); });
    return () => { live = false; };
  }, []);

  const seasonContext = weekly?.team.seasonRecord && weekly.team.conference && weekly.team.conferenceSeed
    ? `${weekly.team.seasonRecord} overall · #${weekly.team.conferenceSeed} ${weekly.team.conference}` : null;
  const dailyLink = dailyEnabled ? "/nba/today" : "/nba";
  const game = daily.projection?.gameType ?? dailyType;
  const dailyLabel = game && game in NBA_DAILY_GAME_LABELS
    ? NBA_DAILY_GAME_LABELS[game as keyof typeof NBA_DAILY_GAME_LABELS] : "Basketball games";
  return (
    <>
      <section className="hn-sport" data-sport="nba" data-home-section="nba-hq" aria-label="Basketball HQ">
        <header className="hn-heading">
          <div className="hn-choice"><h2>Basketball HQ</h2>{chooser}</div>
          <span>NBA · 2026–27</span>
        </header>
        <div className="hn-layout">
          <div className="hn-entries">
            {picksVisible && <PicksEntry sport="nba" signedIn={signedIn} to="/nba/picks" standings={Date.now() < Date.parse(NBA_FUTURES_LOCK_AT) ? "/nba/picks" : "/nba/cup"}
              card={!signedIn ? { label: "Basketball picks", headline: "View competition", detail: "Sign in to make picks", value: "Open" }
                : card ?? { label: "Basketball picks", headline: "Loading picks", detail: "Checking results" }} /> }
            <WeeklyRow sport="nba" profileId={profileId} title={dailyLabel} to={dailyLink}
              publishedGame={game} projection={daily.projection} leaderboard={dailyOverview.leaderboard}
              standings={dailyOverview.standings} loading={daily.loading} error={!!daily.error}
              unavailable={!dailyEnabled ? day > NBA_REGULAR_SEASON_LAST_DAY ? "Season complete" : "Starts Oct 29" : undefined} />
          </div>
          <div className="hn-features">
            {weekly ? (
              <CenterStage
                key={weekly.player.profileUrl}
                sport="nba"
                label="NBA Player Spotlight"
                name={weekly.player.name}
                profile={{ href: weekly.player.profileUrl }}
                portraitLabel={`Open ${weekly.player.name} player profile`}
                portrait={<SpotlightPortrait key={weekly.player.headshotUrl} espn name={weekly.player.name} src={weekly.player.headshotUrl} />}
                team={playerTeamId ?? ""}
                colors={[nbaTeamColor(playerTeamId ?? ""), nbaTeamSecondaryColor(playerTeamId ?? "")]}
                logo={nbaTeamLogoSrc(playerTeamId ?? "")}
                identity={`${weekly.player.team} · ${weekly.player.position}`}
                context={`${nbaSpotlightWeekLabel(weekly.weekStart, weekly.weekEnd)} · ${weekly.player.gamesPlayed} GAMES · WEEKLY AVG`}
                stats={weekly.player.stats}
                video={weekly.player.highlightUrl}
                channel={weekly.player.channelUrl}
              />
            ) : (
              <section className="hn-pending" aria-label="NBA Player Spotlight">Player Spotlight pending</section>
            )}
            {weekly ? (
              <a className="hn-feature hn-basketball" href={weekly.team.profileUrl} target="_blank" rel="noreferrer"
                aria-label={`Team of the Week · ${weekly.team.name} · ${weekly.team.record} this week${seasonContext ? ` · ${seasonContext}` : ""} · Team profile`}
                style={{ "--team": nbaTeamColor(weekly.team.teamId) } as CSSProperties}>
                <span className="hn-team">
                  <img className="hn-watermark" src={weekly.team.logoUrl} alt="" loading="lazy" />
                  <img src={weekly.team.logoUrl} alt="" loading="lazy" />
                </span>
                <span className="hn-middle"><span className="hn-label">Team of the week</span>
                  <strong data-long={weekly.team.name.length > 17}>{weekly.team.name}</strong>
                  <small className="hn-weekly-stats">{`${weekly.team.ppg} PPG · ${weekly.team.netMargin} margin`}</small>
                  {seasonContext && <small className="hn-season-context" title="Season standings at weekly publication">{seasonContext}</small>}
                </span>
                <span className="hn-number"><b>{weekly.team.record}</b><small>This week</small></span>
              </a>
            ) : <section className="hn-feature hn-pending">Team of the Week pending</section>}
          </div>
        </div>
      </section>

      {!hideChampionship ? (
      <section className="home-section nba-hq-owner__championship" aria-label="NBA Championship standings">
        <h2>Championship standings</h2>
        <div className="nba-hq-owner__championship-kicker">BASKETBALL CHAMPIONSHIP · 2026–27</div>
        <div className="nba-hq-owner__championship-hero">
          <div className="nba-hq-owner__championship-honor"><span aria-hidden="true">🏆</span> SCORING PENDING</div>
          <div className="nba-hq-owner__championship-rank">
            <strong>—</strong><span>RANK UNAVAILABLE</span>
          </div>
          <div className="nba-hq-owner__championship-score">
            <strong>—</strong><span>SEASON SCORE</span>
          </div>
        </div>
        <div className="nba-hq-owner__championship-foot">
          <small>Futures results have not settled</small>
          <Link to="/championship/nba">VIEW ALL ↗</Link>
        </div>
      </section>
      ) : null}
    </>
  );
}
