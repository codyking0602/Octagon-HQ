import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { SkcsMatch } from "../picks-monitoring/skcsSchedule";
import { pickEventStartsAt, type PickEvent, type PickHistory } from "../picks/picksModel";
import { shaneContenderForSlug } from "../picks/ShaneContenderSpotlight";
import { centralCalendarDay } from "./homeUfcEventSpotlightModel";
import { shanesWatchlist, watchMovement, type ShaneWatchFighter } from "./shanesWatchlist";
import { WatchFighterPhoto } from "./ShanesWatchlistCard";

export type HomeCard = { event: PickEvent | null; history: PickHistory; signedIn: boolean };
type Visit = { last?: string; revision?: string; shown?: string[] };
const storageKey = "the-hq:skcs-home";
function lastVisit(): Visit {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey) ?? "null");
    if (typeof data?.last === "string" && Array.isArray(data.shown)) return data;
  } catch { /* Private browsing can disable storage. */ }
  return {};
}

export function skcsCandidates({ event, history }: HomeCard, matches: SkcsMatch[], today: string) {
  const cards = new Map<string, Set<string>>();
  function add(time: string, slug: string) {
    const day = centralCalendarDay(new Date(time));
    const fighter = shaneContenderForSlug(slug);
    if (!fighter || day < today) return;
    if (!cards.has(day)) cards.set(day, new Set());
    cards.get(day)!.add(fighter.id);
  }
  for (const m of matches) add(m.eventTime, m.slug);
  for (const card of [event, ...history.events]) {
    if (!card) continue;
    const time = "locksAt" in card ? pickEventStartsAt(card) : card.startsAt;
    if (card !== event && centralCalendarDay(new Date(time)) !== today) continue;
    for (const bout of card.bouts) {
      if (bout.resultStatus === "cancelled") continue;
      add(time, bout.redFighterSlug);
      add(time, bout.blueFighterSlug);
    }
  }
  const day = [...cards.keys()].sort()[0];
  const ids = cards.get(day);
  return { day, fighters: shanesWatchlist.fighters.filter(f => ids?.has(f.id)) };
}

// Give an updated board one pass through the changed fighters, then resume
// normal rotation. A board published before the first visit isn't breaking news.
export function skcsVisit(board: readonly ShaneWatchFighter[], card: readonly ShaneWatchFighter[], previous: Visit) {
  const revision = board.map(f => f.id + ":" + f.rank).join(",");
  const moved = board.filter(f => f.previousRank === null || Math.abs(f.previousRank - f.rank) >= 3);
  const shown = !previous.revision ? moved.map(f => f.id)
    : previous.revision === revision ? previous.shown ?? [] : [];
  const updates = moved.filter(f => !shown.includes(f.id));
  const pool = card.length ? card : updates.some(f => f.id !== previous.last) ? updates : board;
  const fighter = pool[(pool.findIndex(f => f.id === previous.last) + 1) % pool.length];
  const update = pool === updates;
  return { fighter, update, revision, shown: update && fighter ? [...shown, fighter.id] : shown };
}

export function SkcsHome({ home, matches }: { home: HomeCard; matches: SkcsMatch[] }) {
  const [previous] = useState(lastVisit);
  const [day, setDay] = useState(() => centralCalendarDay(new Date()));
  const [manual, select] = useState("");
  useEffect(() => {
    const timer = window.setInterval(() => setDay(centralCalendarDay(new Date())), 60000);
    return () => window.clearInterval(timer);
  }, []);
  const card = skcsCandidates(home, matches, day);
  const { fighter, update, revision, shown } = skcsVisit(shanesWatchlist.fighters, card.fighters, previous);
  const current = card.fighters.find(f => f.id === manual) ?? fighter;
  const snapshot = JSON.stringify({ last: current?.id, revision, shown });
  useEffect(() => {
    try { localStorage.setItem(storageKey, snapshot); } catch { /* Selection still works in memory. */ }
  }, [snapshot]);
  if (!current) return null;
  const onCard = card.day === day;
  const picker = onCard && card.fighters.length > 1;
  const status = onCard ? "On card" : card.day ? "Next card" : update ? watchMovement(current).label : current.status;
  const match = matches.find(m => shaneContenderForSlug(m.slug)?.id === current.id);
  return <section className="hn-skcs" aria-label="Shane’s Contender Series" id="shanes-watchlist">
    <Link className="hn-feature" to={"/fighters-to-watch#" + current.id}>
      <WatchFighterPhoto fighter={current} className="hn-portrait" />
      <span className="hn-middle">
        <span className="hn-label">Shane’s Contender Series</span>
        <strong data-long={current.name.length > 17}>{current.name}</strong>
        <small>{current.division} · {current.ufcRecord}</small>
      </span>
      <span className="hn-number"><b>#{current.rank}</b><small>{status}{picker ? " ⌄" : ""}</small></span>
    </Link>
    {picker && <select aria-label="Contenders on this card" value={current.id} onChange={e => select(e.target.value)}>
      {card.fighters.map(f => <option key={f.id} value={f.id}>#{f.rank} {f.name}</option>)}
    </select>}
    {match && <Link className="hn-turn" to="/picks">{match.event} · vs {match.opponent} · {match.state === "scheduled"
      ? new Date(match.expected).toLocaleTimeString(undefined, {hour:"numeric",minute:"2-digit",timeZoneName:"short"})
      : match.result?.replaceAll("_"," ") ?? match.state}</Link>}
  </section>;
}
