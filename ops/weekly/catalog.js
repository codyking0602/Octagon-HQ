// Vite SSR only. Read the real selectors, including generated and corrected rows.
import {AVERAGE_FAN_CONTENT_BANKS as fan} from '../../src/features/games/averageFanContentBanks'
import {BAR_TRIVIA_QUESTION_BANK as bar} from '../../src/features/play/barTriviaQuestionBank'
import {NBA_BAR_TRIVIA_QUESTION_BANK as nbaBar} from '../../src/features/nba/nbaBarTriviaQuestionBank'
import {PREMIER_BAR_TRIVIA_RETIRED_IDS as deadBar, PREMIER_SPORTS_FEUD_RETIRED_IDS as deadFeud} from '../../src/features/play/premierEditorialRetirements'
import {millionaireFutureEditorialDailyRun, MILLIONAIRE_FUTURE_EDITORIAL_RUN_COUNT} from '../../src/features/play/millionaireDailyQuestionBank'
import {futureMillionaireErrata,MILLIONAIRE_FUTURE_EDITORIAL_RELEASE_DAY} from '../../src/features/play/millionaireDailyRuntime'
import {NBA_MILLIONAIRE_QUESTION_BANK as nbaMoney} from '../../src/features/nba/nbaMillionaireBank'
import {NBA_SPORTS_FEUD_MAIN, NBA_SPORTS_FEUD_FAST} from '../../src/features/nba/nbaSportsFeudBank'
import {NFL_FEUD_REBUILD_CANDIDATES as nfl, CFB_FEUD_REBUILD_CANDIDATES as cfb} from '../../src/features/play/footballSportsFeudRebuildCandidates'
import * as gate from '../../src/features/play/ufcSportsFeudV2EditorialReleaseGate'
import * as retained from '../../src/features/play/ufcSportsFeudV2RetainedDraft'
import {footballWhoAmIAuthoredIdentities} from '../../src/features/games/footballWhoAmIAuthoredScripts'
import {ufcWhoAmIAuthoredLaunchPool as ufcWhoAmIAuthoredIdentities} from '../../src/features/games/ufcWhoAmIAuthoredLaunchPool'
import {nbaWhoAmIAuthoredIdentities} from '../../src/features/games/nbaWhoAmIAuthoredScripts'
import {approvedWavelengthCatalog} from '../../src/features/play/wavelengthCatalog'
import {footballWavelengthPlayableClues} from '../../src/features/back-room/footballWavelengthModel'
import {nbaWavelengthClues} from '../../src/features/nba/nbaWavelengthCatalog'
import {footballFindLeaderMetricDefinitions, footballFindLeaderLeagueForDomain} from '../../src/features/back-room/footballFindLeaderStats'
import {findLeaderQuestions} from '../../src/features/play/findLeaderEngine'
import {NBA_FIND_LEADER_DEFINITIONS,nbaFindLeaderSubjects} from '../../src/features/nba/nbaFindTheLeaderModel'
import {UFC_HIGHER_LOWER_FIGHTERS} from '../../src/features/play/ufcHigherLowerModel'
import {footballFactualRecords,getFootballSubject} from '../../src/features/back-room/footballFactualStats'
import {footballHitTheNumberSubjects} from '../../src/features/back-room/footballHitTheNumberModel'
import {hitTheNumberStatRows} from '../../src/features/play/hitTheNumberEngine'
import {nbaHitSubjects} from '../../src/features/nba/nbaHitTheNumberStats'
import {rankedPlayFighters} from '../../src/features/play/playFighterPool'
import {footballBlindResumeMatchups} from '../../src/features/back-room/footballBlindResumeModel'
export {PREMIER_WEEKLY_ROTATION as rotation, assertPremierWeeklyManifest} from '../../supabase/functions/daily-challenge-runtime/premierWeeklyContract'
export {compilePremierWeeklyRelease,buildPremierWeeklyOfflineBoard} from '../../src/features/play/premierWeeklyOfflineCompiler'

