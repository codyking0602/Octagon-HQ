import { completion, lockNote, performance, rankLabel, type Scorecard } from "../home/homePicks";
import { CUP_BRACKET_LOCK_AT, CUP_BRACKET_SLOTS, CUP_GROUPS, cupCorrectGroups, cupGroupsFinal,
  cupPickCount, validCupBracket, type CupBracketPicks } from "./nbaCup2026";
import { cupStandings, type CupBracketEntry } from "./nbaCupStandings";
import { loadCupPreview, loadCupStandings, loadCupBrackets, loadOwnBracket, type CupStandingMember } from "./nbaCupRepository";
import { loadCupScoreFeed } from "./nbaCupScoresRepository";
import { NBA_FUTURES_LOCK_AT, emptyNbaFutures, NBA_FUTURES_SELECTIONS, nbaFuturesProgress } from "./nbaFutures";
import { loadNbaFutures } from "./nbaFuturesRepository";

const label = "Picks · NBA Cup";

export function cupRecord(profileId: string, members: CupStandingMember[], entries: CupBracketEntry[],
  results: CupBracketPicks): Scorecard {
  const me = cupStandings(members, entries, results).find(row => row.profile_id === profileId);
  // Wildcard bonuses and round weights affect the official rank only.
  const graded = CUP_BRACKET_SLOTS.filter(slot => results[slot] && me?.bracket[slot]);
  const total = me ? cupPickCount(me.picks) + graded.length : 0;
  const correct = me ? cupCorrectGroups(me.picks) + graded.filter(slot => me.bracket[slot] === results[slot]).length : 0;
  return performance(label, validCupBracket(results) ? "Final" : "Live",
    { correct, incorrect: total - correct }, me ? rankLabel(me.rank) : undefined);
}

export async function loadNbaHomePicks(profileId: string, now = Date.now()): Promise<Scorecard> {
  if (now < Date.parse(NBA_FUTURES_LOCK_AT)) {
    const futures = await loadNbaFutures();
    const saved = futures.own ? nbaFuturesProgress({...emptyNbaFutures(), ...futures.own}) : 0;
    return completion("Picks · Futures", saved, NBA_FUTURES_SELECTIONS, futures.locked, lockNote(Date.parse(futures.lock_at)));
  }
  const groups = await loadCupPreview();
  if (!groups.locked || !cupGroupsFinal(now)) {
    return completion(label, cupPickCount(groups.picks), CUP_GROUPS.length, groups.locked,
      groups.locked ? "Group play" : "Group winners");
  }
  if (now < CUP_BRACKET_LOCK_AT) {
    const saved = await loadOwnBracket(profileId);
    return completion(label, saved ? CUP_BRACKET_SLOTS.length : 0, CUP_BRACKET_SLOTS.length,
      false, lockNote(CUP_BRACKET_LOCK_AT));
  }
  const [members, entries, scores] = await Promise.all([loadCupStandings(), loadCupBrackets(), loadCupScoreFeed()]);
  return cupRecord(profileId, members, entries, scores.knockoutResults ?? {});
}
