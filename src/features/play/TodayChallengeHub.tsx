import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { NBA_DAILY_GAME_INSTRUCTIONS, type NbaDailyGame } from "../nba/nbaDailySchedule";
import { useIdentity } from "../identity/IdentityProvider";
import { DailyLeaderboardGameResult } from "./DailyLeaderboardGameResult";
import {
  FootballSpecialDailyHubMark,
  footballSpecialDailyStyle,
  footballSpecialDailyThemeForDay,
} from "./footballSpecialDailyTheme";
import { dailyOfficialDisplayScore, dailyTwoGameLeaderboardPublicState, dailyTwoGameSeriesState } from "./DailyTwoGameStatus";
import {
  dailyRankKeepComboStage,
  isDailyRankKeepCombo,
} from "./DailyRankKeepComboStatus";
import { OfficialTodayChallengeContent } from "./OfficialTodayChallengePage";
import OwnerTomorrowAverageFanPreviewEntry from "./OwnerTomorrowAverageFanPreviewEntry";
import type { TodayChallengeSport } from "./todayChallengeRepository";
import { challengeCadenceNote, challengePeriodLabel, isWeeklyChallengePeriod } from "./challengeCadencePresentation";
import { todayChallengeAdapter } from "./todaysChallengeAdapters";
import {
  TodayChallengeRepositoryError,
  type TodayChallengeLeaderboard,
  type TodayChallengeProjection,
} from "./todayChallengeRepository";
import { useTodayChallengeOverview } from "./useTodayChallengeOverview";
import { useTodayChallengeRuntime } from "./useTodayChallengeRuntime";
import "../../styles/football-special-daily.css";

const FootballTodayChallengeResult = lazy(() =>
  import("../back-room/FootballTodayChallengePage").then((module) => ({
    default: module.FootballTodayChallengeResult,
  })),
);

const DailyTwoGameLeaderboardResult = lazy(() =>
  import("./DailyTwoGameLeaderboardResult").then((module) => ({
    default: module.DailyTwoGameLeaderboardResult,
  })),
);
const FootballHigherLowerLeaderboardResult = lazy(() =>
  import("./OfficialFootballHigherLowerDailyView").then((module) => ({
    default: module.FootballHigherLowerLeaderboardResult,
  })),
);
const UfcHigherLowerLeaderboardResult = lazy(() =>
  import("./OfficialUfcHigherLowerDailyView").then((module) => ({
    default: module.UfcHigherLowerLeaderboardResult,
  })),
);
const NbaHigherLowerLeaderboardResult = lazy(() =>
  import("../nba/NbaHigherLowerLeaderboardResult").then((module) => ({
    default: module.NbaHigherLowerLeaderboardResult,
  })),
);

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function dayLabel(day: string) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago",
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(new Date(`${day}T12:00:00Z`));
}

