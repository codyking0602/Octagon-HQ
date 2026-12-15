import { useEffect, useState } from "react";
import type { PickEvent, PickHistory } from "../picks/picksModel";
import type { RankingFighter } from "../rankings/rankingModel";
import { RankingSpotlightCard } from "./RankingSpotlightCard";
import { centralCalendarDay, rankedUfcEventDaySpotlights, type EventDayRankedFighter } from "./homeUfcEventSpotlightModel";

const lastShownKey = "hq:home:ufc-event-spotlight";

function nextFighter(day: string, featured: EventDayRankedFighter[]) {
  try {
    const last = sessionStorage.getItem(lastShownKey);
    const previous = featured.findIndex(entry => day + ":" + entry.fighter.slug === last);
    return featured[(previous + 1) % featured.length].fighter.slug;
  } catch {
    return featured[0].fighter.slug;
  }
}

/** Mount only once eligible fighters arrive. A feed refresh must not advance the visit. */
function EventSpotlight({ day, featured }: { day: string; featured: EventDayRankedFighter[] }) {
  const [slug, select] = useState(() => nextFighter(day, featured));
  const index = Math.max(0, featured.findIndex(entry => entry.fighter.slug === slug));
  const selected = featured[index];
  const current = selected.fighter.slug;
  useEffect(() => {
    // If a bout was cancelled, retain the replacement even if the card is sorted again.
    if (current !== slug) select(current);
    try {
      sessionStorage.setItem(lastShownKey, day + ":" + current);
    } catch {
      // The picker and selection still work when browser storage is disabled.
    }
  }, [day, current, slug]);

  return (
    <div className="ufc-event-day-spotlight" data-event-day="true">
      <RankingSpotlightCard
        fighter={selected.fighter}
        compact
        eventName={selected.eventName}
        eventOpponent={selected.opponentName}
        eventWeightClass={selected.weightClass}
      />
      {featured.length > 1 && (
        <label className="ufc-event-day-spotlight__picker">
          <span aria-hidden="true">Featured fighters · {index + 1} of {featured.length}</span>
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
            <path d="m2 4 4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" />
          </svg>
          <select aria-label="Featured fighters" value={current} onChange={event => select(event.currentTarget.value)}>
            {featured.map(({ fighter }) => (
              <option key={fighter.slug} value={fighter.slug}>{fighter.displayName}</option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}

/** Use today's published card or history, otherwise preserve the daily all-time spotlight. */
export function UfcEventDaySpotlight({ event, history, fighters, fallback }: {
  event: PickEvent | null;
  history: PickHistory | null;
  fighters: readonly RankingFighter[];
  fallback: RankingFighter | null;
}) {
  const [day, setDay] = useState(() => centralCalendarDay(new Date()));
  useEffect(() => {
    const timer = window.setInterval(() => setDay(centralCalendarDay(new Date())), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const featured = rankedUfcEventDaySpotlights(event, history, fighters, day);
  if (featured.length) return <EventSpotlight key={day} day={day} featured={featured} />;
  return fallback ? (
    <div className="ufc-event-day-spotlight" data-event-day="false">
      <RankingSpotlightCard fighter={fallback} compact />
    </div>
  ) : null;
}
