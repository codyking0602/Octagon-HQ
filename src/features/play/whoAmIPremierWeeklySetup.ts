import { isPremierWeeklyVersionFor } from "../../../supabase/functions/daily-challenge-runtime/premierWeeklyIdentity";
import { buildFootballWhoAmIAuthoredRound } from "./footballWhoAmIAuthoredRound";
import { buildNbaWhoAmIAuthoredRound } from "./nbaWhoAmIAuthoredRound";
import { buildUfcWhoAmIAuthoredRound } from "./ufcWhoAmIAuthoredRound";
import { OFFICIAL_SCORE_CONTRACT_VERSION } from "./officialScoreContract";
import { buildTwoRoundWhoAmIDailyPublication } from "./whoAmITwoRoundDailyRuntime";

type ApprovedWhoAmISelection = {
  readonly league: "NFL" | "CFB" | "UFC" | "NBA";
  readonly subjectId: string;
  readonly scriptId: "A" | "B";
  readonly clueIds: readonly string[];
  /** Optional vetted wording bound to the old authored clue, for this Weekly snapshot only. */
  readonly wordingFixes?: readonly {
    readonly originalId: string;
    readonly previousText: string;
    readonly id: string;
    readonly text: string;
  }[];
};

/** Resolves exact authored ladders supplied by the trusted approved server manifest. */
export function buildApprovedWhoAmIWeeklySetup(
  day: string,
  scheduleVersion: string,
  selected: readonly [ApprovedWhoAmISelection, ApprovedWhoAmISelection],
) {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(day) ? new Date(`${day}T12:00:00Z`) : new Date(NaN);
  const first = selected[0].league;
  const second = selected[1].league;
  const football = (first === "NFL" && second === "CFB") || (first === "CFB" && second === "NFL");
  const sport = football ? "football" : first === "UFC" && second === "UFC" ? "ufc"
    : first === "NBA" && second === "NBA" ? "nba" : null;
  if (!sport || !isPremierWeeklyVersionFor(scheduleVersion, sport) || !Number.isFinite(date.getTime())
    || date.toISOString().slice(0, 10) !== day || date.getUTCDay() !== 1
    || selected[0].subjectId === selected[1].subjectId) {
    throw new Error("Who Am I Premier Weekly descriptor or league pair is invalid.");
  }
  const bind = (entry: ApprovedWhoAmISelection, roundIndex: number) => {
    const {subjectId, scriptId, league} = entry;
    const round = league === "NFL" || league === "CFB"
      ? buildFootballWhoAmIAuthoredRound({ league, subjectId, scriptId })
      : league === "NBA" ? buildNbaWhoAmIAuthoredRound({subjectId, scriptId})
        : buildUfcWhoAmIAuthoredRound({subjectId, scriptId});
    const wordingFixes = entry.wordingFixes ?? [];
    const fixes = new Map(wordingFixes.map(fix => [fix.originalId, fix]));
    if (fixes.size !== wordingFixes.length || wordingFixes.length > 10
      || wordingFixes.some(fix => !round.clues.some(clue => clue.id === fix.originalId && clue.text === fix.previousText)
        || !fix.id.startsWith(`${fix.originalId}-premier-`) || fix.text.trim() !== fix.text
        || fix.text === fix.previousText || fix.text.length === 0 || fix.text.length > 400)) {
      throw new Error("Who Am I Premier Weekly wording evidence does not match the authored clue.");
    }
    const clues = round.clues.map(clue => {
      const fix = fixes.get(clue.id);
      return fix ? {...clue,id:fix.id,text:fix.text} : clue;
    });
    if (entry.clueIds.length !== 10 || new Set(entry.clueIds).size !== 10
      || clues.length !== 10 || clues.some((clue, index) => clue.id !== entry.clueIds[index])) {
      throw new Error("Who Am I Premier Weekly ladder does not match the approved clues.");
    }
    // Authored clue IDs often embed the answer. Only positional IDs belong
    // in the game projection; keep the certified source IDs server-side.
    const safeClues = clues.map((clue,index) => ({...clue,id:`premier-wai-r${roundIndex+1}-c${index+1}`}));
    return {round:{...round,clues:safeClues}, scriptId};
  };
  const runtimeVersion = sport === "ufc" ? "official-daily-runtime-v1" : `${sport}-official-daily-v1`;
  const publication = buildTwoRoundWhoAmIDailyPublication([bind(selected[0],0), bind(selected[1],1)],
    day, scheduleVersion, runtimeVersion, OFFICIAL_SCORE_CONTRACT_VERSION);
  // The private child is still the sole source of its initial clues when the
  // player advances. Returning both opening clues up front spoils round two.
  const roundPublic = publication.publicSetup.rounds as Array<Record<string,unknown>>;
  publication.publicSetup.rounds = roundPublic.map(({initial_state: _initialState, ...metadata}) => metadata);
  publication.privateSetupEvidence.source_clue_ids = selected.map(entry=>[...entry.clueIds]);
  return publication;
}

