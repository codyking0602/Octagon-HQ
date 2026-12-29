import { RankingsReveal } from "../rankings/reveal/RankingsReveal";
import { SkcsFightWeek } from "./SkcsFightWeek";
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useOptionalSport } from "../../app/SportProvider";
import { prioritizedSports, sportsForDisplay, sportNames } from "../../app/sportPriority";
import { useOptionalNotifications } from "../notifications/NotificationProvider";
import { useOptionalPlayChallenges } from "../challenges/ChallengeProvider";
import { challengeIsHidden, type PlayChallenge } from "../challenges/challengeModel";
import { challengeSport } from "../challenges/challengeRuntime";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useIdentity } from "../identity/IdentityProvider";
import { PicksRow, WeeklyRow } from "./HomeEntries";
import { usePicks } from "../picks/PicksProvider";
import { TodayChallengeRepositoryError } from "../play/todayChallengeRepository";
import { todayChallengeAdapter } from "../play/todaysChallengeAdapters";
import { footballSpecialDailyThemeForDay, footballSpecialDailyThemeForCentralToday } from "../play/footballSpecialDailyTheme";
import { useTodayChallengeOverview } from "../play/useTodayChallengeOverview";
import { useTodayChallengeRuntime } from "../play/useTodayChallengeRuntime";
import { allTime } from "../rankings/rankingModel";
import { FootballHq } from "./FootballHq";
import { UfcHomeHonors } from "../picks/UfcHonors";
import type { SportFilter } from "./OwnerChampionshipHome";
import { canViewMlbCloseoutBanner, MLB_CLOSEOUT_BANNER_EXPIRES_AT } from "../mlb/mlbOffseason";
import { NbaOwnerHomeHq } from "../nba/NbaOwnerHomeHq";
import { canPreviewNba } from "../nba/nbaPreviewAccess";
import { canViewMlbPlayoffs } from "../mlb/mlbPlayoffsConfig";
import { useFootballHomeSpotlightPhotos } from "./homeFeatureMedia";
import { needsLegacyFootballSpotlightPhotos, usePublishedFootballWeek } from "./footballWeeklyPublication";
import { dailyRankingSpotlight } from "./homeSpotlightModel";
import { UfcEventDaySpotlight } from "./UfcEventDaySpotlight";
import { HqImpostorHomeCard } from "../impostor/HqImpostorHomeCard";
import "../../styles/home-football-hq.css";
import "../../styles/football-special-daily.css";
import "../../styles/home-ufc-hq.css";
import "../../styles/home-sport-chooser.css";
import "../../styles/home-hq-border-consistency.css";
// The closeout banner is on Home; its CSS must not depend on visiting the archived recap route.
import "../../styles/mlb-season-archive.css";

import "../../styles/home-native.css";

/** Received and unanswered UFC challenges, matching the locked Football header semantics. */
export function outstandingUfcChallengeCount(challenges: readonly PlayChallenge[], profileId: string, now = Date.now()) {
  if (!profileId) return 0;
  return challenges.filter((challenge) => (
    challenge.recipientId === profileId
    && challengeSport(challenge) === "ufc"
    && challenge.responderResult === null
    && !challenge.completedAt
    && !challenge.declinedAt
    && !challengeIsHidden(challenge, profileId)
    && new Date(challenge.expiresAt).getTime() > now
  )).length;
}

