# UFC Picks seasons

Only covered, published MMA cards count after completion. UFC Picks Prep retains selection and staging. The August 1 alternate and matching staged records and November 7 alternate stay untouched. Never publish a stale draft for rollover.

The Championship uses the Central calendar year. The inaugural window starts September 7, 2026. Its field-last misses and two-decimal mean remain frozen separately from the full calendar archive. For each future closeout, verify the selected slate, completed cards, participants and scores, then call private.finalize_ufc_picks(year) once in a reviewed backend migration. This captures the canonical standings, rules, group results and decided lock evidence without editing source history. Publication is a separate manual action.

From 2027, one prediction on an included, decided bout qualifies a member. Every completed covered card counts, including prior misses at 50. No attendance cutoff is added. Event points and then correct predictions determine competition ranks (1, 1, 3). Each tied player gets the full placement, win and podium credit. Places 1–10 pay 100, 90, 82, 76, 71, 67, 64, 61, 59, 57, then one less down to 51.

Sum integer points. Drop zero after one card, one after two cards and two thereafter. Equal lows drop oldest first, then event ID. Wins, top-three results and accuracy include dropped cards. Season order uses total, wins, podiums, then correct divided by submitted decided picks without display rounding. Remaining ties share rank and title. No entries means no champion. One-decimal percentages are for display only.
