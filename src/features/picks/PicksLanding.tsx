import { Link } from "react-router-dom";
import { pickWinPercentage, type PickHistory, type PickHistoryEvent } from "./picksModel";
import { picksSeasonStandings } from "./picksSeasonStandings";
import { useEffect, useState, type ReactNode } from "react";
import gold from "../play/artwork/gold.webp";
import cup from "../play/artwork/cup.webp";
import "./picksLanding.css";

export function Entrance({ id, ufc, children }: {id: string; ufc?: boolean; children: ReactNode}) {
  const key = "hq:picks:entrance:" + (ufc ? "ufc" : "football");
  const [repeat] = useState(() => {
    try { return !!ufc && localStorage.getItem(key) === id; } catch { return false; }
  });
  useEffect(() => {
    if (!ufc) return;
    try { localStorage.setItem(key, id); } catch { /* Storage is optional. */ }
  }, [id, key, ufc]);
  return <div className={`p2-motion ${repeat ? "returning" : ufc ? "turn" : "broadcast"}`}>
    <div className="p2-face">{children}</div>
    {ufc && !repeat && <div className="p2-back" aria-hidden="true"><img alt="" src="/assets/the-hq-app-icon-v2.png" />THE HQ</div>}
  </div>;
}

export function Progress({ name, total, completed, left, locks, deadline }: {
  name: string; total: number; completed: number; left: number; locks: string; deadline: string;
}) {
  if (!total) return null;
  return <section className="p2-progress">
    <div><b>{name}</b><span>{completed}/{total} saved</span></div>
    <div><strong>{left ? left + (left === 1 ? " pick left" : " picks left") : completed === total ? "All picks saved" : "Picks closed"}</strong><span>{locks}</span></div>
    <small>{deadline}</small>
    <div className="p2-meter" aria-hidden="true">{Array.from({length:total},(_,i)=><i key={i} className={i<completed?"filled":""}/>)}</div>
  </section>;
}

export function recentFinal(event: Pick<PickHistoryEvent, "completedAt"> | undefined, now: number) {
  const age = now - Date.parse(event?.completedAt ?? "");
  return age >= 0 && age < 48 * 3600000;
}

export function useFinalWindow(event: PickHistoryEvent | undefined) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const delay = Date.parse(event?.completedAt ?? "") + 48 * 3600000 - Date.now();
    setNow(Date.now());
    if (delay > 0 && delay <= 48 * 3600000) {
      const timer = setTimeout(() => setNow(Date.now()), delay + 50);
      return () => clearTimeout(timer);
    }
  }, [event?.completedAt]);
  return recentFinal(event, now);
}

export function FinalResults({ event, football=false }: {event:PickHistoryEvent;football?:boolean}) {
  const rows = event.groupResults ?? [];
  const me = rows.find(row => row.isCurrentUser);
  const record = event.record;
  if (!record) return null;
  const tied = me && rows.some(row=>!row.isCurrentUser && row.rank===me.rank);
  const pushes = event.bouts?.filter(b=>b.verdict==="push").length ?? 0;
  return <section className="p2-final">
    <img src={me?.rank===1 ? gold : cup} alt="" />
    <b>{event.name} · Final</b>
    <strong>{me ? (tied?"Tied #":"#")+me.rank+" in group" : "Final results"}</strong>
    <div className="p2-stats">
      <span>{record.correct}–{record.incorrect}{football && "–"+pushes}<small>{football?"ATS":"Record"}</small></span>
      <span>{record.totalPoints}<small>Points</small></span>
      <span>+{record.lockBonus}<small>Lock bonus</small></span>
    </div>
    {rows.map(row=><div key={row.profileId ?? row.displayName} className={row.isCurrentUser?"p2-result mine":"p2-result"}>
      <span>#{row.rank}　{row.displayName}</span><b>{row.totalPoints} pts</b>
    </div>)}
  </section>;
}

export function LastResult({ event, football = false }: {event: PickHistoryEvent; football?: boolean}) {
  const { record } = event;
  if (!record) return null;
  const path = football ? "/football/picks" : "/picks";
  return <Link className="p2-recap" to={path + "?view=recap&event=" + encodeURIComponent(event.eventId)}>
    <span>{football ? "Last week" : "Last card"} · {record.correct}–{record.incorrect} {football ? "ATS" : ""} · {record.totalPoints} pts</span>
    <b>Recap ›</b>
  </Link>;
}

export function SeasonFinal({ history }: {history: PickHistory}) {
  const standings = picksSeasonStandings(history, "football");
  const me = standings.find(row => row.isCurrentUser);
  const record = me ?? history.summary;
  const tied = me && standings.some(row => !row.isCurrentUser && row.rank === me.rank);
  const wins = history.events.filter(event => event.groupResults.some(row => row.isCurrentUser && row.rank === 1)).length;
  return <section className="p2-final">
    <img src={cup} alt="" />
    <b>{history.season} · Season final</b>
    <strong>{me ? (tied ? "Tied #" : "#") + me.rank + " in group" : "Season complete"}</strong>
    <span>{record.correct}–{record.incorrect}–{me?.pushes ?? 0} against the spread</span>
    <div className="p2-stats">
      <span>{pickWinPercentage(record.correct, record.incorrect).toFixed(1)}%<small>ATS wins</small></span>
      <span>{record.eventsEntered}<small>{record.eventsEntered === 1 ? "Week" : "Weeks"}</small></span>
      <span>{wins}<small>{wins === 1 ? "Week win" : "Week wins"}</small></span>
    </div>
  </section>;
}
