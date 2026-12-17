import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { gameEmblem } from "../play/PlayNative";
import { dailyOfficialDisplayScore } from "../play/DailyTwoGameStatus";
import { isDailyRankKeepCombo } from "../play/DailyRankKeepComboStatus";
import type { TodayChallengeProjection, TodayChallengeLeaderboard, TodayChallengeStandings } from "../play/todayChallengeRepository";
import { loadPickGroupProgress } from "../picks/picksGroupProgressRepository";
import { pickEventPresentation } from "../picks/picksModel";
import type { PickEventMemberProgress } from "../picks/groupProgressModel";
import { eventScorecard, type EventInput, type Scorecard } from "./homePicks";

type Sport = "football" | "nba" | "ufc";
const sportTitle = { football: "Football", ufc: "UFC", nba: "Basketball" };
const playPath = { football: "/football", nba: "/nba", ufc: "/play" };

function SportMark({ sport }: { sport: Sport }) {
  return <svg className="sportmark" viewBox="0 0 32 32" fill="none" stroke="currentColor"
    strokeWidth="2" aria-hidden="true" strokeLinecap="round" strokeLinejoin="round">
    {sport === "football" ? <g transform="rotate(-36 16 16)">
      <path d="M1 16Q16 -2 31 16Q16 34 1 16Z" fill="currentColor" />
      <path d="M8 9v14m16 0V9m-12 7h8m-6-2v4m4-4v4" stroke="#11151b" strokeWidth="1.6" />
    </g> : sport === "nba" ? <>
      <circle cx="16" cy="16" r="13" fill="currentColor" />
      <path d="m4 10 24 12M10 28l12-24M4 20q13 2 9-17m6 26q-2-18 10-16" stroke="#18191b" strokeWidth="1.9" />
    </> : <path d="m10 3 12 0 7 7v12l-7 7H10l-7-7V10Zm2 5-4 4v8l4 4h8l4-4v-8l-4-4Z" fillRule="evenodd" fill="currentColor" />}
  </svg>;
}

function Ring({ sport, fraction }: { sport: Sport; fraction?: number }) {
  return <span className="hn-ring" aria-hidden="true">
    <svg viewBox="0 0 56 56"><circle cx="28" cy="28" r="24" />
      {!!fraction && <circle cx="28" cy="28" r="24" pathLength="100" stroke="currentColor"
        strokeDasharray={fraction * 100 + " 100"} transform="rotate(-90 28 28)" />}</svg>
    <SportMark sport={sport} />
  </span>;
}

function Entry({ kind, action, label, headline, detail, mark, value, standing, to, secondary, onSignIn }: Scorecard & {
  kind: "picks" | "weekly"; action: string; mark: ReactNode; to: string;
  secondary?: { path: string; label: string }; onSignIn?: () => void;
}) {
  const copy = <>{mark}<span className="hn-copy"><span className="hn-label">{label}</span>
    <strong role="heading" aria-level={3}>{headline}</strong><span>{detail}</span></span></>;
  const stats = <span className="hn-stats">{value && <strong>{value}</strong>}
    {standing && <small>{standing}</small>}</span>;
  return <div className="hn-entry" data-home-part={kind}>
    {onSignIn ? <button type="button" onClick={onSignIn}>{copy}{stats}</button> :
      <Link to={to} aria-label={[action, headline, detail, ...(!secondary ? [value, standing] : [])].filter(Boolean).join(" · ")}>{copy}{!secondary && stats}</Link>}
    {secondary && <Link className="hn-secondary" to={secondary.path}
      aria-label={[secondary.label, value, standing].filter(Boolean).join(" · ")}>{stats}</Link>}
  </div>;
}

export function PicksEntry({ sport, card, signedIn, standings, to, onSignIn }: {
  sport: Sport; card: Scorecard; signedIn: boolean; standings: string; to: string; onSignIn?: () => void;
}) {
  return <Entry kind="picks" action={"Open " + sportTitle[sport] + " Picks"} {...card} mark={<Ring sport={sport} fraction={card.fraction} />} to={to}
    onSignIn={!signedIn ? onSignIn : undefined}
    secondary={signedIn && (card.standing || card.value) ? {
      path: standings, label: sportTitle[sport] + " Picks standings",
    } : undefined} />;
}

