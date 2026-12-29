import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { PicksRow } from "./HomeEntries";
import { SeasonalFootballCompetitions, useSeasonalFootballSnapshot } from "./SeasonalFootballCompetitions";
import { footballEditorialFinal, historicalEditorialFinal, matchEditorialPostseason, postseasonEditorialFinal, type EditorialFinal } from "./homeFootballEditorial";
import type { Contest, PostseasonGame } from "../picks/cfbPostseason";
import { Link } from "react-router-dom";
import { useOptionalPlayChallenges } from "../challenges/ChallengeProvider";
import { challengeIsHidden, type PlayChallenge } from "../challenges/challengeModel";
import { challengeSport } from "../challenges/challengeRuntime";
import { CenterStage } from "./spotlight/CenterStage";
import { SpotlightPortrait } from "./spotlight/SpotlightPortrait";
import { footballNflMatchupTeamLogoUrl } from "../picks/footballNflMatchupTeamLogo";
import { footballCfbTeamMediaId } from "../back-room/footballMediaIdentity";
import { footballTeamSchoolMetadataFor } from "../back-room/footballTeamSchoolMetadata";
import { footballCfbSchoolAsset, footballTeamAssets } from "../back-room/footballSubjectAssets";
import type { FootballMatchupBreakdown } from "../picks/footballMatchupBreakdowns";
import { footballMatchupBreakdownsForEvent } from "../picks/footballMatchupBreakdowns";
import { footballPublishedSpotlight, publishedFootballMatchup, mergeFootballWeeklyMatchupBreakdowns, publishedFootballMatchupsForEvent, usePublishedFootballWeek, type PublishedFootballWeek } from "./footballWeeklyPublication";
import { footballDateTimeLabel } from "../picks/footballTime";
import { footballSpotlightForDisplay } from "./footballSpotlightPresentation";
import { footballTeamSportsReferenceUrl, sportsReferenceTeamIdentity } from "./footballTeamSportsReference";
import { footballPlayerSportsReferenceUrl } from "./footballPlayerSportsReference";
import type { PickBout, PickEvent, PickHistory, PickSummary } from "../picks/picksModel";
import { eventPicksLocked, pickProgress, pickRecord } from "../picks/picksModel";
import { picksSeasonStandings } from "../picks/picksSeasonStandings";
import {
  FOOTBALL_BASE_SPOTLIGHT_PAIR_ID,
  FOOTBALL_PLAYER_SPOTLIGHT_PAIRS,
  footballSpotlightScheduleAt,
  footballSpotlightPairAt,
  footballDitkaMemorialIsActive,
  FOOTBALL_DITKA_MEMORIAL_PHOTO,
  FOOTBALL_DITKA_MEMORIAL_SPOTLIGHT,
  type FootballPlayerSpotlight,
  type FootballSpotlightKind,
  type FootballSpotlightPhotoSources,
} from "./footballPlayerSpotlightSchedule";

export { footballSpotlightKindAt } from "./footballPlayerSpotlightSchedule";
export const FOOTBALL_PLAYER_SPOTLIGHTS = FOOTBALL_PLAYER_SPOTLIGHT_PAIRS[0].spotlights;

function normalizedSpotlightPhotoSources(
  sources: FootballSpotlightPhotoSources | Readonly<Partial<Record<FootballSpotlightKind, string | null>>>,
): FootballSpotlightPhotoSources {
  if ("cfb" in sources || "nfl" in sources) {
    return {
      [FOOTBALL_BASE_SPOTLIGHT_PAIR_ID]: sources as Readonly<Partial<Record<FootballSpotlightKind, string | null>>>,
    };
  }
  return sources as FootballSpotlightPhotoSources;
}

const SEMANTIC_TEAM_COLORS: Readonly<Record<string, string>> = {
  aqua: "#008E97",
  black: "#171717",
  blue: "#174A7E",
  brown: "#311D00",
  burgundy: "#5A1414",
  cardinal: "#8C1515",
  cream: "#F5F1E8",
  crimson: "#9E1B32",
  garnet: "#73000A",
  gold: "#D4A72C",
  maize: "#FFCB05",
  gray: "#8A8D8F",
  green: "#0B5D3B",
  maroon: "#5D1725",
  navy: "#041E42",
  orange: "#C65D11",
  purple: "#4F2683",
  red: "#BA0C2F",
  scarlet: "#BB0000",
  silver: "#A5ACAF",
  teal: "#006D75",
  white: "#FFFFFF",
  yellow: "#F9D84A",
};

