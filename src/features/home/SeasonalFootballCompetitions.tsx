import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CFP_LOCK_AT, postseasonOptions, type Contest } from "../picks/cfbPostseason";
import { loadPostseason, type PostseasonSnapshot } from "../picks/cfbPostseasonRepository";

// Preserve the existing Home promotion window as the outer bound, even if a
// competition feed cannot be read or its last result has not been verified.
const POSTSEASON_OPENS = Date.parse("2026-12-07T00:00:00Z");
const POSTSEASON_EXPIRES = Date.parse("2027-01-26T12:00:00Z");
const metadata = [
  { id: "bowl", name: "Bowl Mania", fallback: "Bowl Picks", emblem: "bowl-mania.svg" },
  { id: "cfp", name: "CFP Championship", fallback: "CFP Bracket", emblem: "cfp-championship.svg" },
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
  const rank = entry ? 1 + ranked.filter(row => row.points > entry.points).length : undefined;
  const tied = entry && ranked.filter(row => row.points === entry.points).length > 1;
  const settles = games.some(game => !game.winner && Date.parse(game.kickoff_at) <= displayNow);
  const label = contest === "cfp"
    ? hasResult ? "In progress" : displayNow < CFP_LOCK_AT ? "Bracket open" : "Bracket locked"
    : started || hasResult ? "In progress" : "Picks open";
  return {
    label,
    detail: deadline
      ? (contest === "cfp" ? "Locks " : "Next lock · ") + deadlineLabel.format(deadline) + " CT"
      : started && upcoming.length === 0 && settles ? "Awaiting final results"
        : started ? "Competition underway" : "Entries locked",
    value: entry ? `${entry.points} ${entry.points === 1 ? "pt" : "pts"}` : `${saved}/${games.length} saved`,
    standing: rank == null ? undefined : `Rank ${tied ? "T-" : "#"}${rank}`,
  };
}

export function useSeasonalFootballSnapshot(profileId: string | undefined, now: number) {
  const inSeason = now >= POSTSEASON_OPENS && now < POSTSEASON_EXPIRES;
  const [data, setData] = useState<{ profileId: string; snapshot: PostseasonSnapshot }>();
  useEffect(() => {
    if (!inSeason || !profileId) return;
    let active = true;
    let inFlight = false;
    const refresh = () => {
      if (inFlight || document.visibilityState === "hidden") return;
      inFlight = true;
      void loadPostseason().then(snapshot => {
        if (active) setData({ profileId, snapshot });
      }).catch(() => { /* The navigation cards remain usable without personal data. */ })
        .finally(() => { inFlight = false; });
    };
    refresh();
    const timer = window.setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => { active = false; window.clearInterval(timer); document.removeEventListener("visibilitychange", refresh); };
  }, [inSeason, profileId]);
  return inSeason && profileId && data?.profileId === profileId ? data.snapshot : undefined;
}

export function SeasonalFootballCompetitions(props: { profileId?: string; now: number; snapshot?: PostseasonSnapshot }) {
  const { profileId, now } = props;
  // Standalone callers keep their original loader. FootballHq supplies the
  // snapshot (even while undefined) and is the sole request owner on Home.
  const managed = "snapshot" in props;
  const ownSnapshot = useSeasonalFootballSnapshot(managed ? undefined : profileId, now);
  const snapshot = managed ? props.snapshot : ownSnapshot;
  if (now < POSTSEASON_OPENS || now >= POSTSEASON_EXPIRES) return null;
  return <>{metadata.map(({ id, name, fallback, emblem }) => {
    const status = snapshot && profileId ? footballSeasonalStatus(snapshot, id, profileId, now) : undefined;
    if (status === null) return null;
    const detail = status?.detail ?? (profileId ? "View competition" : "Sign in for picks and standings");
    return <div key={id} className="hn-entry hn-seasonal" data-home-part="seasonal" data-contest={id}>
      <Link to={`/football/picks?competition=${id}`} aria-label={[name, status?.label, detail, status?.value, status?.standing].filter(Boolean).join(" · ")}>
        <img className="hn-seasonal-mark" alt="" src={`/assets/football/postseason/2026/${emblem}`} width="56" height="56" />
        <span className="hn-copy">
          <span className="hn-label">{status?.label ?? fallback}</span>
          <strong role="heading" aria-level={3}>{name}</strong>
          <span>{detail}</span>
        </span>
        <span className="hn-stats">{status && <><strong>{status.value}</strong>{status.standing && <small>{status.standing}</small>}</>}</span>
      </Link>
    </div>;
  })}</>;
}
