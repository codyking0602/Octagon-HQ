/** The server-owned projection determines the actual challenge period.
 * The December 7 cutover is intentional; do not change historical boards.
 */
export function isWeeklyChallengePeriod(centralDay?: string | null, scheduleVersion?: string | null): boolean {
  return scheduleVersion?.endsWith("-weekly-v1") === true
    || (centralDay === "2026-12-02" && scheduleVersion === "ufc-daily-v22-higher-lower-oct29")
    || (centralDay === "2026-12-03" && ["football-daily-v22-higher-lower-oct27", "nba-daily-regular-v3-oct30-public"].includes(scheduleVersion ?? ""));
}

export function challengeCadenceNote(
  centralDay?: string | null,
  scheduleVersion?: string | null,
): string | null {
  if (scheduleVersion?.endsWith("-weekly-v1")) {
    return "New every Monday · play all week";
  }
  if (isWeeklyChallengePeriod(centralDay, scheduleVersion)) {
    return "Play through Sunday · new challenge Monday, Dec 7";
  }
  return null;
}

export function challengePeriodLabel(centralDay: string, scheduleVersion?: string | null): string {
  const label = new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC", month: "short", day: "numeric",
    ...(scheduleVersion?.endsWith("-weekly-v1") ? {} : { weekday: "short" as const }),
  }).format(new Date(centralDay + "T12:00:00Z"));
  return scheduleVersion?.endsWith("-weekly-v1") ? "Week of " + label : isWeeklyChallengePeriod(centralDay, scheduleVersion) ? "Through Dec 6" : label;
}
