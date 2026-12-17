import {buildNbaFindLeaderDailyPublication} from "../nba/nbaFindLeaderDailyPublication";
import {buildFootballDailyPersistenceSetup} from "./footballDailyPublicationFindLeader";
import {buildOfficialDailySetup, type OfficialDailySetupPublication} from "./todaysChallengeRuntime";
import {OFFICIAL_SCORE_CONTRACT_VERSION} from "./officialScoreContract";
import {buildTwoGameDailyPublication} from "./dailyTwoGameRuntime";

type League = "NFL" | "CFB" | "NBA" | "UFC";
type Row = Readonly<{id:string;name:string;displayName?:string;value:number}>;
type RawChild = {
  setup_key:string;content_version:string;scoring_version:string;
  public_setup:Record<string,unknown> & {question:string;context:string;candidates:Row[];league?:League};
  reveal_setup:Record<string,unknown> & {leader_id:string;leader_value:number;candidates:Row[]};
  private_setup_evidence:Record<string,unknown>;
  private_grading_evidence:Record<string,unknown>;
};
export type ApprovedFindLeaderRound = Readonly<{
  league:League; sourceDay:string; sourceOrdinal?:number; sourceRound:0|1;
  /** Immutable binding to the official builder output and certified scope. */
  sourceSetupKey:string; question:string; context:string; leaderId:string;
  candidates:readonly Readonly<{id:string;value:number}>[];
}>;
const sourceVersions = {
  football:"football-daily-v22-higher-lower-oct27", nba:"nba-daily-regular-v3-oct30-public",
  ufc:"ufc-daily-v22-higher-lower-oct29",
};
const isDate = (value:string) => /^\d{4}-\d\d-\d\d$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10)===value;
const named = (row:Row) => (row.displayName ?? row.name).normalize("NFKD")
  .replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/\s+\d{4}$/,"").replace(/[^a-z0-9]/g,"");

const sourceFor = (entry: ApprovedFindLeaderRound) => {
  if (!isDate(entry.sourceDay) || (entry.sourceRound !== 0 && entry.sourceRound !== 1)) {
    throw new Error("Invalid Find the Leader source descriptor.");
  }
  const from = entry.league === "NFL" || entry.league === "CFB"
    ? buildFootballDailyPersistenceSetup(entry.sourceDay,sourceVersions.football,"find_leader")
    : entry.league === "NBA"
      ? (() => {
        if (typeof entry.sourceOrdinal !== "number" || !Number.isSafeInteger(entry.sourceOrdinal) || entry.sourceOrdinal<0)
          throw new Error("NBA Find the Leader requires the source ordinal.");
        return buildNbaFindLeaderDailyPublication(entry.sourceDay,sourceVersions.nba,entry.sourceOrdinal);
      })()
      : buildOfficialDailySetup("find_leader",entry.sourceDay,sourceVersions.ufc);
  const rounds = from.privateSetupEvidence.rounds;
  if (!Array.isArray(rounds) || rounds.length!==2) throw new Error("Find the Leader source is not a two-round publication.");
  return rounds[entry.sourceRound] as RawChild;
};

/** Only trusted manifest selections may be used. Does not activate the Premier version. */
export function buildApprovedFindLeaderWeeklySetup(
  day:string, scheduleVersion:string, selected:readonly [ApprovedFindLeaderRound,ApprovedFindLeaderRound],
) {
  const [first,second] = selected.map(entry=>entry.league);
  const sport = (first==="NFL"&&second==="CFB")||(first==="CFB"&&second==="NFL")
    ? "football" : first==="NBA"&&second==="NBA" ? "nba" : first==="UFC"&&second==="UFC" ? "ufc" : null;
  if (!sport || !isDate(day) || new Date(day).getUTCDay()!==1 || scheduleVersion!==`${sport}-weekly-premier-v1`) {
    throw new Error("Invalid Find the Leader Premier Weekly descriptor or league pair.");
  }
  const identities = new Set<string>(), metrics = new Set<string>();
  const bind = (entry:ApprovedFindLeaderRound):OfficialDailySetupPublication => {
    const round = sourceFor(entry); const pub = round.public_setup; const reveal = round.reveal_setup;
    const rows = reveal.candidates;
    const ids = rows.map(row=>row.id);
    const leader = rows.find(row=>row.id===reveal.leader_id);
    const rankValue = (value:number) => entry.league==="NBA"?Number(value.toFixed(1)):value;
    const isLower = /^lowest\b/i.test(pub.context);
    const metric = `${entry.league}|${String(pub.stat_label).toLowerCase()}`;
    if (entry.league==="CFB" && round.setup_key.includes("cfb-coach-career-wins")) {
      throw new Error("CFB Find the Leader career wins requires certified scope wording.");
    }
    if (metrics.has(metric) || round.setup_key!==entry.sourceSetupKey
      || round.scoring_version!==OFFICIAL_SCORE_CONTRACT_VERSION
      || (entry.league!=="UFC" && pub.league!==entry.league) || pub.question!==entry.question || pub.context!==entry.context
      || reveal.leader_id!==entry.leaderId || !leader || reveal.leader_value!==leader.value || !Number.isFinite(leader.value)
      || rows.length!==10 || new Set(ids).size!==10 || entry.candidates.length!==10 || pub.candidates.length!==10
      || rows.some((row,i)=>!named(row)||!Number.isFinite(row.value)||pub.candidates[i]?.id!==row.id
        || pub.candidates[i]?.name!==row.name || "value" in pub.candidates[i]
        || entry.candidates[i]?.id!==row.id || entry.candidates[i]?.value!==row.value
        || (row.id!==leader.id && !(isLower?rankValue(row.value)>rankValue(leader.value):rankValue(row.value)<rankValue(leader.value))))) {
      throw new Error("Find the Leader board diverges from its approved scope, contestants, or strict leader.");
    }
    for(const row of rows) {
      const key = named(row);
      if (identities.has(key)) throw new Error("Find the Leader contains repeated contestants.");
      identities.add(key);
    }
    metrics.add(metric);
    return {
      setupKey:round.setup_key,contentVersion:round.content_version,scoringVersion:round.scoring_version,
      publicSetup:pub,revealSetup:reveal,
      privateSetupEvidence:round.private_setup_evidence,privateGradingEvidence:round.private_grading_evidence,
    };
  };
  return buildTwoGameDailyPublication({sport,gameType:"find_leader",day,scheduleVersion,children:[bind(selected[0]),bind(selected[1])]});
}