function gameProgress(projection: TodayChallengeProjection) {
  const state = projection.publicState;
  const twoGame = dailyTwoGameSeriesState(projection);
  if (twoGame) return twoGame.complete ? "TWO GAMES COMPLETE" : `GAME ${twoGame.gameNumber} OF 2`;
  const comboStage = dailyRankKeepComboStage(projection);
  if (comboStage === 1) {
    const placed = Array.isArray(state.slots) ? state.slots.filter(Boolean).length : 0;
    return `PART 1 OF 2 · ${placed}/5 PLACED`;
  }
  if (comboStage === 2) {
    const kept = Array.isArray(state.kept) ? state.kept.length : 0;
    const cut = Array.isArray(state.cut) ? state.cut.length : 0;
    return `PART 2 OF 2 · ${kept + cut}/8 CALLS`;
  }

  switch (projection.gameType) {
    case "find_leader":
      return `${Array.isArray(state.eliminated_ids) ? state.eliminated_ids.length : 0}/9 SAFE`;
    case "wavelength":
      return `${Array.isArray(state.guesses) ? state.guesses.length : 0}/4 GUESSES`;
    case "blind_resume":
      return `${Array.isArray(state.results) ? state.results.length : 0}/5 PICKS`;
    case "blind_rank_5":
      return `${Array.isArray(state.slots) ? state.slots.filter(Boolean).length : 0}/5 PLACED`;
    case "keep_4_cut_4": {
      const kept = Array.isArray(state.kept) ? state.kept.length : 0;
      const cut = Array.isArray(state.cut) ? state.cut.length : 0;
      return `${kept + cut}/8 CALLS`;
    }
    case "who_am_i":
      return state.phase === "recovery"
        ? "RECOVERY BOARD"
        : `${Number(state.revealed_count ?? 2)}/10 CLUES`;
    case "millionaire":
      return state.complete === true
        ? "8-QUESTION LADDER COMPLETE"
        : `Q${Number(state.current_question_index ?? 0) + 1} OF 8`;
    case "sports_feud": {
      if (state.complete === true) return "SPORTS FEUD COMPLETE";
      if (state.phase === "fast-money") {
        const fast = state.fast_money && typeof state.fast_money === "object" && !Array.isArray(state.fast_money)
          ? state.fast_money as Record<string, unknown>
          : {};
        return `FAST MONEY · ${Number(fast.answered_count ?? 0)}/5`;
      }
      return `ROUND ${Number(state.main_board_index ?? 0) + 1} OF 2`;
    }
    case "bar_trivia":
      return state.complete === true
        ? "BAR TRIVIA COMPLETE"
        : `Q${Math.min(10, Number(state.index ?? 0) + 1)} OF 10`;
    case "average_fan":
      return state.complete === true
        ? "AVERAGE FAN COMPLETE"
        : `${Array.isArray(state.resolved) ? state.resolved.length : 0}/10 CLEARED`;
    case "higher_lower":
      return state.complete === true
        ? "HIGHER OR LOWER COMPLETE"
        : `Q${Math.min(10, Number(state.index ?? 0) + 1)} OF 10`;
  }
}

export function DailyAnswerDetail({
  entry,
  projection,
  onClose,
  sport,
}: {
  entry: TodayChallengeLeaderboard["entries"][number];
  projection: TodayChallengeProjection;
  onClose: () => void;
  sport: TodayChallengeSport;
}) {
  const navigate = useNavigate();
  const specialTheme = sport === "football"
    ? footballSpecialDailyThemeForDay(projection.centralDay)
    : null;
  const resultProjection: TodayChallengeProjection = {
    ...projection,
    gameType: entry.gameType,
    progressRevision: entry.progressRevision,
    publicState: dailyTwoGameLeaderboardPublicState(entry.publicState, entry.publicResult),
    officialAttempt: {
      nativeScore: entry.nativeScore,
      normalizedScore: entry.normalizedScore,
      completedAt: entry.completedAt,
      publicResult: entry.publicResult,
    },
  };

  const resultView = (
    <div
      className="today-hub-official-result"
      role="dialog"
      aria-label={`${entry.displayName} official challenge result`}
    >
      <header className="today-hub-official-result__header">
        <button type="button" onClick={onClose}>← LEADERBOARD</button>
        <span className="today-hub-official-result__identity">
          <span className="today-hub-official-result__avatar" aria-hidden="true">
            {entry.avatarPhotoData ? <img src={entry.avatarPhotoData} alt="" /> : <b>{entry.initials}</b>}
          </span>
          <span className="today-hub-official-result__identity-copy">
            <strong>{entry.displayName}</strong>
            <small>#{entry.rank} · {entry.normalizedScore}/100</small>
          </span>
        </span>
      </header>
      <div
        className="today-hub-official-result__body official-daily-page"
        style={specialTheme ? footballSpecialDailyStyle(specialTheme) : undefined}
      >
        {specialTheme ? <FootballSpecialDailyHubMark theme={specialTheme} /> : null}
        {(entry.gameType === "find_leader" || entry.gameType === "wavelength" || entry.gameType === "hit_the_number" || entry.gameType === "higher_lower")
          && record(entry.publicResult.daily_series).format_version === "daily-two-game-average-v1" ? (
          <Suspense fallback={<p className="today-hub-empty">Loading two-game result…</p>}>
            <DailyTwoGameLeaderboardResult
              projection={resultProjection}
              resultDetail={entry.resultDetail}
              sport={sport === "nba_preview" ? "nba" : sport}
            />
          </Suspense>
        ) : sport === "football" && entry.gameType === "higher_lower" ? (
          <Suspense fallback={<p className="today-hub-empty">Loading Football comparison results…</p>}>
            <FootballHigherLowerLeaderboardResult
              normalizedScore={entry.normalizedScore}
              answers={entry.resultDetail.answers}
              revealQuestions={entry.resultDetail.reveal_questions}
            />
          </Suspense>
        ) : sport === "ufc" && entry.gameType === "higher_lower" ? (
          <Suspense fallback={<p className="today-hub-empty">Loading UFC comparison results…</p>}>
            <UfcHigherLowerLeaderboardResult
              normalizedScore={entry.normalizedScore}
              answers={entry.resultDetail.answers}
              revealQuestions={entry.resultDetail.reveal_questions}
            />
          </Suspense>
        ) : sport === "nba" && entry.gameType === "higher_lower" ? (
          <Suspense fallback={<p className="today-hub-empty">Loading NBA comparison results…</p>}>
            <NbaHigherLowerLeaderboardResult
              detail={{
                unlocked: Boolean(resultProjection.officialAttempt),
                normalizedScore: entry.normalizedScore,
                answers: entry.resultDetail.answers,
                revealQuestions: entry.resultDetail.reveal_questions,
              }}
            />
          </Suspense>
        ) : entry.gameType === "millionaire" || entry.gameType === "sports_feud" || entry.gameType === "who_am_i" || entry.gameType === "bar_trivia" || entry.gameType === "average_fan" ? (
          <DailyLeaderboardGameResult
            projection={resultProjection}
            resultDetail={entry.resultDetail}
          />
        ) : sport === "football" ? (
          <Suspense fallback={<p className="today-hub-empty">Loading official Football result…</p>}>
            <FootballTodayChallengeResult projection={resultProjection} onExit={onClose} />
          </Suspense>
        ) : (
          <OfficialTodayChallengeContent
            projection={resultProjection}
            busy={false}
            onAdvance={() => {}}
            onNavigate={(route) => navigate(route)}
            onSportsFeudExit={onClose}
          />
        )}
      </div>
    </div>
  );

  return createPortal(resultView, document.body);
}

