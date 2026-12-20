export const FOOTBALL_TIME_ZONE = "America/Chicago";
export const FOOTBALL_TIME_ZONE_LABEL = "CT";

export function footballDateTimeLabel(value: string, includeWeekday = true) {
  const label = new Intl.DateTimeFormat("en-US", {
    ...(includeWeekday ? { weekday: "short" as const } : {}),
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: FOOTBALL_TIME_ZONE,
  }).format(new Date(value));

  return `${label} ${FOOTBALL_TIME_ZONE_LABEL}`;
}

// With no published slate, January and the spring still belong to the
// previous fall. A real event's season always takes precedence.
export function footballCalendar(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: FOOTBALL_TIME_ZONE, month: "numeric", year: "numeric",
  }).formatToParts(now);
  const year = Number(parts.find(p => p.type === "year")?.value);
  const month = Number(parts.find(p => p.type === "month")?.value);
  return { season: month < 8 ? year - 1 : year, offseason: month >= 3 && month < 8 };
}
