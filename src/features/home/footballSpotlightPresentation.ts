import type { FootballPlayerSpotlight } from "./footballPlayerSpotlightSchedule";

/** Preserve the published lines verbatim, including zeroes. A total cannot identify the type of every TD. */
export function footballSpotlightForDisplay(spotlight: FootballPlayerSpotlight): FootballPlayerSpotlight {
  const result = spotlight.result.trim();
  const caption = result.length > 32 && /^[WL] \d+/.test(result) ? result.split(" · ")[0] : result;
  return { ...spotlight, result: caption };
}
