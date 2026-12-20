# Shane King's Contender Series — 2026 review evidence and owner ballot

**Status: unpublished draft; no award winner approved.** Snapshot as of December 19, 2026. PR 1 is evidence and editorial preparation only. PR 2 is the reveal and permanent archive; do not publish this ballot as final, write live rankings, or substitute editorial judgments for Shane's own outlook.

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

## Owner ballot — recommendations, not winners

| Award | Recommended nominee | Why | Alternatives and rationale |
|---|---|---|---|
| Prospect of the Year | Quillan Salkilld | 3–0 with three first-round finishes, including Dariush and a main-event submission of Gamrot; #1 SKCS, #8 UFC. Strength of opposition wins the tiebreak. | Damian Pinas: 4–0, four R1 KO/TKOs. Abdul Rakhman Yakhyaev: 3–0, three R1 finishes and ranked win over Krylov. Raul Rosas Jr.: 2–0, Font and Barcelos. |
| Biggest Riser | Damian Pinas | #7 on entry October 4 to #4 December 13 (+3), largest net gain since entry. | Yakhyaev, Salkilld and Rosas each +1; Rosas temporarily rose from #4 to #2. |
| Biggest Faller | Gable Steveson | #1 inaugural ranked board to #10 (−9), largest net fall. | Gautier −4; Kline −3 (despite winning her sole 2026 UFC fight). |
| Breakout Prospect | Damian Pinas | UFC debut in February; four first-round stoppages in four 2026 UFC fights. Strongest rookie-year run. | Yakhyaev: 3 first-round finishes this year. Alice Pereira: two stoppages, official #13 at age 20. |
| Best Scouting Call | Abdul Rakhman Yakhyaev | Inaugural July ranked board #3 before the October Krylov step-up, now #2 SKCS and #12 UFC. Credit the subsequent validation, not fights that already happened before entry. | Raul Rosas Jr.: September 21 entry before the Barcelos main event, rose to #2 afterward. Bilal Hasan: August 21 entry before debut KO, later lost to Gurule. |
| Biggest Disappointment | Gable Steveson | Initial #1 projection, then 12-second KO loss to Sharaf; 1–1 UFC year and major reset. | Gautier: Kopylov stopped him in R1 after a 2–0 start to 2026. Hasan: debut win followed by split decision setback. Editorial judgment, not a punishment for inactivity. |
| Fight of the Year | Raul Rosas Jr. vs Raoni Barcelos | September 26 main event, late fifth-round stoppage after a competitive fight; UFC's official recap describes a rally. | Alice Pereira vs Hailey Cowan (April 4): included in UFC's 2026 Ultimate Fight Card. Salkilld vs Gamrot (August 8): major main-event performance, though only one round. Full fight viewing/bonus comparison recommended before final selection. |
| Finish of the Year | Abdul Rakhman Yakhyaev vs Julius Walker | June 27 eight-second first-round knockout; exceptional speed and impact. | Salkilld vs Gamrot: first-round submission of elite grappler. Pinas vs Pulyaev: first-round knockout. |
| 2027 Prospect to Watch | Abdul Rakhman Yakhyaev | Three first-round wins in 2026 and official #12 in light heavyweight; the next step toward contenders is compelling. | Alice Pereira: age 20, ranked and two 2026 stoppages. Pinas: four finishes and next-level opposition ahead. Salkilld: scheduled February main event vs Benoit Saint Denis. |

**Approval record:** Cody must select/approve all nine winners individually; no selections yet. Shane provides his own outlook and any 2027 board changes. No automatically generated quotes or purported Shane opinions. Riser/faller use the proposed entry-to-latest definition unless Cody chooses another metric. All nominees subject to the final December 31 data refresh.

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
3. Collect Cody's nine individual award choices and Shane's actual outlook; store approvals distinctly from recommendations.
4. PR 2: reuse existing recap conventions; render compact interactive annual reveal and an immutable season archive. Preserve current SKCS board; 2027 board only if explicitly approved. No recurring data load, extra storage or cron necessary for this snapshot.
5. Validate exact PR head before any merge, coordinate with sole maintenance integration owner, verify production after authorized release.
