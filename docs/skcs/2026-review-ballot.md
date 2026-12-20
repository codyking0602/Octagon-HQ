# Shane King's Contender Series — 2026 review evidence and owner ballot

**Status: owner-approved award selections; unpublished evidence draft.** Snapshot as of December 19, 2026. PR 1 is evidence and editorial preparation only. PR 2 is the reveal and permanent archive; do not publish before the final data check, write live rankings, or substitute editorial judgments for Shane's own outlook.

## Scope and reproducibility

- Canonical roster: [main at 94c6c79](https://github.com/codyking0602/Octagon-HQ/blob/94c6c7983c1e29b49882dab47362b6cbc13f74b3/src/features/home/shanesWatchlist.ts). All 11 fighters were present in the historical ranked board; no former fighters were observed. First ranked board July 30; an earlier unranked file exists July 25.
- The [evidence JSON](2026-review-evidence.json) contains each dated completed UFC fight and 12 substantive ranked-board snapshots, source commit IDs, official profile URLs, and derived totals. It is intentionally outside the deployed app. No new backend, migration, scheduler or runtime read.
- Count calendar-year UFC bouts of the 2026 SKCS cohort even if they occurred before the fighter joined the board. Exclude regional bouts, DWCS and exhibitions; separately label post-entry results if shown. A prospect-vs-prospect fight would be two fighter appearances but one unique bout. No such fight occurs in this ledger.
- Use official event-local date, not UTC date from Picks. Count KO/TKO and submissions among wins only. Finish rate = finishing wins / wins; win rate = wins / resolved appearances (no draws or NCs in this snapshot). Never aggregate the career UFC record on the live board as a season record.
- Reconstruct movement as first published rank minus last published rank. New entrants are not assigned a fictional January rank. Keep movement from the immediately previous update distinct from movement since entry. Preserve the actual historical rank and include the source commit when displaying a historical milestone.
- Official UFC rank is an observed December 19 profile rank, not a certified December 31 ranking and not proof of the date a fighter first entered official rankings.

## Objective findings (as of December 19)

11 prospects, 27 completed UFC bouts / appearances, 24 wins and 3 losses (88.9% wins); 19 finishing wins (79.2% of wins), 16 KO/TKO wins, 3 submissions, 13 first-round wins, 8 undefeated in their 2026 UFC fights. Five currently ranked by UFC: Kline #5 SW, Salkilld #8 LW, Rosas #10 BW, Yakhyaev #12 LHW, Pereira #13 WBW. No former prospects recorded. Recheck through December 31 before treating totals as final.

| Final SKCS rank | Prospect | First ranked | Peak SKCS | Change since entry | 2026 UFC record | Finishing wins |
|---:|---|---:|---:|---:|---|---:|
| 1 | Quillan Salkilld | 2 | 1 | +1 | 3–0 | 3 |
| 2 | Abdul Rakhman Yakhyaev | 3 | 2 | +1 | 3–0 | 3 |
| 3 | Raul Rosas Jr. | 4 | 2 | +1 | 2–0 | 1 |
| 4 | Damian Pinas | 7 | 4 | +3 | 4–0 | 4 |
| 5 | Fatima Kline | 2 | 2 | −3 | 1–0 | 0 |
| 6 | Daniil Donchenko | 4 | 4 | −2 | 3–0 | 1 |
| 7 | Bilal Hasan | 5 | 3 | −2 | 1–1 | 1 |
| 8 | Ty Miller | 7 | 7 | −1 | 2–0 | 2 |
| 9 | Ateba Gautier | 5 | 5 | −4 | 2–1 | 1 |
| 10 | Gable Steveson | 1 | 1 | −9 | 1–1 | 1 |
| 11 | Alice Pereira | 11 | 11 | 0 | 2–0 | 2 |

Movement is relative to entry, not necessarily an indication of declining ability: new additions can push undefeated fighters lower.

## Owner-approved 2026 awards and 2027 outlook feature

| Award | Recipient | Approved editorial direction |
|---|---|---|
| Prospect of the Year | Quillan Salkilld | 3–0 with three first-round finishes, including Dariush and a main-event submission of Gamrot; #1 SKCS, #8 UFC. Strength of opposition distinguishes his year. |
| Breakout Prospect of the Year | Damian Pinas | 4–0 in his UFC debut year, all first-round stoppages; climbed from #7 on entry to #4. Combines Breakout Prospect and Biggest Riser. |
| Biggest Setback | Gable Steveson | Started at #1 on the inaugural ranked board and fell to #10 after a 1–1 UFC year and the Sharaf loss. Combines Biggest Faller and Biggest Disappointment. |
| Scouting Call of the Year | Abdul Rakhman Yakhyaev | Shane had him ranked high from the very beginning: #3 on the inaugural ranked board on July 30, before his October statement victory over veteran Nikita Krylov. By December he was #2 SKCS and #12 UFC. Emphasize that early conviction and subsequent validation; do not imply Shane predicted wins that occurred before his documented entry. Feature the eight-second Julius Walker knockout as a highlight, not a separate award. |
| Fight of the Year | Raul Rosas Jr. vs Raoni Barcelos | September 26 main event, culminating in a fifth-round stoppage. |

**2027 Prospect to Watch (closing feature, not a sixth annual award): Alice Pereira.** Age 20, two UFC stoppage victories in 2026, and #13 in the observed UFC women's bantamweight rankings. No duplicate award recipients.

**Approval record:** Cody approved the consolidated five awards and Alice Pereira closing feature on December 19, 2026, with explicit instruction to emphasize Shane's high early ranking of Yakhyaev. The prior nine-category ballot is superseded. Finish and ranking-movement highlights remain part of the retrospective, without separate awards. Shane provides his own outlook and any 2027 board changes; do not manufacture quotes or personal opinions. Award selections are approved; the statistics still require the final December 31 data refresh before publication.

## Sources and discrepancies

The official UFC athlete pages in the JSON supplied dated fight histories; selected event/editorial sources corroborate award evidence:

- [Gamrot vs Salkilld results](https://www.ufc.com/news/ufc-fight-night-gamrot-vs-salkilld-results), [official scorecards](https://www.ufc.com/news/ufc-fight-night-gamrot-vs-salkilld-official-scorecards-judges), [2027 Sydney announcement](https://www.ufc.com/news/ufc-fight-night-sydney-main-event-set-quillan-salkilld-face-benoit-saint-denis).
- [UFC 333 prelim results](https://www.ufc.com/news/ufc-333-volkanovski-vs-evloev-prelim-results), [official scorecards](https://www.ufc.com/news/ufc-333-volkanovski-vs-evloev-official-scorecards).
- [Rosas vs Barcelos results](https://www.ufc.com/news/ufc-fight-night-rosas-jr-vs-barcelos-results), [Rosas prospect-to-contender feature](https://www.ufc.com/news/raul-rosas-jr-from-prospect-to-contender-ufc-vegas-121).
- [Pinas rookie-year preview](https://www.ufc.com/news/damian-pinas-looks-to-put-a-stamp-on-stellar-first-year-ufc-335), [UFC 332 results](https://www.ufc.com/news/ufc-332-silva-vs-wang-prelims-results), [Mexico scorecards](https://www.ufc.com/news/ufc-mexico-official-scorecards-moreno-vs-kavanagh).
- [UFC 2026 Ultimate Fight Card](https://www.ufc.com/news/ultimate-fight-card-2026), [DWCS week 1 results](https://www.ufc.com/news/dana-whites-contender-series-season-10-week-1-results) (Hasan's audition excluded from UFC totals).
- Read-only production reconciliation: public.pick_bouts + public.pick_events yielded 13 completed cohort rows and one unresolved Jones/Salkilld row. The latter is not an official completed fight and is excluded. private.skcs_appearances was empty; it is a recent, skipped-card monitor, not an annual ledger. No DB changes.
- UFC athlete history marks some losses ambiguously in its display; explicit fight-history prose, Picks results and opposition identities agree on Hasan/Gurule, Gautier/Kopylov and Steveson/Sharaf losses. Salkilld/Gamrot method is submission in the official result card and recap; do not use misleading athlete prose/search snippets. Steveson/Ellison time conflicts (2:31 vs 2:32); omitted pending reconciliation.
- Existing Rosas profile omits the September Barcelos win (career UFC record becomes 7–1, six consecutive wins, four finishes). Existing Pinas profile division differs from current official profile (LHW). Do not overwrite Shane's approved copy or ranking in this PR. A separate editorial correction may be coordinated with the maintenance owner.
- The earlier spoken reference to "Sean Pchange" is ambiguous; no fighter is added to Shane's board without confirmed identity and owner direction. Sean Sharaf is recorded as Steveson's opponent, not presumed to be a new SKCS member.

## Release handoff

1. Confirm all remaining 2026 events, official ranking snapshot and earliest ranked entries if a count of newly ranked fighters is desired.
2. Reconcile the one missing finish time if used; it does not affect the aggregate.
3. Cody's consolidated award choices are approved. Collect Shane's actual outlook if included; do not fabricate it. Preserve the explicit emphasis on Yakhyaev's early #3 ranking.
4. PR 2: reuse existing recap conventions; render compact interactive annual reveal and an immutable season archive. Preserve current SKCS board; 2027 board only if explicitly approved. No recurring data load, extra storage or cron necessary for this snapshot.
5. Validate exact PR head before any merge, coordinate with sole maintenance integration owner, verify production after authorized release.
