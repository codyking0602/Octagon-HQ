// Explicit editorial release gate. Do not flip until the season ledger has
// been reconciled through December 31 and the integration owner approves.
export const skcs2026Released = false;
export const skcs2026ReviewPath = "/fighters-to-watch/review/2026";
export const skcs2026ReviewVisible = skcs2026Released || import.meta.env.DEV;
