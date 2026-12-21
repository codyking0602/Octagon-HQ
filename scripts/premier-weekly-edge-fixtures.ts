// Test-only fixtures generated from the existing repository banks; never a
// release candidate, no external data, private future slate or production key.
import {PREMIER_WEEKLY_ROTATION, type PremierWeeklyGame} from '../supabase/functions/daily-challenge-runtime/premierWeeklyContract';
import type {OfficialDailySetupPublication} from '../src/features/play/todaysChallengeRuntime';
import {buildApprovedAverageFanWeeklySetup} from '../src/features/play/averageFanDailyRuntime';
import {AVERAGE_FAN_CONTENT_BANKS} from '../src/features/games/averageFanContentBanks';
import {buildBarTriviaRun} from '../src/features/games/barTriviaEngine';
import {BAR_TRIVIA_QUESTION_BANK} from '../src/features/play/barTriviaQuestionBank';
import {NBA_BAR_TRIVIA_QUESTION_BANK} from '../src/features/nba/nbaBarTriviaQuestionBank';
import {approvedNbaBarTriviaWeeklyPublication} from '../src/features/nba/nbaBarTriviaDailyPublication';
import {buildApprovedBarTriviaWeeklySetup} from '../src/features/play/barTriviaDailyRuntime';
import {buildApprovedMillionaireWeeklySetup} from '../src/features/play/millionaireDailyRuntime';
import {millionaireFutureEditorialDailyRun} from '../src/features/play/millionaireDailyQuestionBank';
import {buildNbaOfficialMillionaireRun} from '../src/features/nba/nbaMillionaireDailyRotation';
import {buildApprovedSportsFeudWeeklySetup} from '../src/features/play/familyFeudDailyCore';
import {buildSportsFeudCasualPack} from '../src/features/play/sportsFeudDailyBanks';
import {buildNbaSportsFeudCasualPack} from '../src/features/nba/nbaSportsFeudBank';
import {buildApprovedWhoAmIWeeklySetup} from '../src/features/play/whoAmIPremierWeeklySetup';
import {buildFootballWhoAmIAuthoredRound} from '../src/features/play/footballWhoAmIAuthoredRound';
import {buildNbaWhoAmIAuthoredRound} from '../src/features/play/nbaWhoAmIAuthoredRound';
import {buildUfcWhoAmIAuthoredRound} from '../src/features/play/ufcWhoAmIAuthoredRound';
import {buildApprovedWavelengthWeeklySetup,premierWavelengthCanonicalCatalogVersion} from '../src/features/play/wavelengthPremierWeeklySetup';
import {PREMIER_WAVELENGTH_POLICY} from '../src/features/play/wavelengthPremierFrozen';
import {approvedWavelengthCatalog} from '../src/features/play/wavelengthCatalog';
import {footballWavelengthPlayableClues} from '../src/features/back-room/footballWavelengthModel';
import {nbaWavelengthClues} from '../src/features/nba/nbaWavelengthCatalog';
import {buildApprovedHigherLowerWeeklySetup} from '../src/features/play/higherLowerPremierWeeklySetup';
import {buildUfcHigherLowerTwoGameDailyPublication} from '../src/features/play/ufcHigherLowerDailyRuntime';
import {buildFootballHigherLowerTwoGameDailyPublication} from '../src/features/play/footballHigherLowerDailyRuntime';
import {buildNbaHigherLowerTwoGameDailyPublication} from '../src/features/nba/nbaHigherLowerDailyPublication';
import {buildApprovedFindLeaderWeeklySetup,type ApprovedFindLeaderRound} from '../src/features/play/findLeaderPremierWeeklySetup';
import {buildFootballDailyPersistenceSetup} from '../src/features/play/footballDailyPublicationFindLeader';
import {buildNbaFindLeaderDailyPublication} from '../src/features/nba/nbaFindLeaderDailyPublication';
import {buildOfficialDailySetup} from '../src/features/play/todaysChallengeRuntime';

