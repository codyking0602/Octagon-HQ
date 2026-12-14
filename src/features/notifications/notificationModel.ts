export const notificationKinds = [
  "crowns_request_received",
  "war_room_mention",
  "war_room_reply",
  "war_room_invite_accepted",
  "game_challenge_received",
  "game_challenge_accepted",
  "game_opponent_finished",
  "game_challenge_result_ready",
  "game_challenge_expiring",
  "auction_action_required",
  "auction_result_ready",
  "picks_repick_required",
  "picks_fight_cancelled",
  "picks_incomplete_near_lock",
  "picks_recap_ready",
  "picks_season_result_changed",
  "picks_card_updated",
  "ufc_event_starting",
  "football_picks_open",
  "football_gotw_starting",
  "nba_launch_available",
  "nba_daily_four_hours",
  "nba_results_ready",
  "mlb_launch_available",
  "mlb_challenge_available",
  "mlb_challenge_four_hours",
  "mlb_round_available",
  "mlb_round_recap",
  "daily_challenge_four_hours",
  "daily_streak_at_risk",
  "daily_challenge_available",
  "achievement_unlocked",
  "new_game_available",
  "nba_gm_launch_available",
  "ranking_refresh_available",
  "rankings_reveal_published",
  "fighter_watchlist_added",
  "card_change_detected",
  "fighter_replacement_detected",
  "fight_cancellation_detected",
  "fight_order_changed",
  "fight_moved_off_card",
  "published_card_mismatch",
  "event_draft_ready",
  "picks_card_missing",
  "odds_match_failed",
  "monitoring_repeatedly_failed",
  "provider_quota_low",
  "all_results_entered",
  "event_ready_to_complete",
  "post_lock_correction_review",
] as const;

export const notificationCategories = [
  "social",
  "picks",
  "games",
  "rankings",
  "operations",
] as const;

export const notificationPriorities = ["push_candidate", "in_app"] as const;

export const notificationPreferenceKeys = [
  "picksReminders",
  "dailyChallengeReminders",
  "gameChallengeActivity",
  "warRoomActivity",
] as const;

export type NotificationKind = typeof notificationKinds[number];
export type NotificationCategory = typeof notificationCategories[number];
export type NotificationPriority = typeof notificationPriorities[number];
export type NotificationPreferenceKey = typeof notificationPreferenceKeys[number];
export type NotificationSport = "ufc" | "football" | "mlb" | "nba";

export const pushNotificationSports = ["ufc", "football", "mlb", "nba"] as const;
export type PushNotificationSport = typeof pushNotificationSports[number];
export type NotificationPushSports = Record<PushNotificationSport, boolean>;
export const defaultNotificationPushSports: NotificationPushSports = {
  // New members explicitly select the sports they follow; legacy push users are
  // seeded with their pre-existing UFC/Football/MLB entitlement server-side.
  ufc: false,
  football: false,
  mlb: false,
  nba: false,
};
export type NotificationPermissionState = "unsupported" | "default" | "granted" | "denied";
export type NotificationDevicePushStatus =
  | "checking"
  | "off"
  | "on"
  | "enabling"
  | "disabling"
  | "blocked"
  | "unsupported"
  | "error";

export interface NotificationItem {
  id: string;
  aggregationKey: string;
  kind: NotificationKind;
  category: NotificationCategory;
  priority: NotificationPriority;
  title: string;
  summary: string;
  route: string | null;
  actionLabel: string | null;
  aggregateCount: number;
  latestEventAt: string;
  isRead: boolean;
}

export interface NotificationSnapshot {
  items: NotificationItem[];
  unreadCount: number;
}

export interface NotificationPreferences {
  picksReminders: boolean;
  dailyChallengeReminders: boolean;
  gameChallengeActivity: boolean;
  warRoomActivity: boolean;
  criticalActions: true;
  updatedAt: string | null;
}

export interface NotificationDeviceReadiness {
  status: "checking" | "ready" | "unsupported" | "error";
  secureContext: boolean;
  notificationsSupported: boolean;
  serviceWorkerSupported: boolean;
  pushSupported: boolean;
  serviceWorkerReady: boolean;
  installed: boolean;
  isIos: boolean;
  installPromptAvailable: boolean;
  permission: NotificationPermissionState;
}

