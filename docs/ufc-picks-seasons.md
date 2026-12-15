# UFC Picks seasons

Only covered, published MMA cards count after completion. UFC Picks Prep retains selection and staging. The August 1 alternate and matching staged records and November 7 alternate stay untouched. Never publish a stale draft for rollover.

The Championship uses the Central calendar year. The inaugural window starts September 7, 2026. Its field-last misses and two-decimal mean remain frozen separately from the full calendar archive. For each future closeout, verify the selected slate, completed cards, participants and scores, then call private.finalize_ufc_picks(year) once in a reviewed backend migration. This captures the canonical standings, rules, group results and decided lock evidence without editing source history. Publication is a separate manual action.

From 2027, one prediction on an included, decided bout qualifies a member. Every completed covered card counts, including prior misses at 50. No attendance cutoff is added. Event points and then correct predictions determine competition ranks (1, 1, 3). Each tied player gets the full placement, win and podium credit. Places 1–10 pay 100, 90, 82, 76, 71, 67, 64, 61, 59, 57, then one less down to 51.

Sum integer points. Drop zero after one card, one after two cards and two thereafter. Equal lows drop oldest first, then event ID. Wins, top-three results and accuracy include dropped cards. Season order uses total, wins, podiums, then correct divided by submitted decided picks without display rounding. Remaining ties share rank and title. No entries means no champion. One-decimal percentages are for display only.

## Annual reveal

After finalization, the Picks control owner can preview the six chapters on the season board. Only the final confirmation publishes the reviewed edition and queues the existing Picks recap notification with UFC scope. One season key, a locked final row and the draft fingerprint prevent duplicate editions. No migration or scheduled task publishes. Members replay from /championship/ufc?season=YYYY&reveal=1. The first five scenes play automatically unless paused or reduced motion is enabled. Your Season stays open. Members can share the official finish or a selected member’s summary after publication. The optional `&member=N` selects the one-based position in the immutable edition, so the link needs no account ID. Unpublished drafts ignore deep links.

Sharpshooter compares full-year correct picks divided by graded picks before rounding. It requires at least five cards and 25 decisions. Giant Slayer compares frozen odds on successful locks. Performance of the Year compares single-card point totals. Each recognizes every tied winner. For a personal best at equal points, show the card with more correct calls, then the earliest card.

The read-only projection checks the bout totals against the sealed archive. It counts distinct decided fights with a prediction, uses position one for main events and orders streaks by event and scheduled segment sequence, starting with prelims. Missing sequence data suppresses the streak. Favorite and underdog splits require sourced, timestamped opposing lines by lock. Unpriced decisions still count in overall accuracy.

The Championship race shows results through each official card, starting with each member’s first entry. Recompute inaugural field-last misses at each checkpoint using the field so far. Later seasons use the same drop and tiebreak function as the standings.

Wins and podiums in the Championship section include ties on covered cards in its window. Full-year numbers include every archived card. A perfect card needs at least one correct decision and no missed or incorrect graded bout. The upset highlight uses only confirmed winning underdog locks with frozen odds. It does not infer prices from present-day lines.

## History and the title race

The existing history projection combines sealed cards with completed cards from open years. Lifetime totals group by member ID. They count full-calendar event results, exclude reserved test profiles and calculate accuracy from total decided predictions. Annual podiums and titles come only from sealed Championship results. A defending champion holds the badge for the following season.

Movement compares the current placing with the previous completed card, recomputing drops and all tiebreakers. For one, two or three additional covered cards, the leader’s floor assumes all misses. The rival ceiling includes a new participant winning every remaining event. Reapply drops on both sides. Only a strict advantage guarantees the title in that scenario. No event is selected or published by the projection.
