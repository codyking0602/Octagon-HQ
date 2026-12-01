export interface FootballTeam {
  id: string;
  name: string;
  abbreviation: string;
  logoUrl: string;
  homeAway: "home" | "away";
}

export interface NormalizedFootballEvent {
  source: "espn+the-odds-api";
  source_event_key: string;
  source_url: string;
  sport: "football";
  league: string;
  event_kind: "game";
  event_id: string;
  name: string;
  subtitle: string;
  venue: string;
  location: string;
  starts_at: string;
  locks_at: string;
  season: number;
  bouts: Array<{
    bout_id: string;
    position: 1;
    weight_class: string;
    red_fighter_slug: string;
    red_fighter_name: string;
    blue_fighter_slug: string;
    blue_fighter_name: string;
    kickoff_at: string;
    home_team_slug: string;
    away_team_slug: string;
    home_team_logo_url: string;
    away_team_logo_url: string;
    spread_home: number | null;
    spread_source: "the-odds-api" | "espn-draftkings" | null;
    spread_updated_at: string | null;
    card_segment: "main";
    segment_sequence: 1;
    included: true;
  }>;
}

export interface NormalizedFootballFinalResult {
  source: "espn";
  source_event_key: string;
  sport: "football";
  league: string;
  starts_at: string;
  home_team_slug: string;
  away_team_slug: string;
  home_final_score: number;
  away_final_score: number;
}

export type FootballOddsUnavailableReason = "missing-event" | "missing-spread";

export interface FootballSlateSelection {
  espnEvent: Record<string, any>;
  oddsEvents: Record<string, any>[];
  league: string;
}

export interface FootballSlateUnavailableGame {
  matchup: string;
  reason: FootballOddsUnavailableReason;
}

export class FootballOddsUnavailableError extends Error {
  constructor(
    public readonly matchup: string,
    public readonly reason: FootballOddsUnavailableReason,
  ) {
    super(reason === "missing-event"
      ? `The Odds API has no matching event for ${matchup}`
      : `The Odds API has no ATS line for ${matchup}`);
    this.name = "FootballOddsUnavailableError";
  }
}

type Json = Record<string, any>;

