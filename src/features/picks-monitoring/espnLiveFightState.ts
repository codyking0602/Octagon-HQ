import { canonicalFightPair, fighterMatch } from "../../../supabase/functions/sync-next-ufc-event/normalization.ts";
import type { MonitoringBout, MonitoringEvent } from "./manualMonitoringRunner.ts";

export const ESPN_UFC_SCOREBOARD_URL = "https://site.web.api.espn.com/apis/site/v2/sports/mma/ufc/scoreboard";

const HOUR_MS = 60 * 60 * 1000;
const EVENT_MATCH_WINDOW_MS = 18 * HOUR_MS;
const FALLBACK_PRELIM_LEAD_MS = 4 * HOUR_MS;
const LIVE_WINDOW_TAIL_MS = 12 * HOUR_MS;

export type EspnLiveFightState = "scheduled" | "live" | "final";

export interface EspnLiveFightObservation {
  bout_id: string;
  state: EspnLiveFightState;
  provider: "espn";
  source_event_id: string;
  source_competition_id: string;
  winner_fighter_slug: string | null;
  /** Only populated when ESPN explicitly identifies a no-winner verdict. */
  explicit_result_status?: "draw" | "no_contest";
  observed_at: string;
}

export interface EspnLiveFightAdapterResult {
  status: "matched" | "unmatched" | "ambiguous" | "invalid";
  source_event_id: string | null;
  observations: EspnLiveFightObservation[];
  diagnostics: string[];
}

type UnknownRecord = Record<string, unknown>;

const asRecord = (value: unknown): UnknownRecord | null => (
  value && typeof value === "object" && !Array.isArray(value)
    ? value as UnknownRecord
    : null
);
const asArray = (value: unknown) => Array.isArray(value) ? value : [];
const text = (value: unknown) => typeof value === "string" ? value.trim() : "";

function competitorName(value: unknown) {
  const competitor = asRecord(value);
  const athlete = asRecord(competitor?.athlete);
  return text(athlete?.fullName) || text(athlete?.displayName);
}

function matchingBout(competition: UnknownRecord, event: MonitoringEvent): MonitoringBout | null {
  const competitors = asArray(competition.competitors).map(asRecord).filter((item): item is UnknownRecord => Boolean(item));
  if (competitors.length !== 2) return null;
  const first = competitorName(competitors[0]);
  const second = competitorName(competitors[1]);
  if (!first || !second) return null;

  const pair = canonicalFightPair(first, second);
  const matches = event.bouts.filter((bout) => (
    canonicalFightPair(bout.red_fighter_name, bout.blue_fighter_name) === pair
    || (
      fighterMatch(bout.red_fighter_name, first)
      && fighterMatch(bout.blue_fighter_name, second)
    )
    || (
      fighterMatch(bout.red_fighter_name, second)
      && fighterMatch(bout.blue_fighter_name, first)
    )
  ));
  return matches.length === 1 ? matches[0] : null;
}

export function competitionState(competition: UnknownRecord): EspnLiveFightState | null {
  const status = asRecord(competition.status);
  const type = asRecord(status?.type);
  const state = text(type?.state).toLowerCase();
  const completed = type?.completed === true;
  if (completed || state === "post") return "final";
  if (state === "in") return "live";
  if (state === "pre") return "scheduled";
  return null;
}

function winnerSlug(competition: UnknownRecord, bout: MonitoringBout, state: EspnLiveFightState) {
  if (state !== "final") return null;
  const winners = asArray(competition.competitors)
    .map(asRecord)
    .filter((item): item is UnknownRecord => Boolean(item?.winner === true));
  if (winners.length !== 1) return null;
  const name = competitorName(winners[0]);
  if (fighterMatch(bout.red_fighter_name, name)) return bout.red_fighter_slug;
  if (fighterMatch(bout.blue_fighter_name, name)) return bout.blue_fighter_slug;
  return null;
}

/**
 * ESPN marks draws and no contests as final without a winner. A missing
 * winner alone is ambiguous, so only trust an explicit provider verdict.
 * Generic "Final" statuses and opaque scorecards must stay unresolved.
 */
export function explicitNonWinnerVerdict(competition: UnknownRecord): "draw" | "no_contest" | null {
  const status = asRecord(competition.status);
  const type = asRecord(status?.type);
  const result = asRecord(competition.result);
  const statusResult = asRecord(status?.result);
  const detail = [
    type?.description, type?.detail, type?.shortDetail,
    result?.description, result?.detail, result?.name, result?.displayName, result?.shortDisplayName,
    statusResult?.name, statusResult?.displayName, statusResult?.shortDisplayName,
  ].map(text).filter(Boolean);
  const normalize = (value: string) => value.toLowerCase()
    .replace(/^(?:final|official(?: result)?|result)\s*[:–—-]\s*/, "")
    .trim();
  const draw = /^(?:(?:majority|split|unanimous|technical)[\s-]+)?draw$/;
  const noContest = /^(?:no[\s-]?contest|nc)$/;
  const explicit = detail.map(normalize);
  if (explicit.some((value) => draw.test(value)) && !explicit.some((value) => noContest.test(value))) return "draw";
  if (explicit.some((value) => noContest.test(value)) && !explicit.some((value) => draw.test(value))) return "no_contest";
  return null;
}

