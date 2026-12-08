import { settleCfbPostseason } from "./cfbPostseason.ts";
import { refreshCfbPostseasonFeed } from "./cfbPostseasonFeed.ts";
import { createClient } from "npm:@supabase/supabase-js@2.110.7";
import {
  footballSlateUnavailableMessage,
  normalizeFootballEvent,
  normalizeFootballFinalResult,
  normalizeFootballSlate,
} from "./normalize.ts";
import { buildFootballWeekPreview, footballWeekEspnDateQueries, footballWeekRange } from "./week.ts";

type Json = Record<string, any>;
type FootballLeague = "nfl" | "college-football";

const schedulerHeader = "x-octagon-scheduler-token";
const headers = {
  "Access-Control-Allow-Origin": Deno.env.get("OCTAGON_APP_ORIGIN") ?? "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...headers, "Content-Type": "application/json" } });

async function fetchEspnScoreboardDate(
  sportPath: string,
  group: string,
  league: FootballLeague,
  dateQuery: string,
) {
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const response = await fetch(`https://site.web.api.espn.com/apis/site/v2/sports/${sportPath}/scoreboard?dates=${dateQuery}&limit=200${group}`);
    if (response.ok) {
      const payload = await response.json();
      return Array.isArray(payload?.events) ? payload.events as Json[] : [];
    }

    const retryable = response.status === 429 || response.status >= 500;
    if (!retryable || attempt === 3) {
      throw new Error(`football ESPN ${league} schedule request failed for ${dateQuery} (${response.status})`);
    }
    await new Promise((resolve) => setTimeout(resolve, attempt * 250));
  }
  return [] as Json[];
}

async function fetchEspnWeekEvents(weekStart: string, league: FootballLeague) {
  const sportPath = league === "nfl" ? "football/nfl" : "football/college-football";
  const group = league === "college-football" ? "&groups=80" : "";
  const dateQueries = footballWeekEspnDateQueries(weekStart);
  const events: Json[] = [];
  for (const dateQuery of dateQueries) {
    events.push(...await fetchEspnScoreboardDate(sportPath, group, league, dateQuery));
  }
  return events;
}

async function fetchEspnEventSummary(eventId: string, league: FootballLeague) {
  const sportPath = league === "nfl" ? "football/nfl" : "football/college-football";
  const response = await fetch(`https://site.web.api.espn.com/apis/site/v2/sports/${sportPath}/summary?event=${eventId}`);
  if (!response.ok) throw new Error(`football ESPN ${league} summary request failed (${response.status})`);
  return response.json();
}

function footballSourceIdentity(boutId: string) {
  const match = /^football-(nfl|college-football)-(\d+)$/.exec(boutId);
  if (!match) return null;
  return { league: match[1] as FootballLeague, eventId: match[2] };
}

async function recordFootballFinal(admin: any, finalResult: Json) {
  const recorded = await admin.rpc("record_football_pick_final", {
    p_league: finalResult.league,
    p_home_team_slug: finalResult.home_team_slug,
    p_away_team_slug: finalResult.away_team_slug,
    p_home_final_score: finalResult.home_final_score,
    p_away_final_score: finalResult.away_final_score,
  });
  if (recorded.error) throw recorded.error;
  return recorded.data;
}

async function settleScheduledFootballFinals(admin: any) {
  const current = await admin.rpc("get_current_pick_event", { p_sport: "football" });
  if (current.error) throw current.error;

  const event = current.data && typeof current.data === "object" ? current.data as Json : null;
  const bouts = Array.isArray(event?.bouts) ? event.bouts as Json[] : [];
  const now = Date.now();
  const pendingBouts = bouts.filter((bout) => {
    if (bout?.included_in_picks === false || bout?.result_status !== "pending") return false;
    const locksAt = typeof bout?.locks_at === "string" ? Date.parse(bout.locks_at) : Number.NaN;
    return Number.isFinite(locksAt) && locksAt <= now;
  });

  if (!pendingBouts.length) return { checked: 0, finalized: 0, pending: 0, failed: 0, failures: [] };

  let checked = 0;
  let finalized = 0;
  let pending = 0;
  const failures: string[] = [];

  for (const bout of pendingBouts) {
    const boutId = String(bout?.bout_id ?? "");
    const source = footballSourceIdentity(boutId);
    if (!source) {
      failures.push(`${boutId}: invalid canonical football source identity`);
      continue;
    }

    checked += 1;
    try {
      const summary = await fetchEspnEventSummary(source.eventId, source.league);
      const finalResult = normalizeFootballFinalResult(summary.header, source.league);
      if (!finalResult) {
        pending += 1;
        continue;
      }
      await recordFootballFinal(admin, finalResult);
      finalized += 1;
    } catch (error) {
      failures.push(`${boutId}: ${error instanceof Error ? error.message : "football final sync failed"}`);
    }
  }

  return { checked, finalized, pending, failed: failures.length, failures };
}

