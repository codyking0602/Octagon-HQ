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
  if (!sport || scheduleVersion !== `${sport}-weekly-premier-v1` || !Number.isFinite(date.getTime())
    || date.toISOString().slice(0, 10) !== day || date.getUTCDay() !== 1
    || selected[0].subjectId === selected[1].subjectId) {
    throw new Error("Who Am I Premier Weekly descriptor or league pair is invalid.");
  }
  const bind = (entry: ApprovedWhoAmISelection) => {
    const {subjectId, scriptId, league} = entry;
    const round = league === "NFL" || league === "CFB"
      ? buildFootballWhoAmIAuthoredRound({ league, subjectId, scriptId })
      : league === "NBA" ? buildNbaWhoAmIAuthoredRound({subjectId, scriptId})
        : buildUfcWhoAmIAuthoredRound({subjectId, scriptId});
    if (entry.clueIds.length !== 10 || new Set(entry.clueIds).size !== 10
      || round.clues.length !== 10 || round.clues.some((clue, index) => clue.id !== entry.clueIds[index])) {
      throw new Error("Who Am I Premier Weekly ladder does not match the approved clues.");
    }
    return {round, scriptId};
  };
  const runtimeVersion = sport === "ufc" ? "official-daily-runtime-v1" : `${sport}-official-daily-v1`;
  return buildTwoRoundWhoAmIDailyPublication([bind(selected[0]), bind(selected[1])], day, scheduleVersion,
    runtimeVersion, OFFICIAL_SCORE_CONTRACT_VERSION);
}
