import type { PostseasonGame, PostseasonPicks } from "./cfbPostseason";
import type { PostseasonStanding } from "./cfbPostseasonRepository";
import { postseasonLine } from "./PostseasonMarket";

const central = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Chicago", weekday: "short", month: "short", day: "numeric",
});
const clock = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Chicago", hour: "numeric", minute: "2-digit",
});
export const bowlTime = (game: PostseasonGame) => clock.format(Date.parse(game.kickoff_at)) + " CT";
const teams = (g: PostseasonGame) => [g.team_a, g.team_b];
const valid = (g: PostseasonGame, team?: string | null) => Boolean(team && teams(g).includes(team));

// Use only a matched, pre-kickoff line. A minority pick is not necessarily an upset.
function underdogMargin(game: PostseasonGame, now: number) {
  const odds = game.odds_snapshot;
  if (!odds || !postseasonLine(game, teams(game), now)) return 0;
  return (odds.team_a === game.winner ? odds.spread_a : odds.spread_b) ?? 0;
}

export function bowlTicket(games: PostseasonGame[], picks: PostseasonPicks,
  standings: PostseasonStanding[], profileId: string, serverNow: number) {
  const field = games.filter(g => g.contest === "bowl").sort((a,b) => a.position - b.position);
  const slots = field.map(game => {
    const time = Date.parse(game.kickoff_at);
    const locked = time <= serverNow;
    const final = locked && valid(game, game.winner);
    const picked = valid(game, picks[game.id]);
    const status = !picked ? "empty" : !final ? "pending" : picks[game.id] === game.winner ? "win" : "loss";
    return { game, time, locked, final, status, date: central.format(time) } as const;
  });
  const wins = slots.filter(s => s.status === "win");
  const losses = slots.filter(s => s.status === "loss").length;
  const remaining = slots.filter(s => !s.final).length;
  const finished = slots.length === 36 && slots.every((s,i) => s.final && s.game.position === i+1);
  // Match the existing Group Picks definition of a ranked entry, including partial tickets.
  const rows = standings.filter(s => s.contest === "bowl" && slots.some(({locked,game}) =>
    locked && valid(game,s.revealed_picks?.[game.id]))).sort((a,b) => b.points - a.points);
  const me = rows.find(s => s.profile_id === profileId);
  const leaders = rows.filter(s => s.points === rows[0].points);
  const rank = me ? 1 + rows.filter(s => s.points > me.points).length : null;
  const tied = me && rows.filter(s => s.points === me.points).length > 1;
  const gap = me ? rows[0].points - me.points : null;
  const chronological = [...slots].sort((a,b) => a.time-b.time);
  let streak = 0, longest = 0;
  for (const s of chronological) {
    streak = s.status === "win" ? streak + 1 : 0;
    longest = Math.max(streak, longest);
  }
  const upsets = wins.map(({game}) => ({ game, margin: underdogMargin(game,serverNow) }))
    .filter(item => item.margin > 0).sort((a,b) => b.margin - a.margin);
  const today = central.format(serverNow);
  const date = chronological.some(s => s.date === today && !s.final) ? today
    : chronological.find(s => !s.locked)?.date ?? chronological.find(s => !s.final)?.date;
  const slate = chronological.filter(s => s.date === date).map(slot => {
    const { locked, game } = slot;
    // No aggregates, even a count, from selections that are not public yet.
    const revealed = locked ? rows.filter(s => valid(game,s.revealed_picks?.[game.id])) : [];
    const same = revealed.filter(s => s.revealed_picks?.[game.id] === picks[game.id]).length;
    const against = locked && me && slot.status === "pending" ? leaders.filter(s =>
      s !== me && valid(game,s.revealed_picks?.[game.id]) && s.revealed_picks?.[game.id] !== picks[game.id]) : [];
    return { ...slot, same, total: revealed.length, against: against.length };
  });
  const waiting = slots.filter(s => s.locked && !s.final && s.date !== date);
  const completeBoard = finished && rows.length === standings.filter(s => s.contest === "bowl").length &&
    rows.every(row => row.completed == null || slots.filter(({game}) => valid(game,row.revealed_picks?.[game.id])).length === row.completed);
  return { slots, wins: wins.length, losses, remaining, finished, rank, tied, gap, longest, upsets,
    slate, waiting, date, today, leaders: completeBoard ? leaders : [] };
}