function slug(value: string) {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

function teamLogo(team: Json) {
  const value = String(team?.logo ?? team?.logos?.[0]?.href ?? "").trim();
  return /^https:\/\//.test(value) ? value : "";
}

function teamOf(competitor: Json): FootballTeam {
  const team = competitor?.team ?? {};
  const name = String(team.displayName ?? team.shortDisplayName ?? "").trim();
  if (!name || !["home", "away"].includes(competitor?.homeAway)) throw new Error("ESPN game has invalid teams");
  return {
    id: String(team.id ?? ""),
    name,
    abbreviation: String(team.abbreviation ?? ""),
    logoUrl: teamLogo(team),
    homeAway: competitor.homeAway,
  };
}

function gameContext(espnEvent: Json) {
  const competition = espnEvent?.competitions?.[0];
  const competitors = (competition?.competitors ?? []).map((competitor: Json) => ({ competitor, team: teamOf(competitor) }));
  const home = competitors.find((entry: { team: FootballTeam }) => entry.team.homeAway === "home");
  const away = competitors.find((entry: { team: FootballTeam }) => entry.team.homeAway === "away");
  const startsAt = String(competition?.date ?? espnEvent?.date ?? "");
  if (!home || !away || !espnEvent?.id || !Number.isFinite(Date.parse(startsAt))) throw new Error("ESPN game is incomplete");
  return { competition, home, away, startsAt, gameSlug: `${slug(away.team.name)}-${slug(home.team.name)}` };
}

function finalScore(competitor: Json) {
  const raw = competitor?.score;
  if (raw === null || raw === undefined || String(raw).trim() === "") throw new Error("ESPN final score is incomplete");
  const score = Number(raw);
  if (!Number.isInteger(score) || score < 0) throw new Error("ESPN final score is invalid");
  return score;
}

function oddsNameMatches(team: FootballTeam, candidate: unknown) {
  const value = slug(String(candidate ?? ""));
  return value === slug(team.name) || (!!team.abbreviation && value === slug(team.abbreviation));
}

function providerNameMatches(left: unknown, right: unknown) {
  const leftSlug = slug(String(left ?? ""));
  const rightSlug = slug(String(right ?? ""));
  return Boolean(leftSlug && rightSlug && leftSlug === rightSlug);
}

function kickoffMatches(startsAt: string, candidate: unknown) {
  const espnKickoff = Date.parse(startsAt);
  const oddsKickoff = Date.parse(String(candidate ?? ""));
  return Number.isFinite(espnKickoff)
    && Number.isFinite(oddsKickoff)
    && Math.abs(espnKickoff - oddsKickoff) <= 30 * 60 * 1000;
}

function findOddsEvent(oddsEvents: Json[], home: FootballTeam, away: FootballTeam, startsAt: string) {
  // Neutral-site providers may assign opposite home/away designations. Resolve
  // the ESPN home side explicitly; never apply the other team's spread.
  const exact = oddsEvents.flatMap((event) => {
    if (!kickoffMatches(startsAt, event.commence_time)) return [];
    if (oddsNameMatches(home, event.home_team) && oddsNameMatches(away, event.away_team)) {
      return [{ event, espnHomeName: event.home_team }];
    }
    if (oddsNameMatches(home, event.away_team) && oddsNameMatches(away, event.home_team)) {
      return [{ event, espnHomeName: event.away_team }];
    }
    return [];
  });
  if (exact.length) return exact.length === 1 ? exact[0] : undefined;

  const sameKickoffWithOneExactSide = oddsEvents.flatMap((event) => {
    if (!kickoffMatches(startsAt, event.commence_time)) return [];
    const forward = oddsNameMatches(home, event.home_team) || oddsNameMatches(away, event.away_team);
    const reverse = oddsNameMatches(home, event.away_team) || oddsNameMatches(away, event.home_team);
    if (forward === reverse) return [];
    return [{ event, espnHomeName: forward ? event.home_team : event.away_team }];
  });
  return sameKickoffWithOneExactSide.length === 1 ? sameKickoffWithOneExactSide[0] : undefined;
}

export function normalizeFootballFinalResult(espnEvent: Json, league: string): NormalizedFootballFinalResult | null {
  const competition = espnEvent?.competitions?.[0];
  if (competition?.status?.type?.completed !== true) return null;
  const context = gameContext(espnEvent);
  return {
    source: "espn",
    source_event_key: `espn:${espnEvent.id}`,
    sport: "football",
    league: league.toLowerCase(),
    starts_at: new Date(context.startsAt).toISOString(),
    home_team_slug: slug(context.home.team.name),
    away_team_slug: slug(context.away.team.name),
    home_final_score: finalScore(context.home.competitor),
    away_final_score: finalScore(context.away.competitor),
  };
}

// Secondary provider is embedded in the exact ESPN contest, not a guessed
// matchup or a scraped price. Cross-check the favorite and spread magnitude
// before converting to ESPN's canonical home-relative sign.
function espnDraftKingsLine(competition: Json, home: FootballTeam, away: FootballTeam, startsAt: string) {
  const observed = new Date();
  if (Date.parse(startsAt) <= observed.valueOf() || competition?.status?.type?.completed === true ||
      (competition?.status?.type?.state && competition.status.type.state !== "pre")) return null;
  if (!home.id || !away.id || home.id === away.id || !Array.isArray(competition?.odds)) return null;
  const lines = competition.odds.flatMap((odds: Json) => {
    if (String(odds?.provider?.id) !== "41" ||
        String(odds?.provider?.name).replace(/\s/g, "").toLowerCase() !== "draftkings" ||
        typeof odds.spread !== "number" || !Number.isFinite(odds.spread) ||
        Math.abs(odds.spread) > 100 || odds.spread * 2 !== Math.trunc(odds.spread * 2)) return [];
    const details = String(odds.details ?? "").trim();
    if (odds.spread === 0 && /^(PK|PICK(?:'EM)?)$/i.test(details)) {
      if (odds.homeTeamOdds?.favorite === true || odds.awayTeamOdds?.favorite === true) return [];
      return [0];
    }
    const match = /^(.+?)\s+(-\d+(?:\.\d+)?)$/.exec(details);
    if (!match || Number(match[2]) >= 0 || Math.abs(Number(match[2])) !== Math.abs(odds.spread)) return [];
    const homeFavorite = oddsNameMatches(home, match[1]);
    const awayFavorite = oddsNameMatches(away, match[1]);
    if (homeFavorite === awayFavorite) return [];
    if (typeof odds.homeTeamOdds?.favorite === "boolean" && odds.homeTeamOdds.favorite !== homeFavorite) return [];
    if (typeof odds.awayTeamOdds?.favorite === "boolean" && odds.awayTeamOdds.favorite !== awayFavorite) return [];
    return [homeFavorite ? -Math.abs(odds.spread) : Math.abs(odds.spread)];
  });
  if (lines.length !== 1) return null;
  // ESPN scoreboard odds do not always provide a provider update timestamp.
  // This is the observed-at instant, not a fabricated bookmaker timestamp.
  return { point: lines[0] as number, source: "espn-draftkings" as const, observedAt: observed.toISOString() };
}

export function normalizeFootballEvent(espnEvent: Json, oddsEvents: Json[], league: string): NormalizedFootballEvent {
  const context = gameContext(espnEvent);
  const { competition, startsAt, gameSlug } = context;
  const home = context.home.team;
  const away = context.away.team;
  const matchup = `${away.name} at ${home.name}`;

  const match = findOddsEvent(oddsEvents, home, away, startsAt);
  const oddsHomeTeam = String(match?.espnHomeName ?? "").trim();
  const spreads = match?.event?.bookmakers?.flatMap((book: Json) =>
    (book.markets ?? []).filter((market: Json) => market.key === "spreads")
      .map((market: Json) => ({ updated: book.last_update, outcomes: market.outcomes }))) ?? [];
  const usable = spreads.find((market: Json) => Number.isFinite(Date.parse(market.updated)) &&
    market.outcomes?.some((outcome: Json) => providerNameMatches(oddsHomeTeam, outcome.name) && Number.isFinite(outcome.point)));
  const homeLine = usable?.outcomes?.find((outcome: Json) => providerNameMatches(oddsHomeTeam, outcome.name) && Number.isFinite(outcome.point))?.point;
  const line = Number.isFinite(homeLine) && usable
    ? { point: homeLine as number, source: "the-odds-api" as const, observedAt: new Date(usable.updated).toISOString() }
    : espnDraftKingsLine(competition, home, away, startsAt);
  if (!line) throw new FootballOddsUnavailableError(matchup, match ? "missing-spread" : "missing-event");

  const venue = competition?.venue ?? {};
  const address = venue.address ?? {};
  const season = Number(espnEvent?.season?.year ?? new Date(startsAt).getUTCFullYear());
  const kickoffAt = new Date(startsAt).toISOString();
  return {
    source: "espn+the-odds-api", source_event_key: `espn:${espnEvent.id}`,
    source_url: String(espnEvent?.links?.[0]?.href ?? "https://www.espn.com/football/"),
    sport: "football", league: league.toLowerCase(), event_kind: "game",
    event_id: `${league.toLowerCase()}-${gameSlug}-${startsAt.slice(0, 10)}`,
    name: matchup, subtitle: String(espnEvent?.shortName ?? ""),
    venue: String(venue.fullName ?? "TBD"),
    location: [address.city, address.state].filter(Boolean).join(", ") || "TBD",
    starts_at: kickoffAt, locks_at: kickoffAt, season,
    bouts: [{
      bout_id: `football-${league.toLowerCase()}-${espnEvent.id}`, position: 1, weight_class: `${league.toUpperCase()} ATS`,
      red_fighter_slug: slug(home.name), red_fighter_name: home.name,
      blue_fighter_slug: slug(away.name), blue_fighter_name: away.name,
      kickoff_at: kickoffAt,
      home_team_slug: slug(home.name), away_team_slug: slug(away.name),
      home_team_logo_url: home.logoUrl, away_team_logo_url: away.logoUrl,
      spread_home: line.point,
      spread_source: line.source, spread_updated_at: line.observedAt,
      card_segment: "main", segment_sequence: 1, included: true,
    }],
  };
}

function normalizeFootballPendingEvent(espnEvent: Json, league: string): NormalizedFootballEvent {
  const context = gameContext(espnEvent);
  const { competition, startsAt, gameSlug } = context;
  const home = context.home.team;
  const away = context.away.team;
  const matchup = `${away.name} at ${home.name}`;
  const venue = competition?.venue ?? {};
  const address = venue.address ?? {};
  const season = Number(espnEvent?.season?.year ?? new Date(startsAt).getUTCFullYear());
  const kickoffAt = new Date(startsAt).toISOString();

  return {
    source: "espn+the-odds-api", source_event_key: `espn:${espnEvent.id}`,
    source_url: String(espnEvent?.links?.[0]?.href ?? "https://www.espn.com/football/"),
    sport: "football", league: league.toLowerCase(), event_kind: "game",
    event_id: `${league.toLowerCase()}-${gameSlug}-${startsAt.slice(0, 10)}`,
    name: matchup, subtitle: String(espnEvent?.shortName ?? ""),
    venue: String(venue.fullName ?? "TBD"),
    location: [address.city, address.state].filter(Boolean).join(", ") || "TBD",
    starts_at: kickoffAt, locks_at: kickoffAt, season,
    bouts: [{
      bout_id: `football-${league.toLowerCase()}-${espnEvent.id}`, position: 1, weight_class: `${league.toUpperCase()} ATS`,
      red_fighter_slug: slug(home.name), red_fighter_name: home.name,
      blue_fighter_slug: slug(away.name), blue_fighter_name: away.name,
      kickoff_at: kickoffAt,
      home_team_slug: slug(home.name), away_team_slug: slug(away.name),
      home_team_logo_url: home.logoUrl, away_team_logo_url: away.logoUrl,
      spread_home: null, spread_source: null, spread_updated_at: null,
      card_segment: "main", segment_sequence: 1, included: true,
    }],
  };
}

export function normalizeFootballSlate(selections: FootballSlateSelection[]) {
  const events: NormalizedFootballEvent[] = [];
  const unavailable: FootballSlateUnavailableGame[] = [];

  for (const selection of selections) {
    try {
      events.push(normalizeFootballEvent(selection.espnEvent, selection.oddsEvents, selection.league));
    } catch (error) {
      if (!(error instanceof FootballOddsUnavailableError)) throw error;
      unavailable.push({ matchup: error.matchup, reason: error.reason });
      events.push(normalizeFootballPendingEvent(selection.espnEvent, selection.league));
    }
  }

  return { events, unavailable };
}

export function footballSlateUnavailableMessage(unavailable: FootballSlateUnavailableGame[], selectedGameCount: number) {
  const matchups = unavailable.map((game) => game.matchup).join("; ");
  return `Verified providers have not posted ATS for ${unavailable.length} of ${selectedGameCount} selected games yet. The slate was staged with those lines pending: ${matchups}. Pending lines retry automatically before publication.`;
}