const TEAM_COLOR_OVERRIDES: Readonly<Record<string, string>> = {
  "Buffalo Bills:blue": "#00338D",
  "Buffalo Bills:red": "#C60C30",
  "Detroit Lions:blue": "#0076B6",
  "New York Giants:blue": "#0B2265",
  "New York Giants:red": "#A71930",
  "Pittsburgh Steelers:black": "#101820",
  "Pittsburgh Steelers:gold": "#FFB612",
  "Cincinnati Bengals:orange": "#FB4F14",
  "Minnesota Vikings:purple": "#4F2683",
  "Minnesota Vikings:gold": "#FFC62F",
  "San Francisco 49ers:red": "#AA0000",
  "San Francisco 49ers:gold": "#B3995D",
  "Tennessee:orange": "#FF8200",
  "LSU:purple": "#461D7C",
  "LSU:gold": "#FDD023",
  "Kansas City Chiefs:red": "#E31837",
  "Kansas City Chiefs:gold": "#FFB81C",
  "Las Vegas Raiders:black": "#000000",
  "New Orleans Saints:black": "#101820",
  "New Orleans Saints:gold": "#D3BC8D",
  "Ole Miss:navy": "#14213D",
  "Oregon:green": "#044520",
  "Oregon:yellow": "#FEE123",
  "Texas:orange": "#BF5700",
  "USC:cardinal": "#990000",
  "USC:gold": "#FFC72C",
};

const HOME_WHITE_LOGO_TEAMS = new Set(["Alabama", "Mississippi State", "Texas"]);
const FOOTBALL_HQ_LOGO_OVERRIDES: Readonly<Record<string, string>> = {
  Oregon: "https://a.espncdn.com/i/teamlogos/ncaa/500-dark/2483.png",
};

function footballPaletteColor(team: string, token: string): string {
  return TEAM_COLOR_OVERRIDES[`${team}:${token}`] ?? SEMANTIC_TEAM_COLORS[token] ?? "#1F4E79";
}

function footballMeaningfulPalette(name: string): string[] {
  const metadata = footballTeamSchoolMetadataFor(name);
  return (metadata?.colors ?? [])
    .map((token) => footballPaletteColor(metadata!.name, token));
}

// CSS color-mix keeps the full official fill; choose a readable foreground
// instead of forcing white lettering onto gold/yellow teams.
function teamPillForeground(hex: string): string {
  const match = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!match) return "#FFFFFF";
  const n = parseInt(match[1], 16);
  const channels = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const value = c / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  const luminance = channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  return luminance > 0.179 ? "#101418" : "#FFFFFF";
}

export function footballHqTeamPresentationFor(name: string) {
  const metadata = footballTeamSchoolMetadataFor(name);
  const canonicalName = metadata?.name ?? name;
  const colors = metadata?.colors ?? [];
  // Canonical metadata is ordered primary first, secondary next. Never flip
  // team fills when weekly GOTW opponents rotate (purple LSU/Vikings, red 49ers).
  const primaryToken = colors[0] ?? "blue";
  const secondaryToken = colors.slice(1).find((token) => token !== primaryToken);
  const color = footballPaletteColor(canonicalName, primaryToken);
  const secondaryColor = secondaryToken ? footballPaletteColor(canonicalName, secondaryToken) : null;

  return {
    color,
    secondaryColor,
    foregroundColor: teamPillForeground(color),
    logoTreatment: HOME_WHITE_LOGO_TEAMS.has(canonicalName) ? "white" as const : "full-color" as const,
    logoInset: canonicalName === "Tennessee",
  };
}

function isCollegeGame(weightClass: string) {
  const value = weightClass.replace(/\s*ATS$/i, "").toUpperCase();
  return value.includes("COLLEGE") || value === "CFB";
}

export function featuredGameForBreakdown(event: PickEvent, breakdownId: string, published: PublishedFootballWeek | null) {
  return event.bouts.find((game) => {
    const isolated = { ...event, bouts: [game] };
    return mergeFootballWeeklyMatchupBreakdowns(
      publishedFootballMatchupsForEvent(isolated, published),
      footballMatchupBreakdownsForEvent(isolated),
    ).some((breakdown) => breakdown.id === breakdownId);
  }) ?? null;
}