function DailyLeaderboard({
  leaderboard,
  projection,
  loading,
  sport,
}: {
  leaderboard: TodayChallengeLeaderboard | null;
  projection: TodayChallengeProjection;
  loading: boolean;
  sport: TodayChallengeSport;
}) {
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null);
  const selectedEntry = leaderboard?.entries.find((entry) => entry.profileId === selectedProfileId) ?? null;

  if (loading && !leaderboard) {
    return <p className="today-hub-empty">Loading challenge standings…</p>;
  }
  if (!leaderboard?.unlocked) {
    return <p className="today-hub-empty">Finish the official game to unlock the group leaderboard.</p>;
  }
  if (!leaderboard.entries.length) {
    return <p className="today-hub-empty">No official finishes yet.</p>;
  }
  if (selectedEntry) {
    return (
      <DailyAnswerDetail
        entry={selectedEntry}
        projection={projection}
        onClose={() => setSelectedProfileId(null)}
        sport={sport}
      />
    );
  }

  return (
    <div className="today-hub-leaderboard__rows">
      {leaderboard.entries.map((entry) => (
        <button
          className={`today-hub-leaderboard__row${entry.isCurrentUser ? " is-current" : ""}`}
          key={entry.profileId}
          type="button"
          aria-label={`View ${entry.displayName}'s answers`}
          onClick={() => setSelectedProfileId(entry.profileId)}
        >
          <b>#{entry.rank}</b>
          <strong>{entry.displayName}</strong>
          <small>{entry.normalizedScore}</small>
        </button>
      ))}
    </div>
  );
}