export function inventory(add) {
  for(const league of ['ufc','nfl','cfb','nba']){
    for(const row of fan[league]) add(league,'average_fan',row.protectedFinal?'final':'grade'+row.grade,row)
    if(league!=='nba') for(let i=0;i<MILLIONAIRE_FUTURE_EDITORIAL_RUN_COUNT;i++){
      const run=futureMillionaireErrata(millionaireFutureEditorialDailyRun(league,i),league,i,MILLIONAIRE_FUTURE_EDITORIAL_RELEASE_DAY,true)
      run.forEach((row,k)=>add(league,'millionaire','q'+(k+1),row))
    }
  }
  nbaMoney.forEach((level,k)=>level.forEach(row=>add('nba','millionaire','q'+(k+1),row)))
  for(const row of [...bar,...nbaBar]) add(row.league,'bar_trivia',row.round==='last-call'?'lastCall':row.round,row,row.id,deadBar.has(row.id))
  const nba={main:NBA_SPORTS_FEUD_MAIN,fast:NBA_SPORTS_FEUD_FAST}
  const ufc={}
  for(const lane of ['MAIN','FAST']){
    ufc[lane.toLowerCase()]=[...gate['UFC_V2_NEW_'+lane+'_DRAFTS'],...retained['UFC_SPORTS_FEUD_V2_RETAINED_'+lane+'_DRAFT']]
      .filter(q=>gate['UFC_V2_APPROVED_'+lane+'_IDS'].has(q.id))
  }
  for(const [league,pack] of Object.entries({nfl,cfb,ufc,nba})) for(const lane of ['main','fast']) for(const row of pack[lane]){
    const id=league==='nba'?'nba-feud-'+row.id:row.id
    add(league,'sports_feud',lane,row,id,deadFeud.has(id))
  }
  for(const [scope,people] of Object.entries({ufc:ufcWhoAmIAuthoredIdentities,nba:nbaWhoAmIAuthoredIdentities,football:footballWhoAmIAuthoredIdentities})){
    for(const person of people) for(const script of Object.values(person.scripts)) for(const [i,clue] of script.clues.entries()){
      add(person.league?.toLowerCase()??scope,'who_am_i','clue'+(i+1),{...clue,subject:person.subjectId,script:script.id,sources:person.sources})
    }
  }
  for(const [league,rows] of Object.entries({ufc:approvedWavelengthCatalog,nba:nbaWavelengthClues,nfl:footballWavelengthPlayableClues,cfb:footballWavelengthPlayableClues}))
    for(const row of rows) add(league,'wavelength','cluePool',row)
  for(const row of footballFindLeaderMetricDefinitions) add(footballFindLeaderLeagueForDomain(row.domainId),'find_leader','definition',row)
  for(const row of findLeaderQuestions) add('ufc','find_leader','definition',row)
  for(const row of NBA_FIND_LEADER_DEFINITIONS) add('nba','find_leader','definition',row)
  for(const row of UFC_HIGHER_LOWER_FIGHTERS) add('ufc','higher_lower','statistics',row)
  for(const row of nbaFindLeaderSubjects) add('nba','higher_lower','statistics',row)
  for(const row of footballFactualRecords){
    const league=getFootballSubject(row.subjectId)?.league.toLowerCase()
    add(league,'higher_lower','statistics',row,row.subjectId)
  }
  for(const row of footballHitTheNumberSubjects) add(row.league.toLowerCase(),'hit_the_number','pool',row)
  for(const row of hitTheNumberStatRows) add('ufc','hit_the_number','pool',row,row.fighterId)
  for(const row of nbaHitSubjects) add('nba','hit_the_number','pool',row)
  for(const row of rankedPlayFighters) add('ufc','blind_resume','career',row)
  for(const row of footballBlindResumeMatchups) add(row.league?.toLowerCase()??'football','blind_resume','matchup',row)
}