// Shared existing scheduler: retry only pending included games. Claim is
// throttled and the write RPC rechecks the exact staged identity under lock.
async function refreshPendingFootballAts(admin: any) {
  const claimed = await admin.rpc("claim_pending_football_ats_refresh");
  if (claimed.error) throw claimed.error;
  const rows = Array.isArray(claimed.data) ? claimed.data as Json[] : [];
  if (!rows.length) return { checked: 0, resolved: 0 };
  const oddsByLeague = new Map<FootballLeague, Json[]>();
  for (const league of ["nfl", "college-football"] as const) {
    if (rows.some((row) => footballSourceIdentity(String(row.bout_id))?.league === league)) {
      oddsByLeague.set(league, await fetchSpreadEvents(league === "nfl" ? "americanfootball_nfl" : "americanfootball_ncaaf"));
    }
  }
  const scoreboards = new Map<string, Json[]>();
  let resolved = 0;
  for (const row of rows) {
    const source = footballSourceIdentity(String(row.bout_id));
    if (!source) continue;
    try {
      const kickoff = new Date(row.kickoff_at);
      const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(kickoff);
      const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
      const date = part("year") + part("month") + part("day");
      const key = source.league + ":" + date;
      if (!scoreboards.has(key)) {
        const sportPath = "football/" + source.league;
        scoreboards.set(key, await fetchEspnScoreboardDate(sportPath, source.league === "college-football" ? "&groups=80" : "", source.league, date));
      }
      const event = scoreboards.get(key)?.find((item) => String(item.id) === source.eventId);
      if (!event) continue;
      const bout = normalizeFootballEvent(event, oddsByLeague.get(source.league) ?? [], source.league).bouts[0];
      if (bout.bout_id !== row.bout_id || bout.home_team_slug !== row.home_team_slug ||
          bout.away_team_slug !== row.away_team_slug || Date.parse(bout.kickoff_at) !== Date.parse(row.kickoff_at)) continue;
      const saved = await admin.rpc("record_pending_football_ats_refresh", {
        p_draft_id: row.draft_id, p_bout_id: bout.bout_id, p_home_team_slug: bout.home_team_slug,
        p_away_team_slug: bout.away_team_slug, p_kickoff_at: bout.kickoff_at,
        p_spread_home: bout.spread_home, p_spread_source: bout.spread_source, p_spread_updated_at: bout.spread_updated_at,
      });
      if (saved.error) throw saved.error;
      if (saved.data === true) resolved += 1;
    } catch {
      // No source or mismatched event: leave pending for the next bounded retry.
      console.warn("Football ATS retry deferred", String(row.bout_id));
    }
  }
  return { checked: rows.length, resolved };
}

async function stageFootballEvents(admin: any, events: Json[]) {
  let draftId: string | null = null;
  for (const event of events) {
    const staged = await admin.rpc("stage_pick_event_draft", { p_payload: event });
    if (staged.error) throw staged.error;
    draftId = staged.data;
  }
  return draftId;
}

