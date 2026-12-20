import { lazy } from "react";
import { createBrowserRouter, Navigate, type RouteObject } from "react-router-dom";
import AppRouteError from "./AppRouteError";
import { AppShell } from "./AppShell";
import { CrownsRouteGate } from "../features/crowns/CrownsAccess";
import { MlbGate } from "../features/mlb/MlbGate";
import { NbaPreviewGate } from "../features/nba/NbaPreviewGate";
import { NbaWhoAmIOwnerGate } from "../features/nba/NbaWhoAmIOwnerGate";
import { NbaCupOwnerGate } from "../features/nba/NbaCupOwnerGate";

const CrownsPage = lazy(() => import("../features/crowns/CrownsPage"));
const HomePage = lazy(() => import("../features/home/HomePage"));
const ChampionshipLeaderboardPage = lazy(() => import("../features/home/ChampionshipLeaderboardPage"));
const ShanesWatchlistPage = lazy(() => import("../features/home/ShanesWatchlistPage"));
const Skcs2026ReviewPage = lazy(() => import("../features/home/Skcs2026ReviewPage"));
const RankingsPage = lazy(() => import("../features/rankings/RankingsPage"));
const FighterProfilePage = lazy(() => import("../features/rankings/FighterProfilePage"));
const IntelligencePage = lazy(() => import("../features/intelligence/IntelligencePage"));
const MemberDirectoryPage = lazy(() => import("../features/members/MemberDirectoryPage"));
const MemberProfilePage = lazy(() => import("../features/members/MemberProfilePage"));
const NotificationCenterPage = lazy(() => import("../features/notifications/NotificationCenterPage"));
const HqImpostorPage = lazy(() => import("../features/impostor/HqImpostorPage"));
const BackRoomPage = lazy(() => import("../features/back-room/BackRoomPage"));
const FootballBackRoomPage = lazy(() => import("../features/back-room/FootballBackRoomPage"));
const FootballTodayChallengePage = lazy(() => import("../features/back-room/FootballTodayChallengePage"));
const FootballWeeklyAuctionCenterPage = lazy(() => import("../features/back-room/FootballWeeklyAuctionCenterPage"));
const FootballWeeklyGmPage = lazy(() => import("../features/back-room/FootballWeeklyGmPage"));
const FootballRankFivePage = lazy(() => import("../features/back-room/FootballRankFivePage"));
const FootballKeepCutPage = lazy(() => import("../features/back-room/FootballKeepCutPage"));
const FootballWavelengthPage = lazy(() => import("../features/back-room/FootballWavelengthPage"));
const FootballBlindResumePage = lazy(() => import("../features/back-room/FootballBlindResumePage"));
const FootballHitTheNumberPage = lazy(() => import("../features/back-room/FootballHitTheNumberPage"));
const FootballFindLeaderPage = lazy(() => import("../features/back-room/FootballFindLeaderPage"));
const FootballDraftRoomPage = lazy(() => import("../features/back-room/FootballDraftRoomPage"));
const FootballWheelPage = lazy(() => import("../features/back-room/FootballWheelPage"));
const FootballHigherLowerPage = lazy(() => import("../features/back-room/FootballHigherLowerPage"));
const FootballGmModePage = lazy(() => import("../features/back-room/FootballGmHeadToHeadPage"));
const FootballGmLongPage = lazy(() => import("../features/back-room/FootballGmLongPage"));
const UfcWheelPage = lazy(() => import("../features/back-room/UfcWheelPage"));
const FootballWeeklyBuildQbPreviewPage = lazy(() => import("../features/back-room/FootballWeeklyBuildQbPreviewPage"));
const FootballWeeklySuperteamPreviewPage = lazy(() => import("../features/back-room/FootballWeeklySuperteamPreviewPage"));
const FootballWeeklySuperteamLabPage = lazy(() => import("../features/back-room/FootballWeeklySuperteamLabPage"));
const FootballWeeklyNflTeamSeasonLabPage = lazy(() => import("../features/back-room/FootballWeeklyNflTeamSeasonLabPage"));
const TodayChallengeHubPage = lazy(() => import("../features/play/TodayChallengeHubPage"));
const PlayV2StatsPage = lazy(() => import("../features/play/PlayV2StatsPage"));
const MemberPlayStatsPage = lazy(() => import("../features/play/PlayV2StatsPage").then((module) => ({ default: module.MemberPlayStatsPage })));
const AverageFanPrototypePage = lazy(() => import("../features/play/AverageFanPrototypePage"));
const BarTriviaCasualPage = lazy(() => import("../features/play/BarTriviaCasualPage"));
const OwnerAverageFanDailyPreviewPage = lazy(() => import("../features/play/OwnerAverageFanDailyPreviewPage"));
const FindLeaderChallengeRoute = lazy(() => import("../features/challenges/FindLeaderChallengeRoute"));
const TodayChallengeGameRoute = lazy(() => import("../features/play/TodayChallengeGameRoute"));
const DailyOnlyGameRoute = lazy(() => import("../features/play/TodayChallengeGameRoute").then((module) => ({
  default: module.DailyOnlyGameRoute,
})));
const WavelengthPage = lazy(() => import("../features/play/WavelengthPage"));
const BlindResumePage = lazy(() => import("../features/play/BlindResumePage"));
const BlindRankPage = lazy(() => import("../features/play/BlindRankPage"));
const KeepCutPage = lazy(() => import("../features/play/KeepCutPage"));
const AuctionPage = lazy(() => import("../features/play/AuctionPage"));
const HitTheNumberPage = lazy(() => import("../features/play/HitTheNumberPage"));
const UfcWhoAmIPage = lazy(() => import("../features/play/UfcWhoAmIPage"));
const FootballWhoAmIPage = lazy(() => import("../features/play/FootballWhoAmIPage"));
const NbaWhoAmIPage = lazy(() => import("../features/play/NbaWhoAmIPage"));
const NbaHitTheNumberPage = lazy(() => import("../features/nba/NbaHitTheNumberPage"));
const NbaFindTheLeaderPage = lazy(() => import("../features/nba/NbaFindTheLeaderPage"));
const NbaHigherLowerPage = lazy(() => import("../features/nba/NbaHigherLowerPage"));
const UfcHigherLowerPage = lazy(() => import("../features/play/UfcHigherLowerPage"));
const NbaMillionairePage = lazy(() => import("../features/nba/NbaMillionairePage"));
const NbaAverageFanPage = lazy(() => import("../features/nba/NbaAverageFanPage"));
const NbaBarTriviaOwnerPreviewPage = lazy(() => import("../features/nba/NbaBarTriviaOwnerPreviewPage"));
const NbaWavelengthPage = lazy(() => import("../features/nba/NbaWavelengthPage"));
const MillionaireCasualPage = lazy(() => import("../features/play/MillionaireCasualPage"));
const FamilyFeudPrototypePage = lazy(() => import("../features/play/FamilyFeudPrototypePage"));
const PicksPage = lazy(() => import("../features/picks/PicksPage"));
const FootballPicksRoute = lazy(() => import("../features/picks/FootballPicksRoute"));
const PicksControlCenterPage = lazy(() => import("../features/picks-control/PicksControlCenterPage"));
const MlbPlayoffsPage = lazy(() => import("../features/mlb/MlbPlayoffsPage"));
const MlbPicksPage = lazy(() => import("../features/mlb/MlbPicksPage"));
const MlbPostseasonRecapPage = lazy(() => import("../features/mlb/MlbPostseasonRecapPage"));
const NbaFuturesPage = lazy(() => import("../features/nba/NbaFuturesPage"));
const NbaCup2026Page = lazy(() => import("../features/nba/NbaCup2026Page"));
const NbaPlayPage = lazy(() => import("../features/nba/NbaPlayPage"));
const NbaGmDevPage = lazy(() => import("../features/nba/NbaGmDevPage"));
const NbaOfficialDailyPage = lazy(() => import("../features/nba/NbaOfficialDailyPage"));
const NbaChampionshipPage = lazy(() => import("../features/nba/NbaChampionshipPage"));
const MlbFeaturedChallengePage = lazy(() => import("../features/mlb/MlbFeaturedChallengePage"));
const MlbSeriesBreakdownPage = lazy(() => import("../features/mlb/MlbSeriesBreakdownPage"));
const WhatsNewPage = lazy(() => import("../features/whats-new/WhatsNewPage"));

