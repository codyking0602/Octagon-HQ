# Phase 5.4 — HQ operational watchdog

The existing sport owners remain the only publishers. The new half-hourly GitHub watchdog is a coordinator, not a second game engine, scheduler or code repair agent.

- Exact deployed frontend ancestry and latest frontend/backend release outcomes.
- NBA completed-week package equality between main and production, with Monday grace and guaranteed regular-season coverage.
- NFL/CFB Tuesday release receipts, selected/prepared/armed state, and actual live portrait; owner choice and missing research are escalated, never invented. CFB Spotlight-only remains valid.
- Existing scheduler wake timestamps, canonical ranking snapshot source, recent Picks monitoring decision, and near-term selected UFC package verification.
- Independent three-sport Daily playability and notification E2E proof recency/status.
- Delegate only to existing NBA publisher, Football Editorial Recovery, Daily monitor and canonical ranking sync. Max two manual dispatches per target per rolling 24 hours, 45-minute cooldown, no concurrent active jobs. No stale-commit redeploy, direct database writes, synthetic content, new approvals, automatic code edits, or destructive actions.
- One open GitHub issue per unresolved domain; no repeated issue comments or green messages; close only after positive health evidence. A missing/failed probe is not healthy. A successfully dispatched repair is not proof of recovery.
- The existing Football, Bar Trivia and UFC research tasks record execution receipts on the non-production branch ops/hq-editorial-receipts. The coordinator checks missed/blocked runs after two hours of grace, while a verified quiet week or owner selection pending is legitimate. This proves a task recorded its outcome, not every statistic. Exact odds/settlements, every notification recipient and event-specific ranking eligibility still require domain-owner evidence. NBA playoff/offseason coverage and football offseason expectations are intentionally not asserted without explicit schedules.

No personal data in issue bodies; only summarized operational state and trusted workflow links. GitHub issues are the durable incident channel. Incidents are assigned to the repository owner. A separate ChatGPT escalation task could not be created because the account has five active scheduled tasks; no existing task was paused. The existing editorial tasks remain the only source of their research/no-news receipts.

## Editorial execution receipts (no new ChatGPT task)

Branch: `ops/hq-editorial-receipts` (never merge or deploy). Paths: `.hq-watchdog/football-weekly.json`, `football-completion.json`, `bar-trivia.json`, `ufc-picks-prep.json` in the same directory. The branch stores only the latest receipt per existing task, not content, secrets, users, or approval. Each receipt uses version 1, task slug, scheduled_date (Central YYYY-MM-DD), observed_at (ISO timestamp), outcome (completed / no-work / awaiting-owner / pending / blocked), concise evidence, optional pr_number for a pending editorial PR. Write only after actual work/attempt and independently confirmed evidence, including quiet weeks and genuine blockers. Never replace a newer scheduled receipt with an older one; same-day retry may improve the status. Read exact blob SHA, update only the task's own file on that branch, and read back. The watchdog never writes to this branch. Task timestamps start at the next scheduled run after December 14 activation; no retroactive alerts. No changes to selection, content, or publication schedules.