async function cacheFootballTeamAssets(admin: any, events: Json[]) {
  const assets = events.flatMap((event) => {
    const bout = event?.bouts?.[0] ?? {};
    return [
      { team_slug: bout.home_team_slug, team_name: bout.red_fighter_name, league: event.league, logo_url: bout.home_team_logo_url },
      { team_slug: bout.away_team_slug, team_name: bout.blue_fighter_name, league: event.league, logo_url: bout.away_team_logo_url },
    ];
  }).filter((asset) => asset.team_slug && asset.team_name && /^https:\/\//.test(String(asset.logo_url ?? "")));
  if (!assets.length) return;
  const stored = await admin.rpc("upsert_football_team_assets", { p_assets: assets });
  if (stored.error) throw stored.error;
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response(null, { headers });
  if (request.method !== "POST") return json({ error: "method not allowed" }, 405);

  let input: Json = {};
  try { input = await request.json(); } catch { /* empty input */ }
  const mode = String(input.mode ?? "apply");
  const url = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SECRET_KEY") ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });

  if (mode === "scheduled-finals") {
    const schedulerToken = request.headers.get(schedulerHeader) ?? "";
    const authorized = await admin.rpc("authorize_pick_monitoring_scheduler", { p_token: schedulerToken });
    if (authorized.error || authorized.data !== true) return json({ error: "scheduled football sync authorization required" }, 401);
    try {
      // Time-sensitive postseason notifications must not wait on ESPN or odds providers.
      // Finals detected on this wake are recapped on the next scheduled wake.
      let postseasonNotices;
      try { const notices=await admin.rpc("dispatch_cfb_postseason_notifications_2026");if(notices.error)throw notices.error;postseasonNotices=notices.data; } catch {console.warn("CFB postseason reminders deferred");}
      const result = await settleScheduledFootballFinals(admin);
      // Pending draft odds must not delay or mark the established finals job failed.
      let ats = { checked: 0, resolved: 0 };
      try { ats = await refreshPendingFootballAts(admin); } catch { console.warn("Football pending ATS retry unavailable"); }
      let postseason;
      try { postseason = await settleCfbPostseason(admin, (date) => fetchEspnScoreboardDate("football/college-football", "&groups=80", "college-football", date)); } catch (error) { console.warn("CFB postseason settlement unavailable", error); postseason = { error: "postseason settlement failed" }; }
      let postseasonFeed;
      try { postseasonFeed=await refreshCfbPostseasonFeed(admin,fetchPostseasonMarkets,(date)=>fetchEspnScoreboardDate("football/college-football","&groups=80","college-football",date)); } catch { console.warn("CFB postseason informational feed deferred"); postseasonFeed={error:"feed unavailable"}; }
      return json({ ...result, pending_ats: ats, postseason, postseason_feed:postseasonFeed, postseason_notices:postseasonNotices }, result.failed || "error" in postseason ? 502 : 200);
    } catch (error) {
      return json({ error: error instanceof Error ? error.message : "football final sync failed" }, 502);
    }
  }

  const auth = request.headers.get("Authorization") ?? "";
  const caller = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
  const { data: user } = await caller.auth.getUser(auth.replace(/^Bearer\s+/i, ""));
  if (!user.user) return json({ error: "authentication required" }, 401);
  const { data: owner } = await admin.rpc("is_pick_control_owner", { p_profile_id: user.user.id });
  if (!owner) return json({ error: "pick control owner required" }, 403);

  try {
    if (mode === "week-preview" || mode === "week-apply") {
      const weekStart = String(input.week_start ?? "").trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(weekStart)) return json({ error: "week_start is required" }, 400);
      footballWeekRange(weekStart);

      const [nflEvents, collegeEvents] = await Promise.all([
        fetchEspnWeekEvents(weekStart, "nfl"),
        fetchEspnWeekEvents(weekStart, "college-football"),
      ]);
      const weekPreview = buildFootballWeekPreview(weekStart, nflEvents, collegeEvents);
      if (mode === "week-preview") return json(weekPreview);

      const requestedIds = Array.isArray(input.college_event_ids)
        ? input.college_event_ids.map((value: unknown) => String(value).trim())
        : [];
      if (requestedIds.some((value: string) => !/^\d+$/.test(value)) || new Set(requestedIds).size !== requestedIds.length) {
        return json({ error: "college_event_ids must contain unique ESPN event IDs" }, 400);
      }
      const collegeGameIds = new Set(weekPreview.college_games.map((game) => game.espn_event_id));
      if (requestedIds.some((eventId: string) => !collegeGameIds.has(eventId))) {
        return json({ error: "college selections must come from this week's FBS schedule" }, 400);
      }

      const nflById = new Map(nflEvents.map((event) => [String(event?.id ?? ""), event]));
      const collegeById = new Map(collegeEvents.map((event) => [String(event?.id ?? ""), event]));
      const selectedNflEvents = weekPreview.nfl_games.map((game) => nflById.get(game.espn_event_id)).filter(Boolean) as Json[];
      const selectedCollegeEvents = requestedIds.map((eventId: string) => collegeById.get(eventId)).filter(Boolean) as Json[];
      if (selectedNflEvents.length !== weekPreview.nfl_games.length || selectedCollegeEvents.length !== requestedIds.length) {
        throw new Error("football ESPN weekly schedule changed during staging");
      }
      if (!selectedNflEvents.length && !selectedCollegeEvents.length) return json({ error: "this week has no Football games to stage" }, 400);

      const [nflOdds, collegeOdds] = await Promise.all([
        selectedNflEvents.length ? fetchSpreadEvents("americanfootball_nfl") : Promise.resolve([]),
        selectedCollegeEvents.length ? fetchSpreadEvents("americanfootball_ncaaf") : Promise.resolve([]),
      ]);
      const selectedGames = [
        ...selectedNflEvents.map((espnEvent) => ({ espnEvent, oddsEvents: nflOdds, league: "nfl" })),
        ...selectedCollegeEvents.map((espnEvent) => ({ espnEvent, oddsEvents: collegeOdds, league: "college-football" })),
      ];
      const normalization = normalizeFootballSlate(selectedGames);
      await cacheFootballTeamAssets(admin, normalization.events);
      const draftId = await stageFootballEvents(admin, normalization.events);
      return json({
        draftId,
        staged_game_count: normalization.events.length,
        pending_odds_count: normalization.unavailable.length,
        pending_odds_games: normalization.unavailable,
        ...(normalization.unavailable.length
          ? { warning: footballSlateUnavailableMessage(normalization.unavailable, selectedGames.length) }
          : {}),
        ...weekPreview,
      });
    }

    const league = input.league === "college-football" ? "college-football" : "nfl";
    const eventId = String(input.espn_event_id ?? "").trim();
    if (!/^\d+$/.test(eventId)) return json({ error: "espn_event_id is required" }, 400);
    const oddsSport = league === "nfl" ? "americanfootball_nfl" : "americanfootball_ncaaf";

    const summary = await fetchEspnEventSummary(eventId, league);
    const finalResult = normalizeFootballFinalResult(summary.header, league);
    if (finalResult) {
      if (mode === "preview") return json({ final_preview: finalResult });
      const result = await recordFootballFinal(admin, finalResult);
      return json({ result, final_preview: finalResult });
    }

    const oddsEvents = await fetchSpreadEvents(oddsSport);
    const header = summary.header;
    // The exact ESPN event summary exposes secondary odds through pickcenter.
    if (String(header?.id) === eventId && header?.competitions?.[0] && Array.isArray(summary.pickcenter)) {
      header.competitions[0].odds = summary.pickcenter;
    }
    const event = normalizeFootballEvent(header, oddsEvents, league);
    if (league === "college-football" && Date.parse(event.starts_at) >= Date.parse("2026-12-08T05:00:00Z") && Date.parse(event.starts_at) < Date.parse("2027-02-02T05:00:00Z")) {
      return json({ error: "College postseason matchups belong to Bowl Mania or the CFP bracket, not the weekly ATS slate." }, 409);
    }
    if (mode === "preview") return json({ event_preview: event });
    await cacheFootballTeamAssets(admin, [event]);
    const draftId = await stageFootballEvents(admin, [event]);
    return json({ draftId, event_preview: event });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "football sync failed" }, 502);
  }
});

