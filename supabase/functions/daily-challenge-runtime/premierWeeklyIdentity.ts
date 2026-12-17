// Shared syntax only. The canonical publisher still requires the exact sealed board.
export type PremierWeeklySport = "ufc" | "football" | "nba";
export type PremierWeeklyVersion = `${PremierWeeklySport}-weekly-premier-v${number}`;

export function premierWeeklySportForVersion(version: unknown): PremierWeeklySport | undefined {
  if (typeof version !== "string") return;
  const parsed = /^(ufc|football|nba)-weekly-premier-v[1-9][0-9]{0,5}$/.exec(version);
  return parsed?.[0] === version ? parsed[1] as PremierWeeklySport : undefined;
}

export function isPremierWeeklyVersionFor(version: unknown, sport: string): version is PremierWeeklyVersion {
  return premierWeeklySportForVersion(version) === sport;
}