export function PicksRow({ signedIn, loading, error, onSignIn, profileId, ...input }: EventInput & {
  signedIn: boolean; loading: boolean; error: string; onSignIn?: () => void; profileId?: string;
}) {
  const { event } = input;
  const sport = input.sport === "football" ? "football" : "ufc";
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!event) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, [event]);
  // The shell already owns UFC progress. Football group progress is only
  // requested for a visible, in-progress slate, never for an upcoming slate.
  const live = sport === "football" && signedIn && event && !error &&
    pickEventPresentation(event, now).state === "awaiting_results" ? event.eventId : null;
  const [group, setGroup] = useState<{ key: string; members: PickEventMemberProgress[] }>();
  const key = profileId + ":" + live;
  useEffect(() => {
    if (!live || !profileId) return;
    let active = true;
    void loadPickGroupProgress(live).then(members => {
      if (active) setGroup({ key, members });
    }).catch(() => { if (active) setGroup(undefined); });
    return () => { active = false; };
  }, [live, profileId, key, event]);
  const label = sportTitle[sport] + " picks";
  const card = !signedIn ? { label, headline: "View competition", detail: "Sign in to make picks", value: "Open" }
    : loading ? { label, headline: "Loading picks", detail: "Checking results" }
    : error ? { label, headline: "Picks unavailable", detail: "Open Picks to retry" }
    : eventScorecard({ ...input, members: live ? group?.key === key ? group.members : [] : input.members }, now);
  const to = sport === "football" ? "/football/picks" : "/picks";
  return <PicksEntry {...{ sport, card, signedIn, to, onSignIn }}
    standings={"/championship/" + sport + "?tab=picks"} />;
}

export function WeeklyRow({ sport, profileId, title, to, projection, leaderboard, standings, loading, error,
  preview, unavailable, publishedGame }: {
  sport: Sport; profileId: string; title: string; to: string;
  projection: TodayChallengeProjection | null; leaderboard?: TodayChallengeLeaderboard | null;
  standings?: TodayChallengeStandings | null; loading: boolean; error: boolean;
  preview?: boolean; unavailable?: string; publishedGame?: string;
}) {
  const signedIn = profileId !== "signed-out";
  const completed = signedIn && Boolean(projection?.officialAttempt);
  const own = completed && leaderboard?.unlocked
    ? leaderboard.entries.find(e => e.isCurrentUser && e.profileId === profileId) : undefined;
  const score = completed ? dailyOfficialDisplayScore(projection, own?.normalizedScore) : null;
  const titles = signedIn ? standings?.entries.find(e => e.isCurrentUser && e.profileId === profileId)?.weeklyTitles : null;
  const game = projection?.gameType ?? publishedGame;
  const emblem = game && gameEmblem(game);
  const saved = projection && projection.progressRevision > 0;
  const blocked = !projection && !preview && (loading || error);
  const detail = unavailable ?? (!signedIn ? "Sign in to compete" :
    completed ? own?.rank === 1 ? "#1 provisional" : own?.rank ? "Completed · #" + own.rank : "Completed"
    : blocked ? loading ? "Loading challenge" : "Challenge unavailable"
    : saved ? "In progress" : preview ? "Ready when you are" : projection ? "Play through Sunday" : "See Play");
  const value = score != null ? score + "/100" : completed ? "Results" : !signedIn || unavailable || blocked ? "Open" : saved ? "Resume" : "Play";
  return <Entry kind="weekly" action={"Open " + sportTitle[sport] + " Weekly Challenge"} label="Weekly Challenge" detail={detail} to={to}
    headline={projection && isDailyRankKeepCombo(projection) ? "Blind Rank + Keep/Cut" : title}
    mark={emblem ? <img className="hn-emblem" alt="" src={emblem} /> :
      <span className="hn-emblem" aria-hidden="true"><SportMark sport={sport}/></span>}
    value={value}
    standing={titles == null ? undefined : titles + (titles === 1 ? " weekly title" : " weekly titles")}
    secondary={completed && titles != null ? {path: playPath[sport] + "?record=1", label: "Weekly record"} : undefined} />;
}