async function fetchSpreadEvents(oddsSport: "americanfootball_nfl" | "americanfootball_ncaaf") {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch(`https://api.the-odds-api.com/v4/sports/${oddsSport}/odds/?apiKey=${Deno.env.get("THE_ODDS_API_KEY")}&regions=us&markets=spreads&oddsFormat=american`, { signal: AbortSignal.timeout(8000) });
      if (response.ok) {
        const payload = await response.json();
        return Array.isArray(payload) ? payload as Json[] : [];
      }
      if (response.status !== 429 && response.status < 500) break;
    } catch { /* Retry transient network failures without exposing the key. */ }
    if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
  }
  console.warn("Football primary odds unavailable; using exact ESPN contest fallback");
  return [];
}
async function fetchPostseasonMarkets(sport:string,markets:string){
 const key=Deno.env.get("THE_ODDS_API_KEY");if(!key)throw new Error("Odds provider unavailable");
 const response=await fetch(`https://api.the-odds-api.com/v4/sports/${sport}/odds/?apiKey=${encodeURIComponent(key)}&regions=us&markets=${markets}&oddsFormat=american`,{signal:AbortSignal.timeout(8000)});
 if(!response.ok)throw new Error("Postseason market unavailable");
 const payload=await response.json();if(!Array.isArray(payload))throw new Error("Invalid odds response");
 return payload as Json[];
}
