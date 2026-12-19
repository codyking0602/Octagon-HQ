# Phase 4 — due-gated scheduler rollout (#2759)

This is a focused extraction from recovery PR #2763, with conservative malformed-proof handling. **Operator-only: merging does not activate either guard.** The maintenance integration owner coordinates release, not a competing workstream. Do not apply against a live project before exact-head CI and a controlled quiet window.

## Scope
- NBA: skip its existing scheduled HTTP invocation only when the authoritative materialization descriptor positively confirms publication; retain season boundaries, 30-minute Central prepublication, fallback on unknown proof/errors, and all three sibling requests and authorization.
- Football editorial asset verification: skip only proven idle periods; retain Monday 9 PM CT through the next editorial week, independent per-sport preparation and late packages. Uncertain states fail open to the original authorized handler.
- Do not change Football challenge cadence (auction maintenance), UFC, pick monitoring, editorial finalizer, access controls, game data or cron history. No new scheduler or paid resource.

## Before activation
1. Re-resolve main, confirm the exact green PR head and current deployed source. Confirm that scheduler job IDs/names, owner, commands, active status, and five-minute cadence match the reviewed inventory. Save complete original commands and SHA-256 in a protected owner-controlled location; do not put commands, tokens, or Vault values in GitHub or logs. The installation guards reject drift; compare the entire current command to the captured preflight separately.
2. Rehearse on an isolated target with network disabled and matching SQL/role shapes. The exact-head offline tests run both original scheduler migration fixtures and both operator scripts. Confirm actual deployed RPC descriptors with read-only due probes (including Monday midnight), editorial readiness, authorization and current publisher behavior. Do not run the live command manually.
3. Coordinate with the existing maintenance owner; do not activate during CFP deadlines, publication or scoring. Apply one operator SQL file at a time as the current job owner using a protected connection, with ON_ERROR_STOP. Inspect resulting command hashes and unchanged schedule, owner, token and sibling calls. Wait for naturally scheduled ticks and verify status and actual function logs before proceeding to the second. Recheck next scheduled publication, late editorial release and auction lifecycle.
4. If any error, unexpected missed work or increased latency occurs, restore the exact backed-up command using cron.alter_job(jobid, command => protected_original_command) as the original owner. Confirm hash, schedule and activity. Never execute stale backups against unrelated newer scheduler changes. Guards may remain unused after rollback; do not remove application data. Do not log commands.
5. Compare matched normal-use windows using observed gateway function invocations and provider quota counters; estimated maximum avoidance is 288 calls/day per guard, not guaranteed billed savings. SQL wakeups and job history continue at the existing cadence. No physical space reduction is claimed. Keep #2759 open until production checks pass.

## Offline proof
The two PGlite rehearsals use only fake tokens and isolated in-memory databases. Run with pinned @electric-sql/pglite 0.6.3, Node 24, from the repository root. No production connection is used. Exact-head validation is required; this is not a full production clone.
