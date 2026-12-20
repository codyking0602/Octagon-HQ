import type { FootballMatchupBreakdown } from "../picks/footballMatchupBreakdowns";
import type { PickBout, PickHistoryBout, PickHistory } from "../picks/picksModel";
import type { PostseasonGame } from "../picks/cfbPostseason";
import { normTeam } from "./footballWeeklyPublication";

type FootballResult = PickBout | PickHistoryBout;
export type EditorialFinal = readonly [number, number];

function validScore(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function teamSides(breakdown: FootballMatchupBreakdown, home: string[], away: string[]) {
  const first = normTeam(breakdown.teams[0].name);
  const second = normTeam(breakdown.teams[1].name);
  const h = home.map(normTeam);
  const a = away.map(normTeam);
  if (first === second) return null;
  if (h.includes(first) && a.includes(second) && !a.includes(first) && !h.includes(second)) return "home-first";
  if (a.includes(first) && h.includes(second) && !h.includes(first) && !a.includes(second)) return "away-first";
  return null;
}

export function footballEditorialFinal(breakdown: FootballMatchupBreakdown, game: FootballResult | null): EditorialFinal | null {
  if (!game || !["red_win","blue_win","draw"].includes(game.resultStatus ?? "") ||
      !validScore(game.homeFinalScore) || !validScore(game.awayFinalScore)) return null;
  const sides = teamSides(breakdown, [game.homeTeamSlug ?? game.redFighterSlug, game.redFighterName],
    [game.awayTeamSlug ?? game.blueFighterSlug, game.blueFighterName]);
  return sides === "home-first" ? [game.homeFinalScore, game.awayFinalScore]
    : sides === "away-first" ? [game.awayFinalScore, game.homeFinalScore] : null;
}

export function postseasonActualTeams(game: PostseasonGame, games: readonly PostseasonGame[]) {
  return [game.team_a ?? games.find(g => g.id === game.from_a && g.contest === game.contest)?.winner,
    game.team_b ?? games.find(g => g.id === game.from_b && g.contest === game.contest)?.winner] as const;
}

export function matchEditorialPostseason(breakdown: FootballMatchupBreakdown, games: readonly PostseasonGame[]): PostseasonGame | undefined {
  const kickoff = Date.parse(breakdown.kickoffAt ?? "");
  if (!Number.isFinite(kickoff)) return undefined;
  const matches = games.filter(game => {
    const [a,b] = postseasonActualTeams(game, games);
    return a && b && Math.abs(Date.parse(game.kickoff_at) - kickoff) < 6 * 3600_000
      && teamSides(breakdown, [a], [b]) !== null;
  });
  return matches.length === 1 ? matches[0] : undefined;
}

export function postseasonEditorialFinal(breakdown: FootballMatchupBreakdown, game: PostseasonGame | undefined, games: readonly PostseasonGame[]): EditorialFinal | null {
  if (!game?.winner || !validScore(game.winner_score) || !validScore(game.loser_score)
      || game.winner_score <= game.loser_score) return null;
  const [a,b] = postseasonActualTeams(game, games);
  if (!a || !b || !teamSides(breakdown, [a], [b])) return null;
  const winner = normTeam(game.winner);
  if (winner !== normTeam(a) && winner !== normTeam(b)) return null;
  return winner === normTeam(breakdown.teams[0].name) ? [game.winner_score, game.loser_score] : [game.loser_score, game.winner_score];
}

// History supplies an already-loaded final when the weekly slate advances.
// Require a unique matchup from a completed slate spanning this kickoff.
export function historicalEditorialFinal(breakdown: FootballMatchupBreakdown, history: PickHistory): EditorialFinal | null {
  const kickoff = Date.parse(breakdown.kickoffAt ?? "");
  const week = /^weekly-(\d{4}-\d{2}-\d{2})-(?:cfb|nfl)$/.exec(breakdown.id)?.[1];
  if (!Number.isFinite(kickoff) || !week) return null;
  const matches = history.events.filter(event => event.eventId === `football-picks-${week}`
    && Date.parse(event.startsAt) <= kickoff + 6 * 3600_000
    && Date.parse(event.startsAt) >= kickoff - 7 * 86400_000 && Date.parse(event.completedAt) >= kickoff)
    .flatMap(event => event.bouts.map(game => footballEditorialFinal(breakdown, game)).filter((score): score is EditorialFinal => score !== null));
  return matches.length === 1 ? matches[0] : null;
}