export interface NotificationDevicePushState {
  status: NotificationDevicePushStatus;
  currentDeviceRegistered: boolean;
  activeDeviceCount: number;
}

export const defaultNotificationPreferences: NotificationPreferences = {
  picksReminders: true,
  dailyChallengeReminders: true,
  gameChallengeActivity: true,
  warRoomActivity: true,
  criticalActions: true,
  updatedAt: null,
};

export const initialNotificationDeviceReadiness: NotificationDeviceReadiness = {
  status: "checking",
  secureContext: false,
  notificationsSupported: false,
  serviceWorkerSupported: false,
  pushSupported: false,
  serviceWorkerReady: false,
  installed: false,
  isIos: false,
  installPromptAvailable: false,
  permission: "unsupported",
};

export const initialNotificationDevicePushState: NotificationDevicePushState = {
  status: "checking",
  currentDeviceRegistered: false,
  activeDeviceCount: 0,
};

const categoryLabels: Record<NotificationCategory, string> = {
  social: "Social",
  picks: "Picks",
  games: "Games",
  rankings: "Rankings",
  operations: "Control",
};

const categoryMarks: Record<NotificationCategory, string> = {
  social: "@",
  picks: "✓",
  games: "★",
  rankings: "#",
  operations: "!",
};

const nbaOnlyKinds = new Set<NotificationKind>([
  "nba_launch_available",
  "nba_daily_four_hours",
  "nba_results_ready",
]);

const mlbOnlyKinds = new Set<NotificationKind>([
  "mlb_launch_available",
  "mlb_challenge_available",
  "mlb_challenge_four_hours",
  "mlb_round_available",
  "mlb_round_recap",
]);

const ufcOnlyKinds = new Set<NotificationKind>([
  "picks_repick_required",
  "picks_fight_cancelled",
  "picks_incomplete_near_lock",
  "picks_recap_ready",
  "picks_season_result_changed",
  "picks_card_updated",
  "ufc_event_starting",
  "ranking_refresh_available",
  "rankings_reveal_published",
  "fighter_watchlist_added",
  "card_change_detected",
  "fighter_replacement_detected",
  "fight_cancellation_detected",
  "fight_order_changed",
  "fight_moved_off_card",
  "published_card_mismatch",
  "event_draft_ready",
  "picks_card_missing",
  "odds_match_failed",
  "monitoring_repeatedly_failed",
  "provider_quota_low",
  "all_results_entered",
  "event_ready_to_complete",
  "post_lock_correction_review",
]);

function routeMatches(route: string, root: string) {
  return route === root || route.startsWith(`${root}/`) || route.startsWith(`${root}?`);
}

export function notificationSport(item: Pick<NotificationItem, "kind" | "route">): NotificationSport | null {
  const route = item.route ?? "";
  if (item.kind === "football_gotw_starting" || routeMatches(route, "/football")) return "football";
  if (routeMatches(route, "/nba") || routeMatches(route, "/championship/nba") || route.startsWith("/?hq-reveal=basketball-")) return "nba";
  if (routeMatches(route, "/mlb")) return "mlb";
  if (
    routeMatches(route, "/picks")
    || routeMatches(route, "/play")
    || routeMatches(route, "/rankings")
    || routeMatches(route, "/intelligence")
  ) return "ufc";
  if (nbaOnlyKinds.has(item.kind)) return "nba";
  if (mlbOnlyKinds.has(item.kind)) return "mlb";
  if (ufcOnlyKinds.has(item.kind)) return "ufc";
  return null;
}

export function notificationSportLabel(sport: NotificationSport) {
  if (sport === "football") return "Football";
  if (sport === "mlb") return "MLB";
  if (sport === "nba") return "NBA";
  return "UFC";
}

export function notificationCategoryLabel(category: NotificationCategory) {
  return categoryLabels[category];
}

export function notificationCategoryMark(category: NotificationCategory) {
  return categoryMarks[category];
}

export function formatNotificationAge(value: string, now = Date.now()) {
  const elapsed = Math.max(0, now - new Date(value).getTime());
  const minutes = Math.floor(elapsed / 60_000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}