function normalizeTeamIdentity(value: string) {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function logoForTeam(game: PickBout | null, team: FootballMatchupBreakdown["teams"][number]) {
  const metadata = footballTeamSchoolMetadataFor(team.name);
  const canonicalName = metadata?.name ?? team.name;
  const logoOverride = FOOTBALL_HQ_LOGO_OVERRIDES[canonicalName];
  if (logoOverride) return logoOverride;
  if (team.logoUrl) return team.logoUrl;

  const canonicalLogo = metadata?.level === "CFB"
    ? footballTeamAssets[footballCfbTeamMediaId(canonicalName)]?.src ?? null
    : null;
  if (!game) return canonicalLogo;
  const aliases = new Set(team.aliases.map(normalizeTeamIdentity));
  const homeSlug = normalizeTeamIdentity(game.homeTeamSlug ?? game.redFighterSlug);
  const awaySlug = normalizeTeamIdentity(game.awayTeamSlug ?? game.blueFighterSlug);
  if (aliases.has(homeSlug)) return game.homeTeamLogoUrl ?? canonicalLogo;
  if (aliases.has(awaySlug)) return game.awayTeamLogoUrl ?? canonicalLogo;
  return canonicalLogo;
}

function fullTeamNameForGame(game: PickBout | null, team: FootballMatchupBreakdown["teams"][number]) {
  if (!game) return team.name;
  const aliases = new Set(team.aliases.map(normalizeTeamIdentity));
  const homeSlug = normalizeTeamIdentity(game.homeTeamSlug ?? game.redFighterSlug);
  const awaySlug = normalizeTeamIdentity(game.awayTeamSlug ?? game.blueFighterSlug);
  const redSlug = normalizeTeamIdentity(game.redFighterSlug);
  const blueSlug = normalizeTeamIdentity(game.blueFighterSlug);

  const matchedSlug = aliases.has(homeSlug) ? homeSlug : aliases.has(awaySlug) ? awaySlug : null;
  if (matchedSlug === redSlug) return game.redFighterName;
  if (matchedSlug === blueSlug) return game.blueFighterName;
  return team.name;
}

/** Home features only the approved weekly slots, not every available sheet.
 * Before a canonical publication exists, use only dated, real legacy matches.
 * One slot per sport is a hard limit in both compact and full Home layouts.
 */
export function featuredFootballGamesForEvent(event: PickEvent | null, published: PublishedFootballWeek | null) {
  if (!event) return [];
  const weekly = publishedFootballMatchupsForEvent(event, published);
  const merged = mergeFootballWeeklyMatchupBreakdowns(weekly, footballMatchupBreakdownsForEvent(event));
  const candidates = published?.cfb || published?.nfl ? merged.slice(0, weekly.length) : merged;
  const seen = new Set<"cfb" | "nfl">();
  return candidates.flatMap((breakdown) => {
    const game = featuredGameForBreakdown(event, breakdown.id, published);
    if (!game) return [];
    const sport = isCollegeGame(game.weightClass) ? "cfb" : "nfl";
    if (seen.has(sport)) return [];
    seen.add(sport);
    return [{ breakdown, game }];
  });
}

/**
 * Keep long school/city names intact while giving nicknames a calmer second line.
 * This works for the live matchup each week, not a hardcoded pair of teams.
 */
function featuredGameTeamLabel(fullName: string, canonicalName: string) {
  const full = fullName.trim();
  const metadata = footballTeamSchoolMetadataFor(canonicalName);
  if (metadata?.level === "CFB") {
    const school = metadata.name;
    if (full.toLowerCase().startsWith(`${school.toLowerCase()} `)) {
      return { name: school, nickname: full.slice(school.length).trim() };
    }
    return { name: full, nickname: "" };
  }
  const lastSpace = full.lastIndexOf(" ");
  if (metadata?.level === "NFL" && lastSpace > 0) {
    return { name: full.slice(0, lastSpace), nickname: full.slice(lastSpace + 1) };
  }
  return { name: full, nickname: "" };
}

/** Resolve the secondary hue from canonical NFL/CFB metadata for every club.
 * Match against the server's player primary so the photo bar never repeats it. */
export function playerSpotlightSecondaryColor(spotlight: FootballPlayerSpotlight): string {
  const palette = footballMeaningfulPalette(spotlight.team);
  if (palette.length < 2) return spotlight.teamColor;
  const rgb = (hex: string) => {
    const value = /^#([0-9a-f]{6})$/i.exec(hex)?.[1];
    return value ? [0, 2, 4].map((offset) => parseInt(value.slice(offset, offset + 2), 16)) : null;
  };
  const primary = rgb(spotlight.teamColor);
  if (!primary) return palette[1];
  let nearest = 0;
  let shortest = Number.POSITIVE_INFINITY;
  palette.forEach((color, index) => {
    const candidate = rgb(color);
    if (!candidate) return;
    const distance = candidate.reduce((sum, value, channel) => sum + (value - primary[channel]) ** 2, 0);
    if (distance < shortest) { nearest = index; shortest = distance; }
  });
  return palette.find((_, index) => index !== nearest) ?? spotlight.teamColor;
}

function PlayerSpotlight({
  spotlight,
  photoSource,
  spotlightKind,
  canManagePhoto,
  onManagePhoto,
  memorial = false,
}: {
  spotlight: FootballPlayerSpotlight;
  photoSource: string | null;
  spotlightKind: FootballSpotlightKind;
  canManagePhoto: boolean;
  memorial?: boolean;
  onManagePhoto?: () => void;
}) {
  const holdTimer = useRef<number | null>(null);
  const managedByHold = useRef(false);
  const profileUrl = footballPlayerSportsReferenceUrl(spotlight.name, spotlightKind);

  function clearHold() {
    if (holdTimer.current !== null) {
      window.clearTimeout(holdTimer.current);
      holdTimer.current = null;
    }
  }

  function beginHold() {
    if (!canManagePhoto || !onManagePhoto) return;
    clearHold();
    holdTimer.current = window.setTimeout(() => {
      holdTimer.current = null;
      managedByHold.current = true;
      onManagePhoto();
    }, 650);
  }

  useEffect(() => clearHold, [spotlight.name, memorial]);

  const secondary = playerSpotlightSecondaryColor(spotlight);
  if (!memorial) {
    const college = spotlightKind === "cfb";
    const team = sportsReferenceTeamIdentity(spotlight.team, college ? "CFB" : "NFL");
    const school = team?.name ?? spotlight.team;
    return (
      <CenterStage
        key={spotlightKind + spotlight.name}
        sport={spotlightKind}
        label="Football Player Spotlight"
        name={spotlight.name}
        profile={{ href: profileUrl }}
        portraitLabel={`Open ${spotlight.name} 2026 ${college ? "college" : "NFL"} player stats`}
        portrait={<SpotlightPortrait key={photoSource} name={spotlight.name} src={photoSource} />}
        portraitEvents={{
          onPointerDown: () => { managedByHold.current = false; beginHold(); },
          onPointerUp: clearHold, onPointerCancel: clearHold, onPointerLeave: clearHold,
          onClick: event => { if (managedByHold.current) { event.preventDefault(); managedByHold.current = false; } },
          onContextMenu: event => { if (canManagePhoto) event.preventDefault(); },
        }}
        team={college ? school : team?.aliases?.[0] ?? spotlight.team}
        colors={[spotlight.teamColor, secondary]}
        logo={college ? footballCfbSchoolAsset(school)?.src : footballNflMatchupTeamLogoUrl(spotlight.team)}
        identity={`${spotlight.team} · ${spotlight.position}`}
        context={spotlight.result}
        stats={spotlight.stats}
        video={spotlight.highlightUrl}
      />
    );
  }

  // Tributes retain their own artwork, dates, copy and remembrance action.
  const initials = spotlight.name.split(/\s+/).map(part => part[0]).join("").slice(0, 2).toUpperCase();
  const photo = photoSource
    ? <img src={photoSource} alt={spotlight.name} loading="lazy" />
    : <span className="football-player-spotlight__placeholder" aria-hidden="true">{initials}</span>;

  return (
    <article
      className="football-player-spotlight football-player-spotlight--memorial"
      aria-label={`In memory of ${spotlight.name}`}
      style={{
        "--player-team-color": spotlight.teamColor,
        "--player-team-secondary": secondary,
      } as CSSProperties}
    >
      <div className="football-player-spotlight__media">{photo}</div>
      <div className="football-player-spotlight__copy">
        <span>IN MEMORY · 1939–2026</span>
        <h3>{spotlight.name}</h3>
        <strong>{spotlight.team.toUpperCase()} · {spotlight.position}</strong>
        <div className="football-player-spotlight__stats" aria-label={`${spotlight.name} career milestones`}>
          {spotlight.stats.map((stat) => (
            <span key={stat.label}><b>{stat.value}</b><small>{stat.label}</small></span>
          ))}
        </div>
        <p className="football-player-spotlight__meta">
          <span>{spotlight.result}</span><span>{spotlight.measurements}</span>
        </p>
        <a href={spotlight.highlightUrl} target="_blank" rel="noreferrer">
          REMEMBER IRON MIKE ↗
        </a>
      </div>
    </article>
  );
}

function TeamMark({
  logoUrl,
  name,
  logoTreatment,
  logoInset,
}: {
  logoUrl: string | null;
  name: string;
  logoTreatment: "full-color" | "white";
  logoInset: boolean;
}) {
  return (
    <span
      className={`football-hq-team-mark${logoUrl ? "" : " is-empty"}${logoTreatment === "white" ? " is-white-logo" : ""}${logoInset ? " has-inset-logo" : ""}`}
      aria-hidden="true"
    >
      {logoUrl ? <img src={logoUrl} alt="" loading="lazy" /> : <b>{name.slice(0, 2).toUpperCase()}</b>}
    </span>
  );
}

function FeaturedGameTeamPill({
  team,
  game,
  presentation,
  name,
  nickname,
  level,
  season,
}: {
  team: FootballMatchupBreakdown["teams"][number];
  game: PickBout | null;
  presentation: ReturnType<typeof footballHqTeamPresentationFor>;
  name: string;
  nickname: string;
  level: "CFB" | "NFL";
  season: number;
}) {
  const url = footballTeamSportsReferenceUrl(team.name, level, season);
  const style = {
    "--team-color": presentation.color,
    "--team-secondary": presentation.secondaryColor ?? presentation.color,
    "--team-foreground": presentation.foregroundColor,
  } as CSSProperties;
  const contents = (
    <>
      <TeamMark logoUrl={logoForTeam(game, team)} name={team.name} logoTreatment={presentation.logoTreatment} logoInset={presentation.logoInset} />
      <span className="football-hq-game-row__team-label">
        <strong>{name}</strong>
        {nickname ? <small>{nickname}</small> : null}
      </span>
    </>
  );
  // Unknown teams are intentionally not sent to guessed/mismatched reference pages.
  return url ? (
    <a
      className="football-hq-game-row__team-pill"
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Open ${season} ${team.name} Sports Reference page`}
      style={style}
    >{contents}</a>
  ) : (
    <div className="football-hq-game-row__team-pill" style={style}>{contents}</div>
  );
}

function FeaturedGameRow({
  event,
  breakdown,
  game,
  season,
  finalScore,
  contest,
  compact = false,
}: {
  event: PickEvent | null;
  breakdown: FootballMatchupBreakdown;
  game: PickBout | null;
  season: number;
  finalScore: EditorialFinal | null;
  contest?: Contest;
  compact?: boolean;
}) {
  const level = (game ? isCollegeGame(game.weightClass) : breakdown.compact?.leagueLabel === "CFB") ? "CFB" : "NFL";
  const label = level === "CFB" ? "COLLEGE GAME OF THE WEEK" : "NFL GAME OF THE WEEK";
  const kickoff = breakdown.kickoffAt ?? game?.locksAt ?? event?.startsAt;
  const kickoffLabel = kickoff && Number.isFinite(Date.parse(kickoff)) ? footballDateTimeLabel(kickoff) : "Kickoff pending";
  const statusLabel = finalScore ? `FINAL · ${finalScore[0]}–${finalScore[1]}`
    : game?.resultStatus === "cancelled" ? "CANCELLED"
      : kickoff && Date.parse(kickoff) <= Date.now() ? "RESULT PENDING" : kickoffLabel;
  const href = `/football/picks?${contest ? `competition=${contest}&` : ""}matchup=${encodeURIComponent(breakdown.id)}`;
  const firstTeam = breakdown.teams[0];
  const secondTeam = breakdown.teams[1];
  const firstPresentation = footballHqTeamPresentationFor(firstTeam.name);
  const secondPresentation = footballHqTeamPresentationFor(secondTeam.name);
  const firstLabel = featuredGameTeamLabel(fullTeamNameForGame(game, firstTeam), firstTeam.name);
  const secondLabel = featuredGameTeamLabel(fullTeamNameForGame(game, secondTeam), secondTeam.name);

  if (compact) {
    const sides = [firstTeam, secondTeam].map((team, i) => {
      const url = footballTeamSportsReferenceUrl(team.name, level, season);
      const brand = i ? secondPresentation : firstPresentation;
      const logo = logoForTeam(game, team);
      const mark = <>
        {logo && <img className="hn-watermark" aria-hidden="true" alt="" src={logo} loading="lazy" />}
        <TeamMark logoUrl={logo} name={team.name} logoTreatment={brand.logoTreatment} logoInset={brand.logoInset} />
      </>;
      return url ? <a className="hn-team" href={url} target="_blank" rel="noopener noreferrer"
        aria-label={`Open ${season} ${team.name} Sports Reference page`}>{mark}</a> : <span className="hn-team">{mark}</span>;
    });
    const names = [firstLabel, secondLabel].map(team => level === "NFL" && team.nickname ? team.nickname : team.name);
    return <article className="hn-feature hn-game" style={{
      "--away": firstPresentation.color, "--home": secondPresentation.color,
    } as CSSProperties}>
      {sides[0]}
      <Link className="hn-middle" to={href}
        aria-label={`Open matchup breakdown for ${breakdown.title}${finalScore ? ` · ${statusLabel}` : ""}`}>
        <span className="hn-label">{level} · Game of the week</span>
        <strong data-long={names.join("").length > 16}>{finalScore ? <span className="hn-team-name" data-winner={finalScore[0] >= finalScore[1]}>{names[0]}</span> : names[0]} <i>{/ at /i.test(breakdown.title) ? "at" : "vs"}</i> {finalScore ? <span className="hn-team-name" data-winner={finalScore[1] >= finalScore[0]}>{names[1]}</span> : names[1]}</strong>
        <small className={finalScore ? "hn-final-score" : undefined}>{finalScore ? <>FINAL · {finalScore[0] >= finalScore[1] ? <b>{finalScore[0]}</b> : finalScore[0]}–{finalScore[1] >= finalScore[0] ? <b>{finalScore[1]}</b> : finalScore[1]}</> : statusLabel}</small>
      </Link>
      {sides[1]}
    </article>;
  }

  return (
    <article className="football-hq-game-row">
      <Link
        className="football-hq-game-row__breakdown-hit"
        to={href}
        aria-label={`Open matchup breakdown for ${breakdown.title}${finalScore ? ` · ${statusLabel}` : ""}`}
      />
      <div className="football-hq-game-row__main">
        <span>{label}</span>
        <div className="football-hq-game-row__teams">
          <FeaturedGameTeamPill team={firstTeam} game={game} presentation={firstPresentation}
            name={firstLabel.name} nickname={firstLabel.nickname} level={level} season={season} />
          <b aria-hidden="true">VS</b>
          <FeaturedGameTeamPill team={secondTeam} game={game} presentation={secondPresentation}
            name={secondLabel.name} nickname={secondLabel.nickname} level={level} season={season} />
        </div>
      </div>
      <div className="football-hq-game-row__meta">
        <strong><svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 3v4M17 3v4M3 10h18" /></svg>{statusLabel}</strong>
        <b aria-hidden="true">BREAKDOWN <span>→</span></b>
      </div>
    </article>
  );
}

/** Count received, actionable Football challenges, not seen/read notifications. */
export function footballOutstandingChallengeCount(
  challenges: readonly PlayChallenge[],
  profileId: string,
  now = Date.now(),
) {
  if (!profileId) return 0;
  return challenges.filter((challenge) => (
    challenge.recipientId === profileId
    && challengeSport(challenge) === "football"
    && challenge.responderResult === null
    && !challenge.completedAt
    && !challenge.declinedAt
    && !challengeIsHidden(challenge, profileId)
    && new Date(challenge.expiresAt).getTime() > now
  )).length;
}

function weekLabel(event: PickEvent) {
  const match = event.name.match(/week(?:\s+of)?\s+(.+)$/i);
  return match ? `WEEK OF ${match[1].toUpperCase()}` : "THIS WEEK";
}

export function FootballHq({
  event,
  selections,
  history,
  summary,
  compactPreview = false,
  chooser,
  profileId,
  videoUrl,
  loading,
  error,
  signedIn,
  dailyChallenge,
  playerPhotoSources = {},
  publishedWeekOverride,
  canManagePlayerPhoto = false,
  onManagePlayerPhoto,
}: {
  event: PickEvent | null;
  selections: Readonly<Record<string, string>>;
  history: PickHistory;
  summary: PickSummary;
  compactPreview?: boolean;
  chooser?: ReactNode;
  profileId?: string;
  videoUrl?: string | null;
  loading: boolean;
  error: string;
  signedIn: boolean;
  dailyChallenge: ReactNode;
  playerPhotoSources?: FootballSpotlightPhotoSources | Readonly<Partial<Record<FootballSpotlightKind, string | null>>>;
  publishedWeekOverride?: { value: PublishedFootballWeek | null | undefined };
  canManagePlayerPhoto?: boolean;
  onManagePlayerPhoto?: () => void;
}) {
  const [spotlightNow, setSpotlightNow] = useState(() => new Date());
  const playChallenges = useOptionalPlayChallenges();
  const incomingFootballChallenges = compactPreview && playChallenges?.activeProfile
    ? footballOutstandingChallengeCount(playChallenges.challenges, playChallenges.activeProfile.id)
    : 0;
  const internalPublished = usePublishedFootballWeek(publishedWeekOverride === undefined);
  const published = publishedWeekOverride ? publishedWeekOverride.value : internalPublished;

  useEffect(() => {
    const timer = window.setInterval(() => setSpotlightNow(new Date()), 1_000);
    return () => window.clearInterval(timer);
  }, []);

  const normalizedPhotoSources = normalizedSpotlightPhotoSources(playerPhotoSources);
  const activePair = footballSpotlightPairAt(spotlightNow, normalizedPhotoSources);
  const activePairPhotos = normalizedPhotoSources[activePair.id] ?? {};
  const spotlightSchedule = footballSpotlightScheduleAt(spotlightNow);
  const scheduledSpotlightKind = spotlightSchedule.kind ?? "nfl";
  const alternateSpotlightKind: FootballSpotlightKind = scheduledSpotlightKind === "cfb" ? "nfl" : "cfb";
  const activeSpotlightKind = !spotlightSchedule.allowAlternate || activePairPhotos[scheduledSpotlightKind]
    ? scheduledSpotlightKind
    : activePairPhotos[alternateSpotlightKind]
      ? alternateSpotlightKind
      : scheduledSpotlightKind;
  const memorial = footballDitkaMemorialIsActive(spotlightNow);
  const publishedSport = published?.[activeSpotlightKind] ?? null;
  const activeSpotlight = footballSpotlightForDisplay(memorial ? FOOTBALL_DITKA_MEMORIAL_SPOTLIGHT
    : publishedSport ? footballPublishedSpotlight(publishedSport)
    : activePair.spotlights[activeSpotlightKind]);
  const activeSpotlightPhoto = memorial ? FOOTBALL_DITKA_MEMORIAL_PHOTO
    : publishedSport ? publishedSport.spotlight.photo_asset_path
    : activePairPhotos[activeSpotlightKind] ?? null;

  const postseasonSnapshot = useSeasonalFootballSnapshot(signedIn ? profileId : undefined, spotlightNow.valueOf());
  const postseasonGames = postseasonSnapshot?.games ?? [];
  const featuredMatchups: { breakdown: FootballMatchupBreakdown; game: PickBout | null; postseason?: PostseasonGame; finalScore: EditorialFinal | null }[] =
    featuredFootballGamesForEvent(event, published ?? null).map(({ breakdown, game }) => ({ breakdown, game, finalScore: footballEditorialFinal(breakdown, game) }));
  // Editorial slots are independent of the weekly ATS slate. Keep the approved
  // publication visible until replaced; postseason results come from the same
  // snapshot as the two existing competition rows, with no extra polling.
  for (const sport of ["cfb", "nfl"] as const) {
    const item = published?.[sport];
    if (!item?.game || !item.breakdown || featuredMatchups.some(({ game }) => game && (isCollegeGame(game.weightClass) ? "cfb" : "nfl") === sport)) continue;
    const breakdown = publishedFootballMatchup(sport, item);
    const postseason = sport === "cfb" ? matchEditorialPostseason(breakdown, postseasonGames) : undefined;
    featuredMatchups.push({ breakdown, game: null, postseason, finalScore: postseason
      ? postseasonEditorialFinal(breakdown, postseason, postseasonGames) : historicalEditorialFinal(breakdown, history) });
  }
  const season = event?.season ?? history?.season ?? new Date().getFullYear();
  // The dated historical memorial remains a distinct editorial exception.
  const playerSpotlight = (memorial || spotlightSchedule.kind !== null) ? (
      <div style={{ opacity: published === undefined && !memorial ? 0 : 1 }}>
        <PlayerSpotlight
          spotlight={activeSpotlight}
          spotlightKind={activeSpotlightKind}
          photoSource={activeSpotlightPhoto}
          memorial={memorial}
          canManagePhoto={!memorial && canManagePlayerPhoto}
          onManagePhoto={memorial ? undefined : onManagePlayerPhoto}
        />
      </div>
  ) : null;
  const postseason = <SeasonalFootballCompetitions profileId={signedIn ? profileId : undefined} now={spotlightNow.valueOf()} snapshot={postseasonSnapshot} />;
  if (compactPreview) {
    return <section className="hn-sport home-sport-hq football-hq--compact-preview" data-sport="football"
      data-testid="home-section" data-home-section="football-hq" aria-label="Football HQ">
      <header className="hn-heading">
        <div className="hn-choice"><h2>FOOTBALL HQ</h2>{chooser}</div>
        <span>{event?.name.match(/week \d+/i)?.[0] ?? "NFL · CFB"}</span>
      </header>
      <div className="hn-layout">
        <div className="hn-entries">
          <PicksRow sport="football" {...{ event, selections, history, summary, loading, error, signedIn, profileId }} />
          {dailyChallenge}
          {postseason}
        </div>
        {(playerSpotlight || featuredMatchups.length > 0) && <div className="hn-features">
          {playerSpotlight}
          {featuredMatchups.map(({breakdown, game, postseason, finalScore}) =>
            <FeaturedGameRow key={breakdown.id} event={event} season={season} breakdown={breakdown} game={game} finalScore={finalScore} contest={postseason?.contest} compact />)}
        </div>}
      </div>
      {incomingFootballChallenges > 0 && <Link className="hn-turn" to="/football#challenge-center">
        Football matchups · {incomingFootballChallenges} pending ›</Link>}
      {videoUrl && <a className="hn-turn" href={videoUrl} target="_blank" rel="noopener noreferrer">Watch event video ↗</a>}
    </section>;
  }

  const progress = pickProgress(event, selections);
  const progressPercent = progress.total ? Math.round(progress.completed / progress.total * 100) : 0;

  const locked = event ? eventPicksLocked(event) : false;
  const standings = picksSeasonStandings(history, "football");
  const standing = standings.find((item) => item.isCurrentUser) ?? null;
  const remaining = Math.max(0, progress.total - progress.completed);
  const status = !signedIn
    ? "SIGN IN TO PLAY"
    : loading && !event
      ? "LOADING"
      : error && !event
        ? "UNAVAILABLE"
        : locked
          ? "PICKS LOCKED"
          : progress.total > 0 && remaining === 0
            ? "PICKS READY"
            : progress.total > 0
              ? `${remaining} PICK${remaining === 1 ? "" : "S"} LEFT`
              : "WAITING FOR SLATE";

  return (
    <section
      className="home-section home-sport-hq home-sport-hq--football home-section--football-hq"
      data-testid="home-section"
      data-home-section="football-hq"
      aria-label="Football HQ"
    >
      <header className="home-sport-hq__heading">
            <div>
              <p className="eyebrow">FOOTBALL HQ</p>
              <h2>This week</h2>
            </div>
            <small>PICKS · COLLEGE · NFL</small>
      </header>
      <section className="surface-card home-event-card home-event-card--compact" aria-label="Football Picks and standing">
        <div className="home-event-card__topline">
          <p className="eyebrow">FOOTBALL PICKS</p>
          <span>{event ? locked ? "LOCKED" : "ACTIVE" : loading ? "LOADING" : error ? "UNAVAILABLE" : "WAITING"}</span>
        </div>
        <div className="home-event-card__picks-grid">
          <div className="picks-progress" aria-label={`${progress.completed} of ${progress.total} football picks completed`}>
            <div>
              <span>YOUR PICKS</span>
              <b>{signedIn && event ? `${progress.completed} OF ${progress.total}` : "—"}</b>
            </div>
            <div className="picks-progress__track" aria-hidden="true"><span style={{ width: `${progressPercent}%` }} /></div>
            <small className="home-event-card__picks-status">{status}</small>
          </div>
          <Link
            className="home-event-card__standing"
            to="/championship/football?tab=picks"
            aria-label="Open Football Championship Picks leaderboard"
          >
            <span>{season} PICKS RECORD</span>
            <b>{signedIn ? pickRecord(summary) : "—"}</b>
            <small>{standing ? `${standing.totalPoints} PTS` : signedIn ? "NO RESULTS YET" : "SIGN IN TO TRACK"}</small>
          </Link>
        </div>
        <Link className="secondary-action" to="/football/picks">OPEN PICKS →</Link>
      </section>

      {dailyChallenge}
      {postseason}

      {playerSpotlight}

      {featuredMatchups.length ? (
        <section className="football-hq-games" aria-label="Football Games of the Week">
          <header>
            <span>TOP GAMES THIS WEEK</span>
            <small>{event ? weekLabel(event) : "THIS WEEK"}</small>
          </header>
          <div className="football-hq-games__list">
            {featuredMatchups.map(({ breakdown, game, postseason, finalScore }) => (
              <FeaturedGameRow
                key={breakdown.id}
                event={event}
                season={season}
                breakdown={breakdown}
                game={game}
                finalScore={finalScore}
                contest={postseason?.contest}
              />
            ))}
          </div>
          <Link className="football-hq-games__schedule" to="/football/picks">VIEW FULL SCHEDULE →</Link>
        </section>
      ) : null}
    </section>
  );
}