/**
 * The scoreboard may omit status.result even for an official no contest.
 * Consult ESPN's exact competition status only for matched, final winnerless
 * observations; never treat a missing winner or an unavailable source as a verdict.
 */
export async function resolveEspnNonWinnerResults(
  adapted: EspnLiveFightAdapterResult,
  fetchStatus: (url: string, init: RequestInit) => Promise<Response> = fetch,
): Promise<EspnLiveFightAdapterResult> {
  if (adapted.status !== "matched") return adapted;
  const observations = await Promise.all(adapted.observations.map(async (observation) => {
    if (observation.state !== "final" || observation.winner_fighter_slug !== null
      || observation.explicit_result_status
      || !/^\d+$/.test(observation.source_event_id)
      || !/^\d+$/.test(observation.source_competition_id)
      || observation.source_event_id !== adapted.source_event_id) return observation;
    const url = `https://sports.core.api.espn.com/v2/sports/mma/leagues/ufc/events/${observation.source_event_id}/competitions/${observation.source_competition_id}/status`;
    try {
      const response = await fetchStatus(url, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) return observation;
      const status = asRecord(await response.json());
      if (!status || competitionState({ status }) !== "final") return observation;
      const verdict = explicitNonWinnerVerdict({ status });
      return verdict ? { ...observation, explicit_result_status: verdict } : observation;
    } catch {
      return observation;
    }
  }));
  return { ...adapted, observations };
}

function eventStartMs(value: UnknownRecord) {
  const parsed = Date.parse(text(value.date));
  return Number.isFinite(parsed) ? parsed : null;
}

export function shouldPollEspnLiveFightState(event: MonitoringEvent, now: Date) {
  const mainStart = Date.parse(event.starts_at);
  if (!Number.isFinite(mainStart)) return false;
  const prelimStart = event.prelims_starts_at ? Date.parse(event.prelims_starts_at) : Number.NaN;
  const opensAt = Number.isFinite(prelimStart)
    ? Math.min(mainStart, prelimStart)
    : mainStart - FALLBACK_PRELIM_LEAD_MS;
  return now.getTime() >= opensAt && now.getTime() <= mainStart + LIVE_WINDOW_TAIL_MS;
}

export function adaptEspnUfcLiveFightState(input: {
  body: unknown;
  event: MonitoringEvent;
  observedAt: string;
}): EspnLiveFightAdapterResult {
  const root = asRecord(input.body);
  const observedAtMs = Date.parse(input.observedAt);
  const canonicalStart = Date.parse(input.event.starts_at);
  if (!root || !Number.isFinite(observedAtMs) || !Number.isFinite(canonicalStart)) {
    return {
      status: "invalid",
      source_event_id: null,
      observations: [],
      diagnostics: ["ESPN live-state payload or canonical event time was invalid."],
    };
  }

  const candidates = asArray(root.events)
    .map(asRecord)
    .filter((event): event is UnknownRecord => Boolean(event))
    .map((event) => {
      const sourceStart = eventStartMs(event);
      if (sourceStart === null || Math.abs(sourceStart - canonicalStart) > EVENT_MATCH_WINDOW_MS) {
        return { event, matches: [] as Array<{ competition: UnknownRecord; bout: MonitoringBout }> };
      }
      const matches = asArray(event.competitions)
        .map(asRecord)
        .filter((competition): competition is UnknownRecord => Boolean(competition))
        .flatMap((competition) => {
          const bout = matchingBout(competition, input.event);
          return bout ? [{ competition, bout }] : [];
        });
      return { event, matches };
    })
    .filter((candidate) => candidate.matches.length > 0);

  if (!candidates.length) {
    return {
      status: "unmatched",
      source_event_id: null,
      observations: [],
      diagnostics: ["No ESPN UFC event confidently matched the canonical Picks card."],
    };
  }

  const maxMatches = Math.max(...candidates.map((candidate) => candidate.matches.length));
  const best = candidates.filter((candidate) => candidate.matches.length === maxMatches);
  if (best.length !== 1) {
    return {
      status: "ambiguous",
      source_event_id: null,
      observations: [],
      diagnostics: ["Multiple ESPN UFC events matched the canonical Picks card equally well."],
    };
  }

  const selected = best[0];
  const sourceEventId = text(selected.event.id);
  if (!sourceEventId) {
    return {
      status: "invalid",
      source_event_id: null,
      observations: [],
      diagnostics: ["The matched ESPN UFC event did not include a stable event id."],
    };
  }

  const diagnostics: string[] = [];
  const observations = selected.matches.flatMap(({ competition, bout }) => {
    const state = competitionState(competition);
    const sourceCompetitionId = text(competition.id);
    if (!state || !sourceCompetitionId) {
      diagnostics.push(`ESPN competition for ${bout.bout_id} did not expose a supported live state and stable id.`);
      return [];
    }
    const winner = winnerSlug(competition, bout, state);
    const verdict = state === "final" && winner === null
      ? explicitNonWinnerVerdict(competition) : null;
    return [{
      bout_id: bout.bout_id,
      state,
      provider: "espn" as const,
      source_event_id: sourceEventId,
      source_competition_id: sourceCompetitionId,
      winner_fighter_slug: winner,
      ...(verdict ? { explicit_result_status: verdict } : {}),
      observed_at: new Date(observedAtMs).toISOString(),
    }];
  });

  return {
    status: "matched",
    source_event_id: sourceEventId,
    observations,
    diagnostics,
  };
}
