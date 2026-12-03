/** The server-owned projection determines the actual challenge period.
 * The December 7 cutover is intentional; do not change historical boards.
 */
export function challengeCadenceNote(
  centralDay?: string | null,
  scheduleVersion?: string | null,
): string | null {
  if (scheduleVersion?.endsWith("-weekly-v1")) {
    return "New every Monday · play all week";
  }
  if (centralDay && centralDay >= "2026-11-30" && centralDay < "2026-12-07") {
    return "Previous rotation ends Dec 6 · weekly starts Dec 7";
  }
  return null;
}

export function challengePeriodLabel(centralDay: string, scheduleVersion?: string | null): string {
  const label = new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC", month: "short", day: "numeric",
    ...(scheduleVersion?.endsWith("-weekly-v1") ? {} : { weekday: "short" as const }),
  }).format(new Date(centralDay + "T12:00:00Z"));
  return scheduleVersion?.endsWith("-weekly-v1") ? "Week of " + label : label;
}
