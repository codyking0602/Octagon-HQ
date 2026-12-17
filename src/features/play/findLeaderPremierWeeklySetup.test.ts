import {expect,it} from "vitest";
import {buildApprovedFindLeaderWeeklySetup,buildUfcPremierFindLeaderSource,type ApprovedFindLeaderRound} from "./findLeaderPremierWeeklySetup";
import {buildFootballDailyPersistenceSetup} from "./footballDailyPublicationFindLeader";
import {buildNbaFindLeaderDailyPublication} from "../nba/nbaFindLeaderDailyPublication";
import {buildOfficialDailySetup} from "./todaysChallengeRuntime";

type Fixture = {setup_key:string;public_setup:{league?:ApprovedFindLeaderRound["league"];question:string;context:string};reveal_setup:{leader_id:string;candidates:ApprovedFindLeaderRound["candidates"]}};
function selected(raw:unknown,sourceDay:string,sourceOrdinal?:number) {
  return (raw as Fixture[]).map((r, i): ApprovedFindLeaderRound=>({
    league:r.public_setup.league??"UFC",sourceDay,sourceRound:i===0?0:1,sourceOrdinal,
    sourceSetupKey:r.setup_key,question:r.public_setup.question,context:r.public_setup.context,
    leaderId:r.reveal_setup.leader_id,candidates:r.reveal_setup.candidates.map(({id,value})=>({id,value})),
  })) as [ApprovedFindLeaderRound,ApprovedFindLeaderRound];
}
const monday="2027-03-01";
const footballDay="2027-01-04";
const football = selected(buildFootballDailyPersistenceSetup(footballDay,"football-daily-v22-higher-lower-oct27","find_leader").privateSetupEvidence.rounds,footballDay);
const nbaDay="2027-01-11";
const nba = selected(buildNbaFindLeaderDailyPublication(nbaDay,"nba-daily-regular-v3-oct30-public",1).privateSetupEvidence.rounds,nbaDay,1);
it("preserves mixed NFL and CFB child grading, two-round shape and public redaction",()=>{
  const out=buildApprovedFindLeaderWeeklySetup(monday,"football-weekly-premier-v1",football);
  const source=buildFootballDailyPersistenceSetup(footballDay,"football-daily-v22-higher-lower-oct27","find_leader");
  expect(out.privateGradingEvidence).toEqual(source.privateGradingEvidence);
  expect(out.publicSetup).toEqual(source.publicSetup);
  expect(out.revealSetup).toEqual(source.revealSetup);
  expect(out.setupKey).toContain(monday);
  expect(JSON.stringify(out.publicSetup)).not.toMatch(/"leader_id"|"leader_value"|"value"/);
  expect(new Set(football.map(r=>r.league))).toEqual(new Set(["NFL","CFB"]));
});
it("binds NBA registered display scope and fails closed on any snapshot change",()=>{
  const out=buildApprovedFindLeaderWeeklySetup(monday,"nba-weekly-premier-v1",nba);
  expect(out.privateGradingEvidence).toEqual(buildNbaFindLeaderDailyPublication(nbaDay,"nba-daily-regular-v3-oct30-public",1).privateGradingEvidence);
  expect(()=>buildApprovedFindLeaderWeeklySetup(monday,"nba-weekly-premier-v1",[{...nba[0],context:"wrong"},nba[1]])).toThrow(/diverges/);
  expect(()=>buildApprovedFindLeaderWeeklySetup(monday,"nba-weekly-premier-v1",[{...nba[0],
    candidates:nba[0].candidates.map((r,i)=>i===1?{...r,value:r.value+1}:r)},nba[1]])).toThrow(/diverges/);
  expect(()=>buildApprovedFindLeaderWeeklySetup("2027-03-02","nba-weekly-premier-v1",nba)).toThrow(/descriptor/);
  expect(()=>buildApprovedFindLeaderWeeklySetup(monday,"football-weekly-premier-v1",[football[0],football[0]])).toThrow(/league pair/);
});
it("rejects the ambiguous CFB career-wins scope without widening the existing dataset",()=>{
  const day="2027-01-11";
  const extra=selected(buildFootballDailyPersistenceSetup(day,"football-daily-v22-higher-lower-oct27","find_leader").privateSetupEvidence.rounds,day);
  const cfb=extra.find(r=>r.league==="CFB")!;const nfl=football.find(r=>r.league==="NFL")!;
  expect(cfb.sourceSetupKey).toContain("cfb-coach-career-wins");
  expect(()=>buildApprovedFindLeaderWeeklySetup(monday,"football-weekly-premier-v1",[nfl,cfb])).toThrow(/scope wording/);
});
it("accepts a distinct official UFC pair without altering the existing projection",()=>{
 const good=Array.from({length:20},(_,i)=>{
  const day=new Date(Date.UTC(2027,0,1+2*i)).toISOString().slice(0,10);
  const source=buildOfficialDailySetup("find_leader",day,"ufc-daily-v22-higher-lower-oct29");
  try{return {source,out:buildApprovedFindLeaderWeeklySetup(monday,"ufc-weekly-premier-v1",selected(source.privateSetupEvidence.rounds,day))};}catch{return null;}
 }).find(Boolean)!;
 expect(good.out.publicSetup).toEqual(good.source.publicSetup);
 expect(good.out.privateGradingEvidence).toEqual(good.source.privateGradingEvidence);
});

it("rebuilds a seeded UFC source with a cutoff and publishes only its safe projection",()=>{
  const cutoff="2026-12-01",definition="title-fights-all-time";
  const seed=`ufc-premier-pilot-${definition}-0`;
  const setup=buildUfcPremierFindLeaderSource(cutoff,definition,seed);
  expect(setup.publicSetup.context).toContain("A fighter must have been eligible");
  expect(setup.publicSetup.context).toContain(`Results through ${cutoff}`);
  expect(setup.setupKey).not.toContain(seed);
  expect(JSON.stringify(setup.publicSetup)).not.toMatch(/"leader_id"|"leader_value"|"value"/);
  expect(()=>buildUfcPremierFindLeaderSource(cutoff,definition,"unregistered-seed")).toThrow(/descriptor/);
  expect(()=>buildUfcPremierFindLeaderSource("2026-02-30",definition,seed)).toThrow(/descriptor/);
});