export const appRoutes: RouteObject[] = [
  {
    path: "/",
    element: <AppShell />,
    errorElement: <AppRouteError />,
    children: [
      { index: true, element: <HomePage /> },
      { path: "championship/nba", element: <NbaPreviewGate><NbaChampionshipPage /></NbaPreviewGate> },
      { path: "championship/mlb", element: <MlbPostseasonRecapPage /> },
      { path: "championship/:sport", element: <ChampionshipLeaderboardPage /> },
      { path: "fighters-to-watch", element: <ShanesWatchlistPage /> },
      { path: "fighters-to-watch/review/2026", element: <Skcs2026ReviewPage /> },
      { path: "rankings", element: <RankingsPage /> },
      { path: "fighters/:slug", element: <FighterProfilePage /> },
      { path: "intelligence", element: <IntelligencePage /> },
      { path: "members", element: <MemberDirectoryPage /> },
      { path: "members/:memberName", element: <MemberProfilePage /> },
      { path: "members/:memberName/play-stats/:sport", element: <MemberPlayStatsPage /> },
      { path: "notifications", element: <NotificationCenterPage /> },
      { path: "impostor", element: <HqImpostorPage /> },
      { path: "play", element: <TodayChallengeHubPage /> },
      { path: "play/stats", element: <PlayV2StatsPage sport="ufc" /> },
      { path: "play/find-leader", element: <TodayChallengeGameRoute gameType="find_leader" casual={<FindLeaderChallengeRoute />} /> },
      { path: "play/wavelength", element: <TodayChallengeGameRoute gameType="wavelength" casual={<WavelengthPage />} /> },
      { path: "play/blind-resume", element: <TodayChallengeGameRoute gameType="blind_resume" casual={<BlindResumePage />} /> },
      { path: "play/blind-rank", element: <TodayChallengeGameRoute gameType="blind_rank_5" casual={<BlindRankPage />} /> },
      { path: "play/keep-cut", element: <TodayChallengeGameRoute gameType="keep_4_cut_4" casual={<KeepCutPage />} /> },
      { path: "play/auction", element: <AuctionPage /> },
      { path: "play/wheel", element: <UfcWheelPage /> },
      { path: "play/hit-the-number", element: <TodayChallengeGameRoute gameType="hit_the_number" casual={<HitTheNumberPage />} /> },
      { path: "play/20-questions", element: <Navigate to="/play/who-am-i" replace /> },
      { path: "play/who-am-i", element: <TodayChallengeGameRoute gameType="who_am_i" casual={<UfcWhoAmIPage />} /> },
      { path: "play/higher-lower", element: <TodayChallengeGameRoute gameType="higher_lower" casual={<UfcHigherLowerPage />} /> },
      { path: "play/millionaire", element: <TodayChallengeGameRoute gameType="millionaire" casual={<MillionaireCasualPage scope="ufc" accessMode="production" />} /> },
      { path: "play/sports-feud/qa-replay", element: <FamilyFeudPrototypePage scope="ufc" qaReplayDay="2026-09-24" /> },
      { path: "play/sports-feud", element: <TodayChallengeGameRoute gameType="sports_feud" casual={<FamilyFeudPrototypePage scope="ufc" publicCasual />} /> },
      { path: "play/bar-trivia", element: <TodayChallengeGameRoute gameType="bar_trivia" casual={<BarTriviaCasualPage scope="ufc" ownerNote={null} />} /> },
      { path: "play/average-fan", element: <TodayChallengeGameRoute gameType="average_fan" casual={<AverageFanPrototypePage lockedSport="ufc" />} /> },
      { path: "play/average-fan-preview", element: <OwnerAverageFanDailyPreviewPage /> },
      { path: "back-room", element: <BackRoomPage /> },
      { path: "football", element: <FootballBackRoomPage /> },
      { path: "football/play-stats", element: <PlayV2StatsPage sport="football" /> },
      { path: "football/picks", element: <FootballPicksRoute /> },
      { path: "football/today", element: <FootballTodayChallengePage /> },
      { path: "football/weekly-auction", element: <FootballWeeklyAuctionCenterPage /> },
      { path: "football/weekly-gm", element: <FootballWeeklyGmPage /> },
      { path: "football/weekly-gm-test", element: <FootballWeeklyGmPage preview /> },
      {
        path: "football/rank-five",
        element: <DailyOnlyGameRoute dailyRoute="/football/today" casual={<FootballRankFivePage />} />,
      },
      {
        path: "football/keep-cut",
        element: <DailyOnlyGameRoute dailyRoute="/football/today" casual={<FootballKeepCutPage />} />,
      },
      { path: "football/wavelength", element: <FootballWavelengthPage /> },
      { path: "football/blind-resume", element: <FootballBlindResumePage /> },
      { path: "football/hit-the-number", element: <FootballHitTheNumberPage /> },
      { path: "football/find-leader", element: <FootballFindLeaderPage /> },
      { path: "football/draft-room", element: <FootballDraftRoomPage /> },
      { path: "football/wheel", element: <FootballWheelPage /> },
      { path: "football/higher-lower", element: <FootballHigherLowerPage /> },
      { path: "football/gm-mode", element: <FootballGmModePage /> },
      { path: "football/gm-long", element: <FootballGmLongPage /> },
      { path: "football/gm-cfb-preview", element: <Navigate to="/football" replace /> },
      { path: "football/weekly-build-qb-preview", element: <FootballWeeklyBuildQbPreviewPage /> },
      { path: "football/weekly-superteam-preview", element: <FootballWeeklySuperteamPreviewPage /> },
      { path: "football/weekly-auction-lab", element: <FootballWeeklySuperteamLabPage /> },
      { path: "football/weekly-nfl-team-season-lab", element: <FootballWeeklyNflTeamSeasonLabPage /> },
      { path: "football/20-questions", element: <Navigate to="/football/who-am-i" replace /> },
      { path: "football/who-am-i", element: <FootballWhoAmIPage /> },
      { path: "football/millionaire", element: <MillionaireCasualPage scope="football" accessMode="production" /> },
      { path: "football/sports-feud", element: <FamilyFeudPrototypePage scope="football" publicCasual /> },
      { path: "football/bar-trivia", element: <BarTriviaCasualPage scope="football" ownerNote={null} /> },
      { path: "football/average-fan", element: <AverageFanPrototypePage footballOnly /> },
      { path: "picks", element: <PicksPage /> },
      { path: "nba", element: <NbaPreviewGate><NbaPlayPage /></NbaPreviewGate> },
      { path: "nba/gm", element: <NbaGmDevPage /> },
      { path: "nba/gm-dev", element: <Navigate to="/nba/gm" replace /> },
      { path: "nba/today", element: <NbaPreviewGate><NbaOfficialDailyPage /></NbaPreviewGate> },
      { path: "nba/who-am-i", element: <NbaWhoAmIOwnerGate><NbaWhoAmIPage /></NbaWhoAmIOwnerGate> },
      { path: "nba/hit-the-number", element: <NbaWhoAmIOwnerGate><NbaHitTheNumberPage /></NbaWhoAmIOwnerGate> },
      { path: "nba/find-the-leader", element: <NbaWhoAmIOwnerGate><NbaFindTheLeaderPage /></NbaWhoAmIOwnerGate> },
      { path: "nba/higher-lower", element: <NbaWhoAmIOwnerGate><NbaHigherLowerPage /></NbaWhoAmIOwnerGate> },
      { path: "nba/millionaire", element: <NbaWhoAmIOwnerGate><NbaMillionairePage /></NbaWhoAmIOwnerGate> },
      { path: "nba/sports-feud", element: <NbaWhoAmIOwnerGate><FamilyFeudPrototypePage scope="nba" publicCasual /></NbaWhoAmIOwnerGate> },
      { path: "nba/average-fan", element: <NbaWhoAmIOwnerGate><NbaAverageFanPage /></NbaWhoAmIOwnerGate> },
      { path: "nba/bar-trivia", element: <NbaWhoAmIOwnerGate><NbaBarTriviaOwnerPreviewPage publicCasual /></NbaWhoAmIOwnerGate> },
      { path: "nba/wavelength", element: <NbaWhoAmIOwnerGate><NbaWavelengthPage /></NbaWhoAmIOwnerGate> },
      { path: "nba/picks", element: <NbaPreviewGate><NbaFuturesPage /></NbaPreviewGate> },
      { path: "nba/cup", element: <NbaCupOwnerGate><NbaCup2026Page /></NbaCupOwnerGate> },
      { path: "mlb", element: <MlbGate fallback="/"><MlbPlayoffsPage /></MlbGate> },
      { path: "mlb/picks", element: <MlbGate fallback="/picks"><MlbPicksPage /></MlbGate> },
      { path: "mlb/challenge", element: <MlbGate fallback="/play"><MlbFeaturedChallengePage /></MlbGate> },
      { path: "mlb/bar-trivia", element: <Navigate to="/mlb" replace /> },
      { path: "mlb/series/:seriesId", element: <MlbGate fallback="/"><MlbSeriesBreakdownPage /></MlbGate> },
      { path: "picks/control", element: <PicksControlCenterPage /> },
      { path: "picks/setup", element: <Navigate to="/picks/control#setup" replace /> },
      { path: "picks/monitoring", element: <Navigate to="/picks/control#monitoring" replace /> },
      { path: "crowns/*", element: <CrownsRouteGate><CrownsPage /></CrownsRouteGate> },
      { path: "whats-new", element: <WhatsNewPage /> },
      { path: "*", element: <Navigate to="/" replace /> },
    ],
  },
];

export const appRouter = createBrowserRouter(appRoutes);