export const anchor = '2027-01-04'; // isolated synthetic Monday inside the installed NBA regular-season window
export type Sport = 'ufc'|'football'|'nba';
type League = 'ufc'|'nfl'|'cfb'|'nba';
export type Action = Record<string,unknown>;
export interface Fixture {
 sport:Sport; league:League; game:PremierWeeklyGame; day:string; slot:number; version:string;
 board:OfficialDailySetupPublication; actions:Action[];
}
const sports = ['ufc','football','nba'] as const;
export const week = (i:number)=>new Date(Date.parse(anchor+'T00:00:00Z')+i*7*86400000).toISOString().slice(0,10);
const item = (id:string)=>({id,factKey:'fixture:'+id,sourceRef:'ci-fixture-only',certification:'approved' as const});
function waiEntry(league:'NFL'|'CFB'|'UFC'|'NBA',subjectId:string) {
 const scriptId='B' as const;
 const round=league==='UFC'?buildUfcWhoAmIAuthoredRound({subjectId,scriptId}):league==='NBA'?buildNbaWhoAmIAuthoredRound({subjectId,scriptId}):buildFootballWhoAmIAuthoredRound({league,subjectId,scriptId});
 return {league,subjectId,scriptId,clueIds:round.clues.map(c=>c.id)};
}
type SourceChild={setup_key:string;public_setup:{league?:ApprovedFindLeaderRound['league'];question:string;context:string};reveal_setup:{leader_id:string;candidates:ApprovedFindLeaderRound['candidates']}};
function leaderSelections(raw:unknown,sourceDay:string,sourceOrdinal?:number) {
 return (raw as SourceChild[]).map((r,i):ApprovedFindLeaderRound=>({league:r.public_setup.league??'UFC',sourceDay,sourceRound:i===0?0:1,sourceOrdinal,sourceSetupKey:r.setup_key,question:r.public_setup.question,context:r.public_setup.context,leaderId:r.reveal_setup.leader_id,candidates:r.reveal_setup.candidates.map(({id,value})=>({id,value}))})) as [ApprovedFindLeaderRound,ApprovedFindLeaderRound];
}
function fixture(sport:Sport,league:League,slot:number,game:PremierWeeklyGame):Fixture {
 const day=week(slot),version=sport+'-weekly-premier-v1';
 let board:OfficialDailySetupPublication,actions:Action[]=[];
 switch(game){
 case 'average_fan': {
  const bank=AVERAGE_FAN_CONTENT_BANKS[league];
  const questionIds=([2,3,4,5] as const).flatMap(grade=>bank.filter(q=>q.grade===grade&&!q.protectedFinal&&q.contentType==='evergreen').slice(0,2).map(q=>q.id));
  const finalQuestionId=bank.find(q=>q.protectedFinal&&q.contentType==='evergreen')!.id;
  board=buildApprovedAverageFanWeeklySetup(league,day,version,{questionIds,finalQuestionId});
  actions=[{fan:'cody'},...(board.privateSetupEvidence.questions as {id:string;answer:string}[]).flatMap(q=>[{question_id:q.id},{answer:q.answer},{continue:true}]),{final_decision:'go'},{answer:(board.privateSetupEvidence.final_question as {answer:string}).answer}]; break;
 }
 case 'bar_trivia': {
  const bank=league==='nba'?NBA_BAR_TRIVIA_QUESTION_BANK:BAR_TRIVIA_QUESTION_BANK;
  const ids=buildBarTriviaRun(bank,league,{random:()=>0.31,now:'2027-01-04',currentEventTarget:0}).map(q=>q.id);
  board=league==='nba'?approvedNbaBarTriviaWeeklyPublication(day,version,slot,ids):buildApprovedBarTriviaWeeklySetup(league,day,version,ids);
  actions=(board.privateSetupEvidence.questions as {answer:string}[]).flatMap((q,i)=>[...(i===9?[{wager:10}]:[]),{choice:q.answer}]);break;
 }
 case 'millionaire': {
  const run=league==='nba'?buildNbaOfficialMillionaireRun(0):millionaireFutureEditorialDailyRun(league,0);
  board=buildApprovedMillionaireWeeklySetup(league,day,version,slot,run.map(q=>q.id),run);
  actions=(board.privateSetupEvidence.run as {correctChoiceId:string}[]).map(q=>({type:'answer',choice_id:q.correctChoiceId,time_remaining_ms:120000}));break;
 }
 case 'sports_feud': {
  const pack=league==='nba'?buildNbaSportsFeudCasualPack('ci-fixture'):buildSportsFeudCasualPack(league,'ci-fixture');
  board=buildApprovedSportsFeudWeeklySetup(league,day,version,{main:pack.mainBoards.map(q=>q.id),fast:pack.fastMoney.map(q=>q.id),pack});
  // Eight ranked, four main answers and one fast answer, using native scoring.
  for(const q of [...pack.mainBoards,...pack.fastMoney]){
   const i=pack.fastMoney.indexOf(q);
   for(const a of q.answers.slice(0,i>=0?1:4))actions.push({type:'answer',answer:pack.entities.find(e=>e.id===a.entityId)!.displayName,...(i>=0?{question_id:q.id,question_index:i,time_remaining_ms:45000}:{})});
  }break;
 }
 case 'who_am_i': {
  // These are sample authored scripts already present in repository unit tests;
  // use variant B, not private approved selections.
  const pair=sport==='ufc'?[waiEntry('UFC','ufc:randy-couture'),waiEntry('UFC','ufc:miesha-tate')]:sport==='nba'?[waiEntry('NBA','nba:tim-duncan'),waiEntry('NBA','nba:stephen-curry')]:[waiEntry('NFL','peyton-manning'),waiEntry('CFB','cfb-tim-tebow')];
  board=buildApprovedWhoAmIWeeklySetup(day,version,pair as [typeof pair[number],typeof pair[number]]);
  actions=pair.flatMap((entry,i)=>[...(i?[{type:'next_round'}]:[]),{type:'reveal'},{type:'guess',subject_id:entry.subjectId}]);break;
 }
 case 'wavelength': {
  const cat=sport==='ufc'?approvedWavelengthCatalog:sport==='nba'?nbaWavelengthClues:footballWavelengthPlayableClues;
  const ids=cat.filter((_,i)=>i%2===0).map(q=>q.id);
  board=buildApprovedWavelengthWeeklySetup(sport,day,version,ids.map(item),{reference:'ci-fixture-only',policy:PREMIER_WAVELENGTH_POLICY,sport,catalog:premierWavelengthCanonicalCatalogVersion(sport),clueIds:ids,releaseNonce:'4a'.repeat(32)});
  const rounds=board.privateSetupEvidence.rounds as {private_setup_evidence:{target:number}}[];
  actions=rounds.flatMap((r,i)=>[...(i?[{type:'next_game'}]:[]),...Array.from({length:4},()=>({guess:r.private_setup_evidence.target}))]);break;
 }
 case 'higher_lower': {
  const legacy='2026-12-08';
  const native=sport==='ufc'?buildUfcHigherLowerTwoGameDailyPublication(legacy,'test-v1'):sport==='nba'?buildNbaHigherLowerTwoGameDailyPublication(legacy,'test-v1',0):buildFootballHigherLowerTwoGameDailyPublication(legacy,'test-v1');
  type Catalog=Parameters<typeof buildApprovedHigherLowerWeeklySetup>[4];
  const rows=native.privateSetupEvidence.rounds as {private_setup_evidence:{board:{questions:Catalog[number]['question'][]}}}[];
  const catalog=rows.flatMap(r=>r.private_setup_evidence.board.questions.map(question=>({...item(question.id),sport,question})));
  board=buildApprovedHigherLowerWeeklySetup(sport,day,version,[catalog.slice(0,10).map(x=>item(x.id)),catalog.slice(10).map(x=>item(x.id))],catalog);
  actions=catalog.map(q=>({choice:q.question.answer}));break;
 }
 case 'find_leader': {
  let selections:[ApprovedFindLeaderRound,ApprovedFindLeaderRound];
  if(sport==='football'){
   const d='2027-01-04';selections=leaderSelections(buildFootballDailyPersistenceSetup(d,'football-daily-v22-higher-lower-oct27','find_leader').privateSetupEvidence.rounds,d);
  }else if(sport==='nba'){
   const d='2027-01-11';selections=leaderSelections(buildNbaFindLeaderDailyPublication(d,'nba-daily-regular-v3-oct30-public',1).privateSetupEvidence.rounds,d,1);
  }else{
   let found:typeof selections|undefined;
   for(let i=0;i<20&&!found;i++){
    const d=new Date(Date.UTC(2027,0,1+2*i)).toISOString().slice(0,10);
    const candidate=leaderSelections(buildOfficialDailySetup('find_leader',d,'ufc-daily-v22-higher-lower-oct29').privateSetupEvidence.rounds,d);
    try{buildApprovedFindLeaderWeeklySetup(day,version,candidate);found=candidate;}catch{/* deterministic unsuitable legacy source */}
   }
   if(!found)throw new Error('CI Find the Leader fixture missing');selections=found;
  }
  board=buildApprovedFindLeaderWeeklySetup(day,version,selections);
  actions=selections.flatMap(r=>r.candidates.filter(q=>q.id!==r.leaderId).map(q=>({eliminated_id:q.id})));break;
 }
 }
 return {sport,league,slot,game,day,version,board,actions};
}
export function makeFixtures(){
 return sports.flatMap(sport=>Array.from({length:sport==='football'?24:12},(_,slot)=>fixture(sport,sport==='football'?(slot<12?'nfl':'cfb'):sport,slot,PREMIER_WEEKLY_ROTATION[slot%12]!)));
}

