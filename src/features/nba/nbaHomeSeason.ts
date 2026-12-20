// End the 2026 Cup promotion at midnight Central, without deleting its history.
export const NBA_CUP_HOME_END = Date.parse("2027-01-01T00:00:00-06:00");
export function nbaCupHomeVisible(now = Date.now()) { return now < NBA_CUP_HOME_END; }