export default function TodayChallengeHub({ sport = "ufc", initialPanel = "challenge" }: { sport?: TodayChallengeSport; initialPanel?: "challenge" | "leaderboard" }) {
  const presentationSport = sport === "nba_preview" ? "nba" : sport;
  const identity = useIdentity();
  const navigate = useNavigate();
  const carouselRef = useRef<HTMLDivElement>(null);
  const [panel, setPanel] = useState<"challenge" | "leaderboard">(initialPanel);
  const signedIn = identity.status === "ready" && Boolean(identity.profile?.id);
  const profileId = identity.profile?.id ?? "signed-out";
  const runtime = useTodayChallengeRuntime({ profileId, enabled: signedIn, sport });
  const overview = useTodayChallengeOverview({
    profileId,
    enabled: signedIn,
    projection: runtime.projection,
    sport,
  });
  const projection = runtime.projection;
  const weekly = isWeeklyChallengePeriod(projection?.centralDay, projection?.scheduleVersion);
  const cadenceNote = sport === "nba_preview" ? null : challengeCadenceNote(projection?.centralDay, projection?.scheduleVersion);
  useEffect(() => {
    if (initialPanel !== "leaderboard" || !projection?.id || !carouselRef.current) return;
    carouselRef.current.scrollLeft = carouselRef.current.clientWidth;
    setPanel("leaderboard");
  }, [initialPanel, projection?.id]);
  const specialTheme = sport === "football" && projection
    ? footballSpecialDailyThemeForDay(projection.centralDay)
    : null;
  const adapter = useMemo(
    () => todayChallengeAdapter(projection?.gameType, sport),
    [projection?.gameType, sport],
  );

  if (!signedIn) {
    return (
      <section className="today-hub-gate" data-sport={sport}>
        <div>
          <p className="eyebrow">WEEKLY CHALLENGE</p>
          <h2>One official game. One first attempt.</h2>
          <p>Sign in to play and save your own progress across devices.</p>
        </div>
        <button type="button" onClick={identity.openDialog}>SIGN IN TO PLAY</button>
      </section>
    );
  }

  if (runtime.loading && !projection) {
    return (
      <section className="today-hub-loading" data-sport={presentationSport} aria-live="polite">
        <span />
        <strong>Loading the official game…</strong>
      </section>
    );
  }

  if (!projection || !adapter) {
    const weeklyAuctionError = sport === "football"
      && runtime.error instanceof TodayChallengeRepositoryError
      && runtime.error.code === "WEEKLY_AUCTION_REQUIRED"
      ? runtime.error
      : null;
    const previewAdapter = weeklyAuctionError?.previewGameType
      ? todayChallengeAdapter(weeklyAuctionError.previewGameType)
      : null;

    if (weeklyAuctionError && previewAdapter && weeklyAuctionError.previewCentralDay) {
      return (
        <section className="today-hub" data-sport={presentationSport} data-game={weeklyAuctionError.previewGameType ?? undefined}>
          <div className="today-hub__carousel" aria-label="Weekly Challenge">
            <button className="today-hub-card" type="button" onClick={() => navigate("/football/today")}>
              <div className="today-hub-card__topline">
                <span>WEEKLY CHALLENGE</span>
                <b>{dayLabel(weeklyAuctionError.previewCentralDay).toUpperCase()}</b>
              </div>
              <div className="today-hub-card__body">
                <small>WEEKLY CHALLENGE</small>
                <h2>{previewAdapter.title}</h2>
                <p>{previewAdapter.footballInstructions}</p>
              </div>
              <em>{previewAdapter.cta.toUpperCase()} →</em>
            </button>
          </div>

        </section>
      );
    }

    return (
      <section className="today-hub-gate is-error" data-sport={presentationSport}>
        <div>
          <p className="eyebrow">WEEKLY CHALLENGE</p>
          <h2>The official game did not load.</h2>
          <p>{runtime.error instanceof Error ? runtime.error.message : "Refresh the official challenge connection and try again."}</p>
        </div>
        <button type="button" onClick={() => void runtime.refresh()}>TRY AGAIN</button>
      </section>
    );
  }

  const completed = Boolean(projection.officialAttempt);
  const ownLeaderboardScore = overview.leaderboard?.entries.find(entry => entry.isCurrentUser)?.normalizedScore;
  const completedScore = dailyOfficialDisplayScore(projection, ownLeaderboardScore);
  const combo = isDailyRankKeepCombo(projection);
  const title = combo ? "Blind Rank + Keep/Cut" : adapter.title;
  const instructions = combo
    ? "Blind Rank five, then immediately Keep 4, Cut 4. Both halves count equally toward one official challenge score."
    : presentationSport === "nba" ? NBA_DAILY_GAME_INSTRUCTIONS[projection.gameType as NbaDailyGame] ?? adapter.instructions
      : sport === "football" ? adapter.footballInstructions : adapter.instructions;
  const cta = combo
    ? dailyRankKeepComboStage(projection) === 2 ? "CONTINUE PART 2" : "START PART 1"
    : adapter.cta.toUpperCase();
  const dailyRoute = sport === "nba_preview" ? "/nba/today?mode=owner-test"
    : sport === "football" ? "/football/today" : sport === "nba" ? "/nba/today" : adapter.dailyRoute;

  const showPanel = (next: "challenge" | "leaderboard") => {
    if (carouselRef.current) carouselRef.current.scrollLeft = next === "leaderboard" ? carouselRef.current.clientWidth : 0;
    setPanel(next);
  };
  return (
    <section
      className="today-hub"
      data-game={projection.gameType}
      data-sport={presentationSport}
      data-special-daily={specialTheme ? "true" : undefined}
      style={specialTheme ? footballSpecialDailyStyle(specialTheme) : undefined}
    >
      <div
        className="today-hub__carousel"
        ref={carouselRef}
        onScroll={() => { const el = carouselRef.current; if (el?.clientWidth) setPanel(el.scrollLeft >= el.clientWidth / 2 ? "leaderboard" : "challenge"); }}
        aria-label="Weekly Challenge and standings"
      >
        <button className={specialTheme ? "today-hub-card is-special-daily" : "today-hub-card"} type="button" onClick={() => navigate(dailyRoute)}>
          <div className="today-hub-card__topline">
            <span>{sport === "nba_preview" ? "NBA OWNER TEST" : "WEEKLY CHALLENGE"}</span>
            <b>{challengePeriodLabel(projection.centralDay, projection.scheduleVersion).toUpperCase()}</b>
          </div>
          {specialTheme ? <FootballSpecialDailyHubMark theme={specialTheme} /> : null}
          <div className="today-hub-card__body">
            <small>
              {completed && projection.officialAttempt
                ? `${sport === "nba_preview" ? "SAVED TEST SCORE" : "OFFICIAL RESULT"} · ${completedScore}`
                : projection.progressRevision > 0
                  ? `SAVED · ${gameProgress(projection)}`
                  : gameProgress(projection)}
            </small>
            <h2>{title}</h2>
            <p>{instructions}</p>
            {cadenceNote ? <small>{cadenceNote}</small> : null}
          </div>
          <em>{completed ? "VIEW SAVED RESULT" : projection.progressRevision > 0 ? "CONTINUE GAME" : weekly ? "PLAY THIS WEEK" : cta} →</em>
          <span className="today-hub-card__swipe">SWIPE FOR STANDINGS →</span>
        </button>
        <div className="today-hub-leaderboard">
          <header><div><p className="eyebrow">CHALLENGE STANDINGS</p><h2>{title}</h2></div>
            <span>{overview.leaderboard?.playerCount ?? 0} PLAYERS</span></header>
          <DailyLeaderboard leaderboard={overview.leaderboard} projection={projection} loading={overview.leaderboardLoading} sport={sport} />
          <small className="today-hub-leaderboard__swipe">← SWIPE FOR THE GAME</small>
        </div>
      </div>
      <div className="today-hub__pager" aria-label="Weekly Challenge carousel controls">
        <button type="button" className={panel === "challenge" ? "is-active" : ""} aria-label="Show challenge game" aria-pressed={panel === "challenge"} onClick={() => showPanel("challenge")}><span>GAME</span></button>
        <button type="button" className={panel === "leaderboard" ? "is-active" : ""} aria-label="Show challenge standings" aria-pressed={panel === "leaderboard"} onClick={() => showPanel("leaderboard")}><span>STANDINGS</span></button>
      </div>

      {presentationSport !== "nba" ? <OwnerTomorrowAverageFanPreviewEntry
        enabled={identity.profile?.canControlPicks === true}
        sport={sport === "football" ? "football" : "ufc"}
        centralDay={projection.centralDay}
        onNavigate={navigate}
      /> : null}

    </section>
  );
}