// Use the same native action dispatch as the corresponding Edge game; compare
// the final SQL score to the locally computed result, not merely an HTTP 200.
import {advanceOfficialDailyRuntime,type OfficialDailyRuntimeContext} from '../src/features/play/todaysChallengeRuntime';
import {advanceFootballOfficialDailyRuntime} from '../src/features/play/footballTodayChallengeAdvanceRuntime';
import {advanceNbaOfficialDailyRuntime} from '../src/features/nba/nbaDailyServerAdvance';
import {advanceCanonicalWhoAmIDailyRuntime} from '../src/features/play/whoAmITwoRoundDailyRuntime';
export function nativeFixtureResult(f:Fixture){
 let ctx:OfficialDailyRuntimeContext={...f.board,gameType:f.game,submissionState:{},publicState:f.board.publicSetup.initial_state as Record<string,unknown>};
 const run=f.game==='who_am_i'?advanceCanonicalWhoAmIDailyRuntime:f.sport==='football'?advanceFootballOfficialDailyRuntime:f.sport==='nba'?advanceNbaOfficialDailyRuntime:advanceOfficialDailyRuntime;
 let final:ReturnType<typeof run>|undefined;
 for(const [i,action] of f.actions.entries()){
  try{final=run(ctx,action);ctx={...ctx,publicState:final.publicState,submissionState:final.submissionState};}
  catch(e){throw Error(f.sport+'/'+f.league+'/'+f.game+' action '+i+': '+(e instanceof Error?e.message:String(e)));}
 }
 if(!final?.complete)throw Error('Incomplete native fixture '+f.sport+'/'+f.game);
 const score=Number(final.finalSubmission?.normalized_score??final.publicState.score??final.publicState.final_score);
 if(!Number.isFinite(score)||score<=0||score>100)throw Error('Invalid fixture score '+f.sport+'/'+f.game+' '+score);
 return score;
}
