import {CUP_QUARTERFINALS,cupBracketOptions,type CupBracketPicks,type CupBracketSlot} from "../src/features/nba/nbaCup2026";
import {CUP_GAMES} from "../src/features/nba/nbaCupTracker";
import type {NbaCupScoreEvent} from "./nbaCupScoreboard";

/**
 * The NBA's current-season schedule CDN publishes official game status and score.
 * Match by EXACT 2026 Cup fixture identity, never merely by game date.
 */
const cupFixtures=new Set(CUP_GAMES.map(game=>game.id));
export const NBA_SCHEDULE_CDN=[
  "https://cdn.nba.com/static/json/staticData/scheduleLeagueV2_1.json",
  "https://cdn.nba.com/static/json/staticData/scheduleLeagueV2.json",
] as const;

type ScheduleGame={
  gameCode?:string;
  gameStatus?:number;
  gameStatusText?:string;
  awayTeam?:{teamTricode?:string;score?:number|string};
  homeTeam?:{teamTricode?:string;score?:number|string};
};
type SchedulePayload={
  leagueSchedule?:{
    seasonYear?:string|number;
    gameDates?:Array<{games?:ScheduleGame[]}>;
  };
};
function finalScore(raw:unknown):number|null{
  if(typeof raw!=="number"&&(typeof raw!=="string"||!/^\d+$/.test(raw)))return null;
  const value=Number(raw);
  return Number.isInteger(value)&&value>=0&&value<400?value:null;
}
export function parseOfficialNbaCupSchedule(payload:unknown):NbaCupScoreEvent[]{
  const schedule=payload as SchedulePayload|null;
  const year=String(schedule?.leagueSchedule?.seasonYear??"");
  if(year!=="2026"&&year!=="2026-27"&&year!=="2026-2027"||!Array.isArray(schedule?.leagueSchedule?.gameDates)){
    throw new Error("NBA schedule does not represent the 2026 season.");
  }
  const matches:NbaCupScoreEvent[]=[];
  const seen=new Set<string>();
  for(const date of schedule.leagueSchedule.gameDates){
    for(const game of date.games??[]){
      const code=game.gameCode??"";
      const dateCode=code.match(/^(\d{4})(\d{2})(\d{2})\//);
      if(!dateCode)continue;
      const day=dateCode[1]+"-"+dateCode[2]+"-"+dateCode[3];
      const away=game.awayTeam?.teamTricode;
      const home=game.homeTeam?.teamTricode;
      if(!away||!home)continue;
      const id=day+"|"+away+"|"+home;
      if(!cupFixtures.has(id)||seen.has(id))continue;
      seen.add(id);
      const awayScore=finalScore(game.awayTeam?.score);
      const homeScore=finalScore(game.homeTeam?.score);
      const withScores=awayScore!==null&&homeScore!==null;
      const status=game.gameStatus===3&&withScores?"final"
        :game.gameStatus===2&&withScores?"live":"scheduled";
      matches.push({
        id,home,away,status,
        homeScore:status==="scheduled"?null:homeScore,
        awayScore:status==="scheduled"?null:awayScore,
        detail:typeof game.gameStatusText==="string"?game.gameStatusText.slice(0,60):"",
      });
    }
  }
  // Empty results usually indicate a stale CDN season or a malformed payload.
  if(matches.length<10)throw new Error("NBA schedule missing Cup fixtures.");
  return matches;
}

/** Match only the four published quarterfinals, then actual advancing teams
 * on the NBA's designated semifinal/championship dates. Never use predicted teams. */
function readKnockout(payload:unknown){
  const results:CupBracketPicks={};
  let finalScoreByTeam:Record<string,number>|undefined;
  const schedule=payload as SchedulePayload|null;
  const year=String(schedule?.leagueSchedule?.seasonYear??"");
  if(!["2026","2026-27","2026-2027"].includes(year)||!Array.isArray(schedule?.leagueSchedule?.gameDates))return {results,finalScoreByTeam};
  const games=schedule.leagueSchedule.gameDates.flatMap(day=>day.games??[]);
  const settle=(slot:CupBracketSlot,dates:string[],teams:string[],home?:string)=>{
    if(teams.length!==2)return;
    const matched=games.filter(game=>{
      const away=game.awayTeam?.teamTricode??"",host=game.homeTeam?.teamTricode??"";
      return dates.some(date=>game.gameCode===date+"/"+away+host)&&away!==host&&teams.includes(away)&&teams.includes(host)&&(!home||host===home);
    });
    if(matched.length!==1)return;
    const game=matched[0],a=finalScore(game.awayTeam?.score),h=finalScore(game.homeTeam?.score);
    if(game.gameStatus===3&&a!==null&&h!==null&&a!==h){
      const away=game.awayTeam!.teamTricode!,host=game.homeTeam!.teamTricode!;
      results[slot]=a>h?away:host;
      if(slot==="F")finalScoreByTeam={[away]:a,[host]:h};
    }
  };
  for(const q of CUP_QUARTERFINALS)settle(q.id,[q.id==="E2"||q.id==="W1"?"20261204":"20261205"],[q.away,q.home],q.home);
  for(const slot of ["ES","WS"] as const)settle(slot,["20261208","20261209"],cupBracketOptions(slot,results));
  settle("F",["20261211"],cupBracketOptions("F",results));
  return {results,finalScoreByTeam};
}
export function parseOfficialNbaCupKnockout(payload:unknown):CupBracketPicks{
  return readKnockout(payload).results;
}
export async function fetchOfficialNbaCupData(){
  // Both public CDN variants are equivalent for the current NBA season.
  // Probe them together so one stalled provider cannot delay the Picks page.
  return Promise.any(NBA_SCHEDULE_CDN.map(async url=>{
    const response=await fetch(url,{
      headers:{Accept:"application/json","User-Agent":"OctagonHQ/1.0"},
      signal:AbortSignal.timeout(6500),
    });
    if(!response.ok)throw new Error("Official NBA CDN returned "+response.status);
    const payload=await response.json();
    const knockout=readKnockout(payload);
    return {events:parseOfficialNbaCupSchedule(payload),knockoutResults:knockout.results,finalScoreByTeam:knockout.finalScoreByTeam};
  }));
}

export async function fetchOfficialNbaCupScores():Promise<NbaCupScoreEvent[]>{return (await fetchOfficialNbaCupData()).events;}
