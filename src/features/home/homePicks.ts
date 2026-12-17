import {
  groupRankLabel, pickEventPresentation, pickProgress, pickWinPercentage,
  type PickEvent, type PickHistory, type PickSport, type PickSummary, type UnderdogLock,
} from "../picks/picksModel";
import type { PickEventMemberProgress } from "../picks/groupProgressModel";
import { picksSeasonStandings } from "../picks/picksSeasonStandings";
import { footballLiveStandingsForMembers } from "../picks/footballGroupLiveStandings";
import { ufcLiveStandingsForMembers } from "../picks/ufcGroupLiveStandings";

export type Scorecard = {
  label: string;
  headline: string;
  detail: string;
  value?: string;
  standing?: string;
  fraction?: number;
};

type RecordCounts = Pick<PickSummary, "correct" | "incorrect">;
type Ranked = { rank: number; isCurrentUser: boolean };

function placement(rows: Ranked[]) {
  const me = rows.find(row => row.isCurrentUser);
  if (!me?.rank) return undefined;
  return rankLabel(groupRankLabel(me.rank, rows));
}

export function rankLabel(rank: string) {
  return rank.startsWith("T-") ? rank : "#" + rank;
}

export function performance(label: string, scope: "Season" | "Live" | "Final",
  { correct, incorrect }: RecordCounts, rank?: string, estimate = false): Scorecard {
  const total = correct + incorrect;
  return {
    label,
    headline: { Season: "Season record", Live: "In progress", Final: "Final results" }[scope],
    detail: total ? correct + " of " + total + " correct" : scope === "Live" ? "Awaiting results" : "No graded picks",
    fraction: total ? correct / total : 0,
    value: total ? Math.round(pickWinPercentage(correct, incorrect)) + "% win rate" : undefined,
    standing: total && rank ? (estimate ? "Live est." : scope) + " " + rank : "Unranked",
  };
}

export function completion(label: string, saved: number, total: number, locked: boolean,
  detail: string, standing?: string): Scorecard {
  const left = total - saved;
  return {
    label, detail, standing,
    headline: locked ? "Picks locked" : !left ? "Picks saved" :
      !saved ? "Make picks" : left + (left === 1 ? " pick left" : " picks left"),
    value: saved + "/" + total + " saved",
    fraction: total ? saved / total : 0,
  };
}

const clock = new Intl.DateTimeFormat("en-US", {
  weekday: "short", hour: "numeric", minute: "2-digit", timeZone: "America/Chicago",
});

export function lockNote(time: number) {
  return Number.isFinite(time) ? "Locks " + clock.format(time) + " CT" : "See schedule";
}

export interface EventInput {
  sport: PickSport;
  event: PickEvent | null;
  history: PickHistory;
  summary: PickSummary;
  selections: Readonly<Record<string, string>>;
  members?: PickEventMemberProgress[];
  lock?: UnderdogLock | null;
}

export function eventScorecard({ sport, event, history, summary, selections, members = [], lock }: EventInput,
  now = Date.now()): Scorecard {
  const football = sport === "football";
  const year = history.season;
  const season = picksSeasonStandings(history, sport);
  const member = season.find(row => row.isCurrentUser);
  const seasonRank = member && member.correct + member.incorrect > 0 ? placement(season) : undefined;
  const progress = pickProgress(event, selections);
  if (!event || !progress.total) {
    return performance(year ? "Picks · " + year : "Picks", "Season", summary, seasonRank);
  }

  const tag = football ? event.name.match(/week\s+\d+/i)?.[0] : event.name.match(/^UFC \d+\b/i)?.[0];
  const label = tag ? "Picks · " + tag : football ? "Football picks" : "UFC picks";
  const settled = history.events.find(row => row.eventId === event.eventId);
  if (settled) return performance(label, "Final", settled.record, placement(settled.groupResults));
  if (event.status === "complete") return { label, headline: "Event complete", detail: "Results pending" };

  const eligible = event.bouts.filter(b => b.includedInPicks !== false && b.resultStatus !== "cancelled");
  const state = pickEventPresentation(event, now).state;
  if (state === "awaiting_results") {
    // Never show group picks for manually reopened games. Use the same lock-aware
    // live boards as Picks, never derive a rank from the member's accuracy.
    const live = football
      ? footballLiveStandingsForMembers(members.filter(m => m.completed > 0),
        eligible.filter(b => b.resultStatus !== "no_contest" && (event.status !== "upcoming" || b.isLocked !== false)))
        .get(members.find(m => m.isCurrentUser)?.profileId ?? "")
      : ufcLiveStandingsForMembers(event, members, selections, lock ?? null).current;
    const counts = live && "wins" in live ? { correct: live.wins, incorrect: live.losses } : live;
    if (counts?.correct || counts?.incorrect) {
      return performance(label, "Live", counts, live ? (live.tied ? "T-" : "#") + live.rank : undefined, !football);
    }
    if (eligible.some(b => b.isLocked !== false && (b.resultStatus === "red_win" || b.resultStatus === "blue_win"))) {
      return { label, headline: "In progress", detail: members.length ? "No graded picks" : "Results pending" };
    }
  }
  const open = eligible.filter(b => event.status === "upcoming" && !b.isLocked);
  const next = Math.min(...open.map(b => Date.parse(b.locksAt ?? event.locksAt)).filter(t => t > now));
  const locked = !open.length || (state === "awaiting_results" && !Number.isFinite(next));
  return completion(label, progress.completed, progress.total, locked,
    locked ? "Awaiting results" : lockNote(next), seasonRank ? "Season " + seasonRank : "Unranked");
}
