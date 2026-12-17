import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CFP_LOCK_AT, postseasonOptions, type Contest } from "../picks/cfbPostseason";
import { loadPostseason, type PostseasonSnapshot } from "../picks/cfbPostseasonRepository";
import { footballStandingRankLabel } from "../picks/footballGroupLiveStandings";

// Preserve the existing Home promotion window as the outer bound, even if a
// competition feed cannot be read or its last result has not been verified.
const POSTSEASON_OPENS = Date.parse("2026-12-07T00:00:00Z");
const POSTSEASON_EXPIRES = Date.parse("2027-01-26T12:00:00Z");
const metadata = [
  { id: "bowl", name: "Bowl Mania" },
  { id: "cfp", name: "CFP Championship Experience" },
] as const;
const deadlineLabel = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Chicago", month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
});

export function footballSeasonalStatus(snapshot: PostseasonSnapshot, contest: Contest, profileId: string, now: number) {
  const games = snapshot.games.filter(game => game.contest === contest);
  if (!games.length || games.every(game => !!game.winner)) return null;
  const saved = games.filter(game => postseasonOptions(game, snapshot.picks).includes(snapshot.picks[game.id])).length;
  const serverNow = Date.parse(snapshot.server_now);
  const displayNow = Math.max(now, serverNow);
  const upcoming = games.filter(game => !game.winner).map(game => Date.parse(game.kickoff_at))
    .filter(kickoff => Number.isFinite(kickoff) && kickoff > displayNow).sort((a, b) => a - b);
  const deadline = contest === "cfp" ? (displayNow < CFP_LOCK_AT ? CFP_LOCK_AT : undefined) : upcoming[0];
  const started = games.some(game => Date.parse(game.kickoff_at) <= displayNow);
  const hasResult = games.some(game => !!game.winner);
  const ranked = snapshot.standings.filter(row => row.contest === contest && Object.keys(row.revealed_picks ?? {}).length > 0);
  const entry = hasResult ? ranked.find(row => row.profile_id === profileId) : undefined;
  const standing = entry && footballStandingRankLabel(
    1 + ranked.filter(row => row.points > entry.points).length,
    ranked.filter(row => row.points === entry.points).length > 1,
  );
  const settles = games.some(game => !game.winner && Date.parse(game.kickoff_at) <= displayNow);
  return {
    detail: deadline
      ? (contest === "cfp" ? "Locks " : "Next lock ") + deadlineLabel.format(deadline) + " CT"
      : started && upcoming.length === 0 && settles ? "Awaiting final results"
        : started ? "Competition underway" : "Entries locked",
    value: entry ? `${entry.points} pts` : `${saved}/${games.length}`,
    standing: standing ?? (contest === "cfp" ? "Bracket saved" : "Picks saved"),
  };
}

function SeasonalEmblem({ contest }: { contest: Contest }) {
  return <span className="hn-seasonal-mark" aria-hidden="true">
    <svg viewBox="0 0 36 36" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      {contest === "bowl" ? <>
        <path d="M5 18h26c0 6-5 10-13 10S5 24 5 18Zm4 13h18M18 28v3" />
        <path d="M10 18c2-6 7-10 15-10-1 4-3 7-6 10m-3-5 4 2m-1-5 4 2M6 8l1-2m22 7 2-1" />
      </> : <>
        <path d="M5 7h5v8h5M5 23h5v-8m21-8h-5v8h-5m10 8h-5v-8M18 10l5 5-5 5-5-5 5-5Zm0 10v7m-4 3h8" />
      </>}
    </svg>
  </span>;
}

export function SeasonalFootballCompetitions({ profileId, now }: { profileId?: string; now: number }) {
  const inSeason = now >= POSTSEASON_OPENS && now < POSTSEASON_EXPIRES;
  const [data, setData] = useState<{ profileId: string; snapshot: PostseasonSnapshot }>();
  useEffect(() => {
    if (!inSeason || !profileId) return;
    let active = true;
    let inFlight = false;
    const refresh = () => {
      if (inFlight) return;
      inFlight = true;
      void loadPostseason().then(snapshot => {
        if (active) setData({ profileId, snapshot });
      }).catch(() => { /* The navigation cards remain usable without personal data. */ })
        .finally(() => { inFlight = false; });
    };
    refresh();
    const timer = window.setInterval(refresh, 60_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [inSeason, profileId]);
  if (!inSeason) return null;
  const snapshot = profileId && data?.profileId === profileId ? data.snapshot : undefined;
  return <>{metadata.map(({ id, name }) => {
    const status = snapshot && profileId ? footballSeasonalStatus(snapshot, id, profileId, now) : undefined;
    if (status === null) return null;
    const detail = status?.detail ?? (profileId ? "View competition" : "Sign in for picks and standings");
    return <div key={id} className="hn-entry hn-seasonal" data-home-part="seasonal" data-contest={id}>
      <Link to={`/football/picks?competition=${id}`} aria-label={[name, detail, status?.value, status?.standing].filter(Boolean).join(" · ")}>
        <SeasonalEmblem contest={id} />
        <span className="hn-copy">
          <span className="hn-label">College football postseason</span>
          <strong role="heading" aria-level={3}>{name}</strong>
          <span>{detail}</span>
        </span>
        <span className="hn-stats">{status && <><strong>{status.value}</strong><small>{status.standing}</small></>}</span>
      </Link>
    </div>;
  })}</>;
}
