import { shanesWatchlist } from "../home/shanesWatchlist.ts";
import { normalizeText } from "../../../supabase/functions/sync-next-ufc-event/normalization.ts";
import { ESPN_UFC_SCOREBOARD_URL, competitionState, explicitNonWinnerVerdict } from "./espnLiveFightState.ts";

const minute = 60_000;
const day = 1440 * minute;
const key = (s: string) => normalizeText(s).replace(/ /g, "-").replace(/^abdulrakhman-/, "abdul-rakhman-");
const date = (ms: number) => new Date(ms).toISOString().slice(0,10).replaceAll("-", "");

interface Corner {
  id: string;
  athlete: { displayName: string };
  records?: { name: string; summary: string }[];
  winner?: boolean;
}
interface Fight {
  id: string;
  date: string;
  status: { type: { name: string; state: string; completed?: boolean } };
  competitors: Corner[];
}
interface Card { id: string; name: string; date: string; competitions: Fight[] }

export interface SkcsMatch {
  card: string;
  event: string;
  eventTime: string;
  bout: string;
  slug: string;
  name: string;
  opponent: string;
  opponentId: string;
  record: string;
  opponentRecord: string;
  expected: string;
  state: "scheduled" | "live" | "final";
  result: string | null;
}

const record = (corner: Corner) => corner.records?.find(r => r.name === "overall")?.summary;
const cancelled = /CANCEL|POSTPON|DELAY|SUSPEND|ABANDON/;

// ESPN supplies a shared time per broadcast segment, in walkout order.
// Anchor each segment at its published start and advance its remaining queue
// against observed progress. These estimates never participate in Picks locks.
export function skcsSchedule(feed: { events: Card[] }, now: number) {
  if (!Array.isArray(feed.events)) throw new Error("Missing UFC schedule");
  const matches: SkcsMatch[] = [];
  for (const card of feed.events) {
    const start = Date.parse(card.date);
    if (cancelled.test((card as Card & { status?: Fight["status"] }).status?.type?.name ?? "")) continue;
    if (!/^UFC\b/i.test(card.name) || !/^\d+$/.test(card.id) || !Number.isFinite(start)
      || start < now-day || start > now+7*day) continue;
    const fights = card.competitions.filter(f => !cancelled.test(f.status.type.name))
      .sort((a,b) => Date.parse(a.date)-Date.parse(b.date));
    const seen = new Set<string>();
    let cursor = 0;
    for (const [i,f] of fights.entries()) {
      const state = competitionState({ ...f });
      const segment = Date.parse(f.date);
      if (!state || !Number.isFinite(segment) || f.competitors.length !== 2) continue;
      const group = fights.filter(other => other.date === f.date);
      const next = fights.find(other => Date.parse(other.date)>segment);
      const interval = next ? Math.min(30*minute,(Date.parse(next.date)-segment)/group.length) : 30*minute;
      const baseline = segment + group.indexOf(f)*interval;
      const remaining = Math.max(cursor,segment,now);
      const expected = state === "final" ? baseline : remaining;
      if (state === "live") cursor = Math.max(now+10*minute,baseline+interval);
      if (state === "scheduled") cursor = expected+interval;
      for (const [side,corner] of f.competitors.entries()) {
        const fighter = shanesWatchlist.fighters.find(p => p.id===key(corner.athlete.displayName)
          || key(p.name)===key(corner.athlete.displayName));
        if (!fighter) continue;
        if (seen.has(fighter.id)) throw new Error("Ambiguous SKCS appearance");
        seen.add(fighter.id);
        const opponent = f.competitors[1-side]!;
        const a=record(corner), b=record(opponent);
        if (!a || !b || !/^\d+$/.test(opponent.id) || !opponent.athlete.displayName
          || !/^\d+$/.test(f.id) || !/^\d+-\d+/.test(a) || !/^\d+-\d+/.test(b)) continue;
        const winners = f.competitors.filter(p=>p.winner === true);
        const result = state !== "final" ? null : winners.length===1
          ? (winners[0] === corner ? "Win" : "Loss") : explicitNonWinnerVerdict({ ...f });
        // A stale scheduled row behind a live or finished bout is not a reminder.
        if (state==="scheduled" && fights.slice(i+1).some(later =>
          ["final","live"].includes(competitionState({ ...later }) ?? ""))) continue;
        matches.push({ card:card.id, event:card.name, eventTime:card.date, bout:f.id,
          slug:fighter.id, name:fighter.name, opponent:opponent.athlete.displayName,
          opponentId:opponent.id, record:a, opponentRecord:b,
          expected:new Date(expected).toISOString(), state, result });
      }
    }
  }
  return matches;
}

export async function readSkcsWeek(now: number) {
  const url = new URL(ESPN_UFC_SCOREBOARD_URL);
  url.searchParams.set("dates",date(now-day)+"-"+date(now+7*day));
  const response = await fetch(url,{ signal:AbortSignal.timeout(4500) });
  if (!response.ok) throw new Error("UFC scoreboard unavailable");
  return skcsSchedule(await response.json(),now);
}
