import type { NotificationItem } from "./notificationModel";

function isFootballRecap(item: Pick<NotificationItem, "title" | "summary">) {
  return /\b(football|ats|nfl|cfb|week)\b/i.test(`${item.title} ${item.summary}`);
}

/**
 * Keeps already-cached recap notifications useful while the backend repair reaches
 * every device. The destination still resolves through the canonical Picks archive.
 */
export function notificationDestination(
  item: Pick<NotificationItem, "kind" | "route" | "title" | "summary"> & Partial<Pick<NotificationItem, "aggregationKey">>,
): string | null {
  // Existing devices may still have the original UFC 335 inbox row cached.
  if (item.kind === "ranking_refresh_available" && item.aggregationKey === "ranking-refresh:event/ufc-335") {
    return "/?rankings-reveal=ufc-335";
  }
  // Legacy GOTW alerts (including already-delivered inbox rows) still carry
  // /football. Route each sport to the published matchup sheet instead.
  if (item.kind === "football_gotw_starting") {
    const league = /^(NFL|CFB) Game of the Week starts soon$/i.exec(item.title.trim())?.[1]?.toLowerCase();
    if (league) return `/football/picks?gotw=${league}`;
  }

  if (item.kind === "picks_recap_ready") {
    if (item.route?.startsWith("/football/picks")) {
      if (item.route.includes("view=recap")) return item.route;
      return `${item.route}${item.route.includes("?") ? "&" : "?"}view=recap`;
    }

    if (!item.route || item.route === "/picks") {
      return isFootballRecap(item) ? "/football/picks?view=recap" : "/picks?view=recap";
    }
  }

  return item.route;
}
