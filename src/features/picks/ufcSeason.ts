export function ufcSeason(now = new Date()) {
  return Number(new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago", year: "numeric",
  }).format(now));
}
