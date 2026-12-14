# NBA Weekly Spotlights — Approved Editorial Standard

## Publication

The NBA HQ Player Spotlight and Team of the Week are autonomous weekly features.
Use verified **completed Monday–Sunday Central Time** results; publish each Monday
at 8 AM CT. A Monday trigger in the preceding hour remains active through the release window. Staggered Monday retries and independent production monitors recover missed triggers, with subsequent daily recovery if needed. Keep the last verified package active; do not fabricate a winner or claim a run succeeded without green checks and verified deployment. Publication checks compare the complete deployed JSON at `https://the.hq-app.workers.dev/nba-weekly/active.json` against the verified package, including when no new repository changes are required. PR source probes use independent concurrency and cannot occupy the production publisher queue.

The first owner-approved, *interim* opening-week pair is Tyrese Maxey
(Philadelphia 76ers) and the Atlanta Hawks, based on the games completed through
October 23, 2026. The spotlight video specifically approved by the owner is
`https://www.youtube.com/watch?v=e8g1Fa8iYYM`. Replace the interim package
on the first verified weekly publication on Monday, November 2, 2026. The first verified October 19–25 package was published under the earlier Tuesday schedule; retain it until the next completed week.

## Player Spotlight criteria

Choose from players with at least two completed games and verifiable box-score
production. Use these approximate editorial weightings in the canonical generator:

- Statistical production: **40%**, with position-aware points, assists and rebounds
- Shooting efficiency: **20%**, with shot volume to avoid misleading percentages
- Team success: **20%**
- Defensive contribution: **20%**, using steals and blocks with position awareness

Spotlight cards contain identity, verified numbers and a player-highlight link only. **No written summaries, ever.**
Reduce casual consecutive-week repetition without vetoing an exceptional repeat.

**Player video policy:** Only link a directly matched video from the official
[YouTube @NBA channel](https://www.youtube.com/@NBA), channel ID
`UCWJ2lWNubArHWmf3FIHbfcQ`. No ESPN, team, or fan channels. Prefer focused
1–5-minute player performance clips, allow clips of 25–480 seconds if needed,
and avoid full-game highlights, extended cuts, interviews, or press conferences.
RSS provides no duration, so verified durations from the YouTube Data API
take precedence when available. Never invent a video ID or misleadingly label
the general channel a specific verified highlight.

## Team of the Week criteria

Require at least two completed games. Score principally by winning record,
then average scoring margin, points allowed, and opponent strength. The
current automated team model weights these **45% / 25% / 15% / 15%**.
The Team card uses a logo, weekly record, weekly statistics, verified season record and official conference seed. Display the season record and conference seed **inline with the team name** as `3–1 · #6 West`, with `3–0 THIS WEEK` as the only contextual line beneath the name. Never show an `AS OF` label or append `SEASON` to the displayed record. Retain the verified source timestamp in the package metadata. No summary,
no highlight video and no chevron. The entire card links to that team's current
season on **Basketball Reference** (Sports Reference): the URL's year is the
NBA season **ending** year (2026–27 => `/teams/ATL/2027.html`).

## Integrity and release

Use actual ESPN completed results and player lines; do not invent statistics,
profile links, or videos. Match video player name and publication window,
require channel identity, and archive each weekly result. Submit autonomous
updates as PRs and merge only on green exact-head CI with unchanged main,
then verify production deployment.

## Locked visual presentation (October 28, 2026)

NBA Player Spotlight uses the **established Football Player Spotlight card** as its permanent visual reference: 176px full-height portrait, `object-fit: cover` at 50% 35%, dark/neutral layered team accent background, right-edge photo fade, two-color strip under the photo, same content proportions and compact raised team-colored Watch Highlight CTA. No small bottom-aligned `contain` portraits or full-card purple saturation. Use the verified player team identity for both accent colors; Lakers use purple secondary, gold primary, and a legible deep-gold CTA. The player's full head must remain visible; verify representative portraits on narrow phones before modifying crop defaults. NBA-specific content keeps the date range, number of games, weekly average label, and four stat averages. Do not add Football's result or measurements. Team of the Week stays compact with its four verified metrics and inline season context.

## December 14 reliability repair

Resolve the exact finished week on fresh main before research. An already-recorded package goes straight to live delivery verification. If a trusted same-week bot PR is open, verify its exact two-file scope and archived package, resume that original head, and never create a competing PR. Validate the exact head after incorporating advancing main, then request GitHub protected auto-merge (no administrator override); an unresolved protected merge is a blocker, not a successful publication. Future retries resume the same PR. A deployment on newer main is permitted only if it contains the merge and byte-identical verified active package. Verify the live complete JSON before reporting success. Monday 8 AM Central, selection rules, official NBA video policy, and visual presentation remain unchanged.
