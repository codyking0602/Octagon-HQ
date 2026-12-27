import { getSupabaseClient } from "../../lib/supabase";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import "./nextNumberedUfcEvent.css";
import { numberedUfcCountdownArtworkCandidates } from "./numberedUfcCountdownArtwork";

import { portraitFor } from "./picksPortraits";

interface NumberedEvent {
  headerPath?: string | null;
  name: string;
  matchup: string;
  startsAt: string;
  venue: string;
  location: string;
  imageUrl: string | null;
}

function nextEventTime(iso: string) {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return "";
  return new Intl.DateTimeFormat(undefined, {
    weekday: "long", month: "short", day: "numeric", year: "numeric",
    hour: "numeric", minute: "2-digit", timeZoneName: "short",
  }).format(date);
}

export function countdownUnits(startsAt: string, now: number) {
  const remaining = Math.max(0, Date.parse(startsAt) - now);
  if (!Number.isFinite(remaining)) return null;
  const minutes = Math.floor(remaining / 60_000);
  return {
    days: String(Math.floor(minutes / (24 * 60))).padStart(2, "0"),
    hours: String(Math.floor((minutes % (24 * 60)) / 60)).padStart(2, "0"),
    minutes: String(minutes % 60).padStart(2, "0"),
  };
}

export function NextNumberedUfcEvent({ canControl }: { canControl: boolean }) {
  const [event, setEvent] = useState<NumberedEvent | null>(null);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(() => Date.now());
  const [failedArtwork, setFailedArtwork] = useState<string[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    async function refresh() {
      try {
        const client = getSupabaseClient();
        if (!client) throw new Error("Selection unavailable");
        const { data, error } = await client.rpc("next_selected_ufc").abortSignal(controller.signal);
        if (controller.signal.aborted) return;
        const candidate = error ? null : data as NumberedEvent | null;
        setEvent(candidate && /^UFC (?:\d{3,4}|Fight Night)$/.test(candidate.name)
          && Number.isFinite(Date.parse(candidate.startsAt))
          && Date.parse(candidate.startsAt) > Date.now() ? candidate : null);
      } catch {
        if (!controller.signal.aborted) setEvent(null);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void refresh();
    const scheduleRefresh = setInterval(() => void refresh(), 15 * 60_000);
    return () => {
      controller.abort();
      clearInterval(scheduleRefresh);
    };
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const upcoming = event && Date.parse(event.startsAt) > now ? event : null;
  const countdown = upcoming ? countdownUnits(upcoming.startsAt, now) : null;
  const candidates = numberedUfcCountdownArtworkCandidates(upcoming);
  const header = upcoming?.headerPath;
  let verifiedHeaderUrl: string | undefined;
  if (header && /^ufc-[a-z0-9-]+\/event-header$/.test(header)) {
    const art = getSupabaseClient()?.storage.from("pick-event-headers").getPublicUrl(header);
    if (art) {
      verifiedHeaderUrl = art.data.publicUrl;
      candidates.unshift(verifiedHeaderUrl);
    }
  }
  const artwork = candidates.find((src) => !failedArtwork.includes(src)) ?? null;
  const pair = upcoming?.matchup?.split(/\s+vs\.?\s+/i).map(portraitFor) ?? [];
  // The portrait layout hides the art panel. Keep verified numbered art
  // first and fall back to portraits only after all trusted sources fail.
  const showPair = !(artwork && upcoming?.name.match(/^UFC \d{3,4}$/)) && pair.length === 2 && pair[0] !== pair[1] && pair.every(src => src && !failedArtwork.includes(src));
  const isVerifiedHeader = Boolean(artwork && artwork === verifiedHeaderUrl);

  return (
    <div className="ufc-next-event-wrap">
      {showPair && upcoming && <div className="p2-next">
        {pair.map(src => src && <img key={src} src={src} alt="" onError={()=>setFailedArtwork(old=>[...old,src])}/>)}
        <b>Up next · <span role="heading" aria-level={2}>{upcoming.name}</span></b>
        <strong>{upcoming.matchup}</strong>
        <small>{nextEventTime(upcoming.startsAt)}</small>
      </div>}
      <section className="surface-card ufc-next-event" aria-label="Next UFC Picks event" aria-live="polite">
        <div className={`ufc-next-event__art${artwork ? " has-artwork" : ""}${isVerifiedHeader ? " has-verified-header" : ""}`} aria-hidden="true">
          {artwork ? (
            <img
              key={artwork}
              className="ufc-next-event__poster"
              src={artwork}
              alt=""
              loading={showPair ? "lazy" : "eager"}
              decoding="async"
              onError={() => setFailedArtwork((failed) => [...new Set([...failed, artwork])])}
            />
          ) : null}
          <div className="ufc-next-event__arena" />
          {!artwork ? <span>UFC</span> : null}
        </div>
        <div className="ufc-next-event__body">
          <p className="ufc-next-event__eyebrow">NEXT PICKS EVENT</p>
          {upcoming ? (
            <>
              {!showPair && <h2>{upcoming.name}</h2>}
              {!showPair && <strong className="ufc-next-event__matchup">{upcoming.matchup}</strong>}
              {!showPair && <p className="ufc-next-event__date">{nextEventTime(upcoming.startsAt)}</p>}
              {upcoming.venue ? <p className="ufc-next-event__venue">{upcoming.venue}{upcoming.location ? " · " + upcoming.location : ""}</p> : null}
              <div className="ufc-next-event__divider" />
              <p className="ufc-next-event__timer-label">COUNTDOWN TO FIGHT NIGHT</p>
              <div className="ufc-next-event__countdown" role="timer" aria-label="Time until next UFC Picks event">
                {([
                  [countdown?.days ?? "00", "DAYS"],
                  [countdown?.hours ?? "00", "HRS"],
                  [countdown?.minutes ?? "00", "MIN"],
                ] as const).map(([value, label]) => (
                  <div key={label} className="ufc-next-event__time">
                    <strong>{value}</strong><span>{label}</span>
                  </div>
                ))}
              </div>
              <p className="ufc-next-event__status">Picks open closer to fight night</p>
            </>
          ) : (
            <>
              <h2>NEXT UFC PICKS EVENT</h2>
              <p className="ufc-next-event__fallback">{loading
                ? "Checking the official UFC calendar…"
                : "Event details are being updated. Check back soon."}</p>
              <p className="ufc-next-event__status">Picks open closer to fight night</p>
            </>
          )}
        </div>
      </section>
      {canControl ? <Link className="ufc-next-event__owner" to="/picks/control#setup">Manage Picks event setup</Link> : null}
    </div>
  );
}