export default function HomePage() {
  const identity = useIdentity();
  const location = useLocation();
  const [closeoutVisible, setCloseoutVisible] = useState(() => canViewMlbCloseoutBanner(identity.profile));
  useEffect(() => {
    setCloseoutVisible(canViewMlbCloseoutBanner(identity.profile));
    const remaining = MLB_CLOSEOUT_BANNER_EXPIRES_AT - Date.now();
    if (remaining <= 0) return;
    const timeout = window.setTimeout(() => setCloseoutVisible(false), remaining);
    return () => window.clearTimeout(timeout);
  }, [identity.profile]);
  const navigate = useNavigate();
  const picks = usePicks();
  const playChallenges = useOptionalPlayChallenges();
  const profileId = identity.profile?.id ?? "signed-out";
  const signedIn = Boolean(identity.profile?.id);
  const incomingUfcChallenges = playChallenges?.activeProfile
    ? outstandingUfcChallengeCount(playChallenges.challenges, playChallenges.activeProfile.id)
    : 0;
  const mlbVisible = canViewMlbPlayoffs(identity.profile);
  const nbaVisible = canPreviewNba(identity.profile);
  const sportPreference = useOptionalSport();
  const notifications = useOptionalNotifications();
  const sportOrder = prioritizedSports(notifications && (notifications.pushSportStatus === "ready" || notifications.pushSportStatus === "saving") ? notifications.pushSports : null);
  const visibleOrder = sportsForDisplay(sportOrder, mlbVisible, nbaVisible);
  // Home has its own persisted view, independent of all sport navigation.
  const homeSport = sportPreference?.homeSport ?? "football";
  const ownerSport: SportFilter = (homeSport === "nba" && !nbaVisible) || homeSport === "mlb"
    ? "football" : homeSport;
  const sportControl = useRef<HTMLSelectElement>(null);
  const restoreFocus = useRef(false);
  const setOwnerSport = (next: SportFilter) => {
    restoreFocus.current = true;
    sportPreference?.setHomeSport(next);
  };
  // Changing sport moves the heading. Keep keyboard users at the new selector.
  useLayoutEffect(() => {
    if (restoreFocus.current) sportControl.current?.focus({ preventScroll: true });
    restoreFocus.current = false;
  }, [ownerSport]);
  const selector = <select ref={sportControl} aria-label="Home sport" value={ownerSport}
    onChange={e => setOwnerSport(e.target.value as SportFilter)}>
    <option value="all">All sports</option>
    {visibleOrder.map(s => <option key={s} value={s}>{sportNames[s]}</option>)}
  </select>;
  const chooser = ownerSport === "all" ? null : selector;
  const showFootball = ownerSport === "all" || ownerSport === "football";
  // Home owns one publication subscription while Football is visible. The old
  // ten-photo fan-out is only needed if the published package lacks a sport.
  const publishedFootballWeek = usePublishedFootballWeek(showFootball);
  const footballPlayerPhotos = useFootballHomeSpotlightPhotos(
    undefined, showFootball && needsLegacyFootballSpotlightPhotos(publishedFootballWeek),
  );
  const showUfc = ownerSport === "all" || ownerSport === "ufc";
  const ufcDailyRuntime = useTodayChallengeRuntime({ profileId, enabled: signedIn && showUfc, sport: "ufc" });
  const ufcDailyOverview = useTodayChallengeOverview({
    profileId,
    enabled: signedIn && showUfc,
    projection: ufcDailyRuntime.projection,
    sport: "ufc",
  });
  const footballDailyRuntime = useTodayChallengeRuntime({
    profileId,
    enabled: signedIn && showFootball,
    sport: "football",
  });
  const footballDailyOverview = useTodayChallengeOverview({
    profileId,
    enabled: signedIn && showFootball,
    projection: footballDailyRuntime.projection,
    sport: "football",
  });
  const ufcDailyAdapter = todayChallengeAdapter(ufcDailyRuntime.projection?.gameType, "ufc");
  const footballWeeklyAuctionGate = footballDailyRuntime.error instanceof TodayChallengeRepositoryError
    && footballDailyRuntime.error.code === "WEEKLY_AUCTION_REQUIRED"
    ? footballDailyRuntime.error
    : null;
  const footballDailyAdapter = todayChallengeAdapter(
    footballDailyRuntime.projection?.gameType ?? footballWeeklyAuctionGate?.previewGameType ?? undefined,
    "football",
  );
  const footballDailyGatedPreview = Boolean(
    footballWeeklyAuctionGate?.previewGameType
      && footballWeeklyAuctionGate.previewCentralDay,
  );
  const spotlight = dailyRankingSpotlight(allTime, new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Chicago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date()));
  const currentEvent = picks.event;
  const recordSeason = currentEvent?.season ?? picks.history?.season ?? new Date().getFullYear();
  const ufcDailyChallenge = <WeeklyRow sport="ufc" profileId={profileId}
    title={ufcDailyAdapter?.title ?? "UFC games"} to={ufcDailyAdapter?.dailyRoute ?? "/play"}
    projection={ufcDailyRuntime.projection} leaderboard={ufcDailyOverview.leaderboard}
    standings={ufcDailyOverview.standings} loading={ufcDailyRuntime.loading} error={!!ufcDailyRuntime.error} />;

  const footballDailyTheme = footballDailyRuntime.projection
    ? footballSpecialDailyThemeForDay(footballDailyRuntime.projection.centralDay)
    : footballSpecialDailyThemeForCentralToday();
  const footballDailyChallenge = <WeeklyRow sport="football" profileId={profileId}
    title={footballDailyAdapter?.title ?? "Football games"} to="/football/today"
    publishedGame={footballWeeklyAuctionGate?.previewGameType ?? undefined} preview={footballDailyGatedPreview}
    projection={footballDailyRuntime.projection} leaderboard={footballDailyOverview.leaderboard}
    standings={footballDailyOverview.standings} loading={footballDailyRuntime.loading} error={!!footballDailyRuntime.error} />;

  const footballHq = (
    <FootballHq
      event={picks.footballEvent}
      compactPreview
      chooser={chooser} profileId={profileId} videoUrl={footballDailyTheme?.videoUrl}
      selections={picks.footballSelections}
      history={picks.footballHistory}
      summary={picks.footballSummary}
      loading={picks.loading}
      error={picks.footballHomeError || picks.footballSummaryError || picks.error}
      signedIn={signedIn}
      dailyChallenge={footballDailyChallenge}
      playerPhotoSources={footballPlayerPhotos}
      publishedWeekOverride={{ value: publishedFootballWeek }}
      canManagePlayerPhoto={identity.profile?.canControlPicks === true}
      onManagePlayerPhoto={() => navigate("/picks/control?sport=football#home-spotlight")}
    />
  );

  const ufcHq = (
    <section
      className="hn-sport" data-sport="ufc" data-testid="home-section" data-home-section="ufc-hq" aria-label="UFC HQ">
      <header className="hn-heading">
        <div className="hn-choice"><h2>UFC HQ</h2>{chooser}</div>
        <span>All-time rankings</span>
      </header>
      <div className="hn-layout">
        <div className="hn-entries">
          <PicksRow sport="mma" event={currentEvent} history={picks.history} selections={picks.selections}
            summary={picks.summary} signedIn={signedIn} loading={picks.loading} error={picks.error}
            members={picks.groupProgress} lock={picks.underdogLock} onSignIn={identity.openDialog} />
          {ufcDailyChallenge}
        </div>
        <div className="hn-features">
          <UfcEventDaySpotlight event={currentEvent} history={picks.history} fighters={allTime} fallback={spotlight} />
          <SkcsFightWeek home={{event: currentEvent, history: picks.history, signedIn}} />
        </div>
      </div>
      {incomingUfcChallenges > 0 && <Link className="hn-turn" to="/play#challenge-center">
        UFC matchups · {incomingUfcChallenges} pending ›</Link>}
      {signedIn && <UfcHomeHonors league={picks.history?.league} year={recordSeason} />}
    </section>
  );
  const panels = {
    football: footballHq,
    ufc: ufcHq,
    nba: nbaVisible && <NbaOwnerHomeHq key={profileId} profileId={profileId} signedIn={signedIn}
      chooser={chooser} hideChampionship />,
  };
  return (
    <div className="page home-page home-native home-page--compact-football-preview">
      {!chooser && <div className="hn-heading"><div className="hn-choice"><h2>All sports</h2>{selector}</div></div>}
      {visibleOrder.filter(s => ownerSport === "all" || ownerSport === s).map(s =>
        s !== "mlb" && <Fragment key={s}>{panels[s]}</Fragment>)}
      {identity.ready && <RankingsReveal key={profileId + location.key} />}

      {closeoutVisible ? (
        <section className="mlb-closeout-banner" aria-label="2026 MLB postseason complete">
          <div className="mlb-closeout-banner__copy">
            <small>MLB · 2026 POSTSEASON</small>
            <strong>Season complete</strong>
            <span>Every final championship score is saved in the archive.</span>
          </div>
          <a href="/championship/mlb">VIEW FINAL STANDINGS →</a>
        </section>
      ) : null}

      {ownerSport === "all" && <HqImpostorHomeCard />}
    </div>
  );
}
