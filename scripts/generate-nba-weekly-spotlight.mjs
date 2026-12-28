#!/usr/bin/env node
/**
 * Automated NBA weekly package. Fails closed: never emits a player card without
 * ESPN box-score aggregates and a matching direct highlight from an official
 * NBA YouTube channel. Last verified package remains active on failure.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const ESPN = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba";
// @NBA is the sole permitted publisher for player spotlight videos.
const NBA_CHANNEL_ID = "UCWJ2lWNubArHWmf3FIHbfcQ";
const OFFICIAL_CHANNELS = [NBA_CHANNEL_ID];
const MS_DAY = 86_400_000;
const round = x => (Math.round(x * 10) / 10).toFixed(1);
const dateText = d => d.toISOString().slice(0, 10);
const ymd = d => dateText(d).replaceAll("-", "");

export function finishedWeek(now = new Date()) {
  // The Monday 8 AM CT release includes the seven completed Monday–Sunday dates.
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit", weekday: "short",
  }).formatToParts(now);
  const get = k => parts.find(x => x.type === k)?.value;
  const local = new Date(Date.UTC(+get("year"), +get("month") - 1, +get("day"), 12));
  const weekday = local.getUTCDay(); // Monday=1; previous Sunday was yesterday
  const daysToPriorSunday = weekday === 0 ? 7 : weekday;
  const end = new Date(local.getTime() - daysToPriorSunday * MS_DAY);
  const start = new Date(end.getTime() - 6 * MS_DAY);
  return { start, end, weekStart: dateText(start), weekEnd: dateText(end) };
}

export async function retrieveJson(url, get = fetch, wait = ms => new Promise(resolve => setTimeout(resolve,ms))) {
  for (let attempt=0; ; attempt++) {
    try { return await readJsonOnce(url,get); }
    catch (err) {
      if (attempt>=2 || !(err.retryable || ["AbortError","TimeoutError","TypeError","SyntaxError"].includes(err.name))) throw err;
      await wait(1000 * 2 ** attempt);
    }
  }
}
async function readJsonOnce(url, get) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 14_000);
  try {
    const response = await get(url, { signal: controller.signal, headers: { "User-Agent": "OctagonHQ/1.0 NBA weekly editorial" } });
    if (!response.ok) throw Object.assign(Error(`source returned HTTP ${response.status}: ${url}`),
      {retryable:response.status===408||response.status===429||response.status>=500});
    return await response.json();
  } finally { clearTimeout(timer); }
}
/** ESPN stopped accepting scoreboard date ranges in September 2026.
 * Fetch each Central media-week date independently and deduplicate event IDs.
 * A failed date must abort the week rather than produce inaccurate winners. */
export async function fetchWeeklyScoreboard(start, end, getJson = retrieveJson) {
  const span = (end.getTime() - start.getTime()) / MS_DAY;
  if (!Number.isInteger(span) || span !== 6
      || !Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()))
    throw Error("NBA scoreboard expects exactly seven complete UTC calendar dates");
  const unique = new Map();
  for (let offset = 0; offset <= 6; offset++) {
    const day = new Date(start.getTime() + offset * MS_DAY);
    const dayText = ymd(day);
    const scoreboard = await getJson(`${ESPN}/scoreboard?dates=${dayText}&limit=100`);
    if (!Array.isArray(scoreboard?.events))
      throw Error(`NBA scoreboard missing events for ${dayText}`);
    for (const event of scoreboard.events) {
      if (!event?.id) throw Error(`NBA scoreboard event missing ID for ${dayText}`);
      unique.set(String(event.id), event);
    }
  }
  return [...unique.values()];
}

async function retrieveText(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 14_000);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw Error(`video feed returned HTTP ${response.status}`);
    return await response.text();
  } finally { clearTimeout(timer); }
}

function numerical(value) { const v=Number(value); return Number.isFinite(v)?v:NaN; }
function esc(s) { return String(s??"").replaceAll("&amp;","&").replaceAll("&#39;","'").replaceAll("&quot;",'"').replaceAll("&lt;","<").replaceAll("&gt;",">"); }
function normal(s) { return String(s??"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g," ").trim(); }

export function extractYoutubeVideos(xml, channel) {
  const result=[];
  for (const match of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const body=match[1];
    const video=body.match(/<yt:videoId>([\w-]{11})<\/yt:videoId>/)?.[1];
    const title=body.match(/<title>([\s\S]*?)<\/title>/)?.[1];
    const published=body.match(/<published>([^<]+)<\/published>/)?.[1];
    if (video && title && published && Number.isFinite(Date.parse(published)))
      result.push({id:video,title:esc(title),published,channel});
  }
  return result;
}
export function findMatchingHighlight(playerName, videos, lastSunday) {
  const names=normal(playerName).split(" ").filter(Boolean);
  while (["jr","sr","ii","iii","iv"].includes(names.at(-1))) names.pop();
  if (names.length<2) return null;
  const first=names[0], last=names.at(-1);
  // Last week's Sunday games finish early Monday UTC. Stop before Monday's
  // new slate so the video cannot accidentally showcase next week's game.
  const end=Date.parse(lastSunday+"T00:00:00Z")+MS_DAY+16*3_600_000;
  const start=Date.parse(lastSunday+"T00:00:00Z")-6*MS_DAY;
  return videos.filter(v=>{
    if (v.channel !== NBA_CHANNEL_ID) return false;
    const title=normal(v.title);
    const words=title.split(" ");
    const date=v.verifiedGameDate ? Date.parse(v.verifiedGameDate+"T12:00:00Z") : Date.parse(v.published);
    const duration=Number(v.durationSeconds);
    return date>=start && date<=end
      && words.includes(first) && words.includes(last)
      && !/full game|extended|press conference|postgame|post-game|interview|reaction/i.test(v.title)
      && (!Number.isFinite(duration) || duration===0 || (duration>=25 && duration<=480))
      && /highlights?|best plays|top plays|best moments|\b\d{1,3} (?:points?|pts)\b|performance/i.test(v.title);
  }).sort((a,b)=>{
    const short=v=>Number.isFinite(Number(v.durationSeconds)) && Number(v.durationSeconds)>0
      ? Number(v.durationSeconds)<=300 ? 2 : 1
      : /top plays|best plays|\b\d{1,3} (?:points?|pts)\b/i.test(v.title) ? 1 : 0;
    return short(b)-short(a) || Date.parse(b.published)-Date.parse(a.published);
  })[0]??null;
}

function readPlayerBoxscore(raw, result, eventId) {
  for (const group of raw?.boxscore?.players ?? []) {
    const teamId = String(group?.team?.abbreviation ?? "").toUpperCase();
    for (const block of group.statistics ?? []) {
      const names = block.names ?? block.labels ?? [];
      const stat = (row, keys) => {
        const i=names.findIndex(n=>keys.includes(normal(n).replaceAll(" ","")));
        return i<0?NaN:numerical(row.stats?.[i]);
      };
      const fg=(row)=>{
        const i=names.findIndex(n=>["fg","fieldgoals","fieldgoalsmadefieldgoalsattempted"].includes(normal(n).replaceAll(" ","")));
        const pair=String(row.stats?.[i]??"").split("-").map(Number);
        return i>=0&&pair.length===2&&Number.isFinite(pair[0])&&Number.isFinite(pair[1])
          ? pair : [0,0];
      };
      for (const row of block.athletes??[]) {
        if (row.didNotPlay || row.athlete?.didNotPlay || row.stats?.length !== names.length) continue;
        const athlete=row.athlete ?? {};
        const id=String(athlete.id ?? "");
        const pts=stat(row,["pts","points"]),reb=stat(row,["reb","rebounds"]),ast=stat(row,["ast","assists"]);
        if (!id || !athlete.displayName || ![pts,reb,ast].every(Number.isFinite)) continue;
        const [made,attempts]=fg(row);
        const steals=stat(row,["stl","steals"]),blocks=stat(row,["blk","blocks"]);
        if (![made,attempts,steals,blocks].every(Number.isFinite) || attempts<=0) continue;
        const old=result.get(id)??{id,name:athlete.displayName,team:group?.team?.displayName??"",teamId,
          position:athlete.position?.abbreviation??"",headshotUrl:athlete.headshot?.href??`https://a.espncdn.com/i/headshots/nba/players/full/${id}.png`,
          games:new Set(),points:0,rebounds:0,assists:0,made:0,attempts:0,steals:0,blocks:0};
        if (old.games.has(eventId)) continue;
        old.games.add(eventId); old.points+=pts;old.rebounds+=reb;old.assists+=ast;old.made+=made;old.attempts+=attempts;old.steals+=steals;old.blocks+=blocks;
        result.set(id,old);
      }
    }
  }
}
export function collectTeamGames(events) {
  const teams=new Map(), finals=[];
  for (const event of events) {
    const contest=event.competitions?.[0];
    if (!event.status?.type?.completed || !contest || contest.competitors?.length!==2) continue;
    const [a,b]=contest.competitors;
    if (![a,b].every(x=>x.team?.id&&Number.isFinite(numerical(x.score)))) continue;
    finals.push(event);
    for (const [self,other] of [[a,b],[b,a]]) {
      const id=String(self.team.id);
      const row=teams.get(id)??{id,name:self.team.displayName,abbreviation:self.team.abbreviation,
        logoUrl:self.team.logo??`https://a.espncdn.com/i/teamlogos/nba/500/${String(self.team.abbreviation).toLowerCase()}.png`,
        wins:0,losses:0,for:0,against:0,games:new Set(),opponents:[]};
      if (row.games.has(event.id)) continue;
      const pts=numerical(self.score),opp=numerical(other.score);
      row.games.add(event.id); row.opponents.push(String(other.team.id));
      row.wins+=pts>opp?1:0;row.losses+=pts<opp?1:0;row.for+=pts;row.against+=opp;
      teams.set(id,row);
    }
  }
  return { teams, finals };
}
// Approved editorial model: 40% production, 20% efficiency, 20% winning,
// 20% defense. Position normalization values guard assists / big rebounds
// without arbitrarily rewarding whichever player scored the most points.
const clamp01 = n => Math.max(0, Math.min(1, n));
export function playerEditorialScore(p, teams) {
  const games=p.games.size;
  if (!games || !p.attempts) return 0;
  const team=[...teams.values()].find(t=>t.abbreviation===p.teamId);
  const role=String(p.position).toUpperCase();
  const weights=role==="C" || role==="PF" ? [.5,.15,.35]
    : role==="PG" || role==="SG" || role==="G" ? [.58,.3,.12] : [.63,.17,.2];
  const production=100*(weights[0]*clamp01(p.points/games/35)
    +weights[1]*clamp01(p.assists/games/10)
    +weights[2]*clamp01(p.rebounds/games/12));
  const efficiency=100*clamp01((p.made/p.attempts-.35)/.25)
    *clamp01(p.attempts/games/12);
  const winning=100*(team ? team.wins/Math.max(1,team.games.size) : 0);
  const defense=100*(role==="C"||role==="PF"
    ? .35*clamp01(p.steals/games/2.5)+.65*clamp01(p.blocks/games/2.5)
    : .65*clamp01(p.steals/games/2.5)+.35*clamp01(p.blocks/games/2.5));
  return .4*production+.2*efficiency+.2*winning+.2*defense;
}

// Team award: wins are most important, then margin, points allowed, opponent
// strength. For teams with only one observed opponent game, opposition quality
// is neutral rather than falsely treating the opponent as a weak/strong team.
export function teamEditorialScore(t, teams) {
  const games=t.games.size;
  if (!games) return 0;
  const winRate=t.wins/games;
  const margin=(t.for-t.against)/games;
  const allowed=t.against/games;
  const opponentRates=t.opponents.map(id=>teams.get(id)).filter(Boolean)
    .map(opp=>opp.games.size>=2 ? opp.wins/opp.games.size : .5);
  const opponentStrength=opponentRates.length
    ? opponentRates.reduce((sum,n)=>sum+n,0)/opponentRates.length : .5;
  return 45*winRate+25*clamp01((margin+10)/40)
    +15*clamp01((125-allowed)/40)+15*opponentStrength;
}
/** Aggregate verified NBA final boxscores, weighted by actual field-goal attempts. */
export function teamShootingFromBoxscores(boxscores, team) {
  let made=0, attempts=0, threes=0, threeAttempts=0;
  for (const gameId of team.games) {
    const summary=boxscores.get(String(gameId));
    if (!summary?.boxscore?.players?.length) throw Error(`Missing NBA shooting boxscore for ${gameId}`);
    let gameAttempts=0, gameThreeAttempts=0;
    for (const group of summary.boxscore.players) {
      if (String(group?.team?.abbreviation??"").toUpperCase()!==String(team.abbreviation).toUpperCase()) continue;
      for (const block of group.statistics??[]) {
        const names=(block.names??block.labels??[]).map(n=>normal(n).replaceAll(" ",""));
        const fgIndex=names.findIndex(n=>["fieldgoalsmadefieldgoalsattempted","fieldgoals","fg"].includes(n));
        const thIndex=names.findIndex(n=>["threepointfieldgoalsmadethreepointfieldgoalsattempted","threepointfieldgoals","3pt","3p"].includes(n));
        if (fgIndex<0 || thIndex<0) continue;
        for (const row of block.athletes??[]) {
          if (row.didNotPlay||row.athlete?.didNotPlay||!Array.isArray(row.stats)) continue;
          const pair=(index)=>String(row.stats[index]??"").split("-").map(Number);
          const fg=pair(fgIndex), three=pair(thIndex);
          if(fg.length!==2||three.length!==2||![...fg,...three].every(Number.isFinite)
            || fg[0]>fg[1]||three[0]>three[1]) throw Error(`Invalid NBA shooting line ${gameId}`);
          made+=fg[0];attempts+=fg[1];threes+=three[0];threeAttempts+=three[1];
          gameAttempts+=fg[1];gameThreeAttempts+=three[1];
        }
      }
    }
    if (!gameAttempts || !gameThreeAttempts) throw Error(`No verified NBA team shooting lines for ${gameId}`);
  }
  return {fgPct:round(100*made/attempts),threePct:round(100*threes/threeAttempts)};
}

// Sports Reference labels NBA seasons by the ending year: 2026–27 => /2027.html.
const BASKETBALL_REFERENCE_TEAM_CODES = new Set([
  "ATL","BOS","BRK","CHI","CHO","CLE","DAL","DEN","DET","GSW","HOU",
  "IND","LAC","LAL","MEM","MIA","MIL","MIN","NOP","NYK","OKC","ORL",
  "PHI","PHO","POR","SAC","SAS","TOR","UTA","WAS"
]);
const ESPN_TO_BASKETBALL_REFERENCE = {
  BKN:"BRK", BRK:"BRK", BK:"BRK",
  CHA:"CHO", CHO:"CHO",
  GS:"GSW", GSW:"GSW",
  NO:"NOP", NOP:"NOP",
  NY:"NYK", NYK:"NYK",
  PHX:"PHO", PHO:"PHO",
  SA:"SAS", SAS:"SAS",
  UTAH:"UTA", UTA:"UTA",
  WSH:"WAS", WAS:"WAS"
};
export function basketballReferenceTeamSeasonUrl(abbreviation, weekEnd) {
  const source=String(abbreviation??"").trim().toUpperCase();
  const code=ESPN_TO_BASKETBALL_REFERENCE[source]??source;
  if(!BASKETBALL_REFERENCE_TEAM_CODES.has(code)) {
    throw Error("Unsupported NBA team abbreviation for Basketball Reference: "+source);
  }
  if(!/^20\d{2}-\d{2}-\d{2}$/.test(weekEnd)) throw Error("Invalid NBA weekly end date");
  const parsed=new Date(weekEnd+"T12:00:00Z");
  if(!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0,10)!==weekEnd) throw Error("Invalid NBA weekly end date");
  const seasonEnd=parsed.getUTCFullYear()+(parsed.getUTCMonth()>=7 ? 1 : 0);
  return `https://www.basketball-reference.com/teams/${code}/${seasonEnd}.html`;
}


// Confirmed Basketball Reference IDs are always direct player-profile links.
// Otherwise use Basketball Reference's own player search rather than guessing
// an ID that can resolve to a different player or lead to a 404.
const BASKETBALL_REFERENCE_VERIFIED_PLAYER_IDS = {
  "4431678": "m/maxeyty01"
};
export function basketballReferencePlayerUrl(espnId, playerName) {
  const direct=BASKETBALL_REFERENCE_VERIFIED_PLAYER_IDS[String(espnId??"")];
  if(direct) return `https://www.basketball-reference.com/players/${direct}.html`;
  if(!String(playerName??"").trim()) throw Error("Missing player name for Basketball Reference");
  return `https://www.basketball-reference.com/search/search.fcgi?search=${encodeURIComponent(String(playerName).trim())}`;
}

export function selectWeek({events, boxscores, videos, weekStart, weekEnd, publishedAt, previous=null}) {
  const {teams,finals}=collectTeamGames(events);
  // Two or more final appearances required to establish a genuine weekly sample.
  if (finals.length<8) throw Error("Fewer than eight verified final NBA games");
  const players=new Map();
  for (const game of finals) {
    const summary=boxscores.get(String(game.id));
    if (!summary?.boxscore?.players?.length) throw Error(`Missing complete boxscore for ${game.id}`);
    readPlayerBoxscore(summary,players,String(game.id));
  }
  const candidateTeams=[...teams.values()].filter(t=>t.games.size>=2)
    .sort((a,b)=> (teamEditorialScore(b,teams)-(previous?.team?.teamId===b.abbreviation?7:0))
      -(teamEditorialScore(a,teams)-(previous?.team?.teamId===a.abbreviation?7:0))
      || b.wins-a.wins || a.name.localeCompare(b.name));
  if (!candidateTeams.length) throw Error("No team with two completed games");
  const playerCandidates=[...players.values()].filter(p=>p.games.size>=2&&p.points/p.games.size>=16&&p.attempts/p.games.size>=9)
    .sort((a,b)=> (playerEditorialScore(b,teams)-(previous?.player?.name===b.name?7:0))
      -(playerEditorialScore(a,teams)-(previous?.player?.name===a.name?7:0))
      || a.name.localeCompare(b.name));
  const selected=playerCandidates.map(player=>({
    player, video:findMatchingHighlight(player.name,videos,weekEnd),
  })).find(x=>x.video);
  if (!selected) throw Error("No eligible weekly player has a verified matching NBA YouTube highlight");
  const p=selected.player,g=p.games.size,t=candidateTeams[0],tg=t.games.size;
  const shooting=teamShootingFromBoxscores(boxscores,t);
  const fg=p.attempts>0?round(p.made/p.attempts*100):"—";
  const winner={
    weekStart,weekEnd,publishedAt,
    player:{
      name:p.name,team:p.team,teamId:p.teamId,position:p.position||"NBA",gamesPlayed:g,
      headshotUrl:p.headshotUrl,profileUrl:basketballReferencePlayerUrl(p.id,p.name),
      highlightUrl:`https://www.youtube.com/watch?v=${selected.video.id}`,
      highlightSourceChannelId: selected.video.channel,
      channelUrl: "https://www.youtube.com/@NBA",
      stats:[{label:"PPG",value:round(p.points/g)},{label:"APG",value:round(p.assists/g)},
        {label:"RPG",value:round(p.rebounds/g)},{label:"FG%",value:fg}],
    },
    team:{
      name:t.name,teamId:t.abbreviation,logoUrl:t.logoUrl,
      profileUrl:basketballReferenceTeamSeasonUrl(t.abbreviation, weekEnd),
      record:`${t.wins}-${t.losses}`,
      ppg:round(t.for/tg),oppPpg:round(t.against/tg),
      netMargin:(t.for>=t.against?"+":"")+round((t.for-t.against)/tg),
      ...shooting,
    },
  };
  return winner;
}


/** ESPN's conference standings are the authority for official season W–L and seed.
 * Never infer a seed from win percentage: NBA tiebreakers make that incorrect. */
export function verifiedConferenceStanding(payload, teamAbbreviation) {
  const target=String(teamAbbreviation??"").toUpperCase();
  const conferences=Array.isArray(payload?.children) ? payload.children : [];
  for(const group of conferences) {
    const name=String(group?.name??group?.abbreviation??"").toLowerCase();
    const conference=/east/.test(name)?"EAST":/west/.test(name)?"WEST":null;
    if(!conference) continue;
    for(const entry of group?.standings?.entries??[]) {
      if(String(entry?.team?.abbreviation??"").toUpperCase()!==target) continue;
      const stats=entry.stats??[];
      const value=(key)=>{
        const item=stats.find(x=>String(x?.name??"").toLowerCase()===key.toLowerCase());
        return item?.value??item?.displayValue;
      };
      const wins=Number(value("wins")),losses=Number(value("losses"));
      const seed=Number(value("playoffSeed")??value("conferenceRank"));
      if(!Number.isInteger(wins)||wins<0||!Number.isInteger(losses)||losses<0
        ||!Number.isInteger(seed)||seed<1||seed>15) {
        throw Error("Incomplete official NBA conference standing for "+target);
      }
      return {seasonRecord:`${wins}-${losses}`,conference,conferenceSeed:seed};
    }
  }
  throw Error("No verified ESPN conference standing for "+target);
}
export function addVerifiedStandings(snapshot, standings, timestamp=new Date().toISOString()) {
  const team=verifiedConferenceStanding(standings,snapshot.team.teamId);
  const playerId=snapshot.player.teamId || (standings?.children??[])
    .flatMap(group=>group?.standings?.entries??[])
    .find(entry=>entry.team?.displayName===snapshot.player.team)?.team?.abbreviation;
  if(!playerId || !/^[A-Z]{2,3}$/.test(playerId)
    || !(standings?.children??[]).some(group=>(group?.standings?.entries??[])
      .some(entry=>entry.team?.abbreviation===playerId))) {
    throw Error("NBA Player Spotlight team identity could not be verified");
  }
  if(!Number.isFinite(Date.parse(timestamp))) throw Error("Invalid standings timestamp");
  return {
    ...snapshot, player:{...snapshot.player,teamId:playerId},
    team:{...snapshot.team,...team,standingsAsOf:timestamp},
  };
}

const VIDEO_CACHE_FILE = path.resolve(".nba-weekly-video-cache.json");

/** Keep an accumulated feed across days: YouTube RSS exposes only the latest
 * 15 uploads, far too few to recover an entire NBA week on Tuesday. */
export function mergeOfficialVideos(...collections) {
  const byId = new Map();
  const earliest = Date.now() - 21 * MS_DAY;
  for (const entries of collections) {
    for (const entry of Array.isArray(entries) ? entries : []) {
      if (!OFFICIAL_CHANNELS.includes(entry?.channel)
        || !/^[\w-]{11}$/.test(entry?.id ?? "")
        || typeof entry.title !== "string" || !entry.title.trim()
        || !Number.isFinite(Date.parse(entry?.published ?? ""))
        || Date.parse(entry.published) < earliest
        || Date.parse(entry.published) > Date.now() + MS_DAY) continue;
      const earlier=byId.get(entry.id);
      byId.set(entry.id,{...earlier,...entry,durationSeconds:entry.durationSeconds??earlier?.durationSeconds});
    }
  }
  return [...byId.values()].sort((a,b) => Date.parse(b.published) - Date.parse(a.published));
}

async function youtubeApiVideos(channel, key) {
  const videos=[];
  let pageToken="";
  const after = new Date(Date.now() - 15 * MS_DAY).toISOString();
  const before = new Date(Date.now() + MS_DAY).toISOString();
  for (let page=0; page<4; page++) {
    const url = new URL("https://www.googleapis.com/youtube/v3/search");
    url.searchParams.set("part","snippet");
    url.searchParams.set("channelId",channel);
    url.searchParams.set("maxResults","50");
    url.searchParams.set("order","date");
    url.searchParams.set("type","video");
    url.searchParams.set("publishedAfter",after);
    url.searchParams.set("publishedBefore",before);
    url.searchParams.set("key",key);
    if (pageToken) url.searchParams.set("pageToken",pageToken);
    // Never include a source URL with a secret API key in errors or logs.
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(),14_000);
    let payload;
    try {
      const response=await fetch(url,{signal:controller.signal});
      if(!response.ok) throw Error("YouTube Data API error " + response.status);
      payload=await response.json();
    } finally { clearTimeout(timer); }
    for(const item of payload.items ?? []) {
      const id=item.id?.videoId, snippet=item.snippet;
      if(snippet?.channelId===channel && /^[\w-]{11}$/.test(id??""))
        videos.push({id,channel,title:snippet.title,published:snippet.publishedAt});
    }
    pageToken=payload.nextPageToken ?? "";
    if(!pageToken) break;
  }
  // Optional verified video durations let the editor favor ~1–5 minute
  // highlights; clips >8 minutes are not suitable for these compact cards.
  for(let offset=0;offset<videos.length;offset+=50) {
    const ids=videos.slice(offset,offset+50).map(v=>v.id);
    const url=new URL("https://www.googleapis.com/youtube/v3/videos");
    url.searchParams.set("part","contentDetails");
    url.searchParams.set("id",ids.join(","));
    url.searchParams.set("key",key);
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),14_000);
    try {
      const response=await fetch(url,{signal:controller.signal});
      if(!response.ok) throw Error("YouTube duration API error " + response.status);
      const data=await response.json();
      const durations=new Map((data.items??[]).map(item=>{
        const match=String(item.contentDetails?.duration??"").match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
        return [item.id,match ? (+match[1]||0)*3600+(+match[2]||0)*60+(+match[3]||0) : null];
      }));
      for(const v of videos.slice(offset,offset+50)) {
        const duration=durations.get(v.id);
        if(duration != null) v.durationSeconds=duration;
      }
    } finally { clearTimeout(timer); }
  }
  return videos;
}

/** Public @NBA channel archive fallback. No YouTube API key or video downloads.
 * Flat channel candidates are NEVER trusted for publication: metadata for every
 * selected video must independently confirm the NBA's exact channel ID and
 * the precise week, clip title and duration. */
const execFileAsync = promisify(execFile);
const NBA_ARCHIVE_URL = "https://www.youtube.com/@NBA/videos";
const ARCHIVE_LIMIT = 650;
const VIDEO_LOOKUP_LIMIT = 90;

export function archiveCandidates(entries, playerNames, limit = VIDEO_LOOKUP_LIMIT) {
  const pairs=playerNames.slice(0,55).map(name=>{
    const words=normal(name).split(" ").filter(Boolean);
    while (["jr","sr","ii","iii","iv"].includes(words.at(-1))) words.pop();
    return {first:words[0],last:words.at(-1)};
  }).filter(x=>x.first&&x.last&&x.first!==x.last);
  const seen=new Set(), selected=[];
  for (const entry of entries??[]) {
    const id=entry?.id;
    if (!/^[\w-]{11}$/.test(id??"") || seen.has(id)) continue;
    const title=String(entry.title??""), words=normal(title).split(" ");
    if (/full game|extended|interview|press conference|postgame/i.test(title)
      || !/highlights?|best plays|top plays|best moments|\b\d{1,3} (?:points?|pts)\b|performance/i.test(title)
      || !pairs.some(p=>words.includes(p.first)&&words.includes(p.last))) continue;
    seen.add(id); selected.push("https://www.youtube.com/watch?v="+id);
    if (selected.length>=limit) break;
  }
  return selected;
}

/** Only accept fully dated player clips from the exact @NBA channel video
 * listing. YouTube blocks individual video metadata from CI IPs, but its own
 * public channel listing verifies publisher, exact game date in title and
 * clip duration without a third-party uploader or guessed upload date. */
export function verifiedArchiveVideo(raw, playlistChannelId, weekStart, weekEnd) {
  if (playlistChannelId!==NBA_CHANNEL_ID
    || (raw?.channel_id && raw.channel_id!==NBA_CHANNEL_ID)
    || !/^[\w-]{11}$/.test(raw?.id??"")
    || typeof raw.title!=="string" || !raw.title.trim()) return null;
  const duration=Number(raw.duration);
  if (!Number.isFinite(duration) || duration<25 || duration>480) return null;
  const match=raw.title.match(/\b(October|November|December|January|February|March|April|May|June|July|August|September)\s+(\d{1,2}),\s+(20\d{2})\b/i);
  if (!match) return null;
  const months=["january","february","march","april","may","june","july","august","september","october","november","december"];
  const month=months.indexOf(match[1].toLowerCase());
  const game=new Date(Date.UTC(+match[3],month,+match[2],12));
  const gameDate=dateText(game);
  if (game.getUTCMonth()!==month || game.getUTCDate()!==+match[2]
    || gameDate<weekStart || gameDate>weekEnd) return null;
  // The flat channel tab's relative upload time is approximate. The title's
  // explicit *game date*, not approximate upload time, determines eligibility.
  const observed=Number(raw.timestamp);
  const published=Number.isFinite(observed)&&observed>0
    ? new Date(observed*1000).toISOString() : game.toISOString();
  return {id:raw.id,title:raw.title,published,
    verifiedGameDate:gameDate,channel:NBA_CHANNEL_ID,durationSeconds:duration};
}

export async function recoverOfficialArchiveVideos(playerNames, weekStart, weekEnd) {
  const {stdout:listing}=await execFileAsync("yt-dlp",
    ["--flat-playlist","--dump-single-json","--playlist-end",String(ARCHIVE_LIMIT),
      "--extractor-args","youtubetab:approximate_date",
      "--no-warnings","--force-ipv4",NBA_ARCHIVE_URL],
    {timeout:180_000,maxBuffer:30*1024*1024});
  const playlist=JSON.parse(listing);
  if (playlist.channel_id!==NBA_CHANNEL_ID ||
    !Array.isArray(playlist.entries) || !playlist.entries.length)
    throw Error("Official NBA channel archive identity or video list not verified");
  const candidates=new Set(archiveCandidates(playlist.entries,playerNames));
  const verified=playlist.entries.filter(entry=>candidates.has("https://www.youtube.com/watch?v="+entry.id))
    .map(entry=>verifiedArchiveVideo(entry,playlist.channel_id,weekStart,weekEnd)).filter(Boolean);
  if (!verified.length)
    throw Error("No dated short NBA player highlights verified in the official channel archive");
  console.log("Verified "+verified.length+" dated @NBA highlights directly from the official channel listing");
  return verified;
}

export async function collectOfficialVideos() {
  const previous=JSON.parse(await fs.readFile(VIDEO_CACHE_FILE,"utf8").catch(() => "[]"));
  const newlyFound=[];
  const key=process.env.YOUTUBE_DATA_API_KEY?.trim();
  const errors=[];
  for(const channel of OFFICIAL_CHANNELS) {
    try {
      const xml=await retrieveText(`https://www.youtube.com/feeds/videos.xml?channel_id=${channel}`);
      newlyFound.push(...extractYoutubeVideos(xml,channel));
    } catch(error) { errors.push(String(error?.message ?? error)); }
    if(key) {
      try { newlyFound.push(...await youtubeApiVideos(channel,key)); }
      catch(error) { errors.push(String(error?.message ?? error)); }
    }
  }
  const merged=mergeOfficialVideos(previous,newlyFound);
  if (!merged.length) throw Error("No verifiable official YouTube videos; " + errors.join("; "));
  await fs.writeFile(VIDEO_CACHE_FILE, JSON.stringify(merged,null,2)+"\n");
  console.log(`Verified official NBA video catalog: ${merged.length} videos (${newlyFound.length} refreshed)`);
  return merged;
}

async function main(){
  const {start,end,weekStart,weekEnd}=finishedWeek();
  if (process.argv.includes("--collect-only")) {
    await collectOfficialVideos();
    return;
  }
  const destination=path.resolve("public/nba-weekly/active.json");
  const existing=JSON.parse(await fs.readFile(destination,"utf8").catch(()=>"{}"));
  if (existing.weekEnd===weekEnd&&existing.player?.teamId
    && existing.team?.seasonRecord&&existing.team?.conferenceSeed&&existing.team?.standingsAsOf) {
    console.log("Already verified:",weekEnd);return;
  }
  const seasonEnd=Number(weekEnd.slice(0,4))+(Number(weekEnd.slice(5,7))>=8?1:0);
  const standings=await retrieveJson(`https://site.api.espn.com/apis/v2/sports/basketball/nba/standings?region=us&lang=en&season=${seasonEnd}&type=0&limit=100`);
  // Enrich an already published winner without changing the selected players,
  // video or historical weekly stats. This is a one-time metadata migration.
  if(existing.weekEnd===weekEnd&&existing.player&&existing.team) {
    const refreshed=addVerifiedStandings(existing,standings);
    await fs.writeFile(destination,JSON.stringify(refreshed,null,2)+"\n");
    const archive=path.resolve(`data/generated/nba/weekly-${weekEnd}.json`);
    await fs.mkdir(path.dirname(archive),{recursive:true});
    await fs.writeFile(archive,JSON.stringify(refreshed,null,2)+"\n");
    console.log("Added verified standings to existing NBA spotlight:",weekEnd);
    return;
  }
  const videos = await collectOfficialVideos().catch(()=>{
    console.warn("RSS/API unavailable. Requiring dated official archive evidence.");
    return [];
  });
  const events = await fetchWeeklyScoreboard(start, end);
  const {finals}=collectTeamGames(events);
  if (finals.length<8) throw Error("NBA week not complete or too few results; previous verified content retained");
  const boxscores=new Map();
  // Stay well under ESPN's rate limits. Missing any boxscore aborts the batch.
  for (const event of finals) {
    boxscores.set(String(event.id),await retrieveJson(`${ESPN}/summary?event=${encodeURIComponent(event.id)}`));
    await new Promise(resolve=>setTimeout(resolve,200));
  }
  // A single match in the 15-item feed does not stand in for a full
  // week. Always include the dated archive before scoring the candidates.
  const players=new Map();
  for(const game of finals) readPlayerBoxscore(boxscores.get(String(game.id)),players,String(game.id));
  const teamMap=collectTeamGames(events).teams;
  const names=[...players.values()].filter(p=>p.games.size>=2&&p.points/p.games.size>=16&&p.attempts/p.games.size>=9)
    .sort((a,b)=>playerEditorialScore(b,teamMap)-playerEditorialScore(a,teamMap))
    .map(p=>p.name);
  let recovered;
  for (let attempt=0; ; attempt++) {
    try { recovered=await recoverOfficialArchiveVideos(names,weekStart,weekEnd); break; }
    catch(error) {
      if (attempt) throw error;
      await new Promise(resolve=>setTimeout(resolve,5000));
    }
  }
  const enriched=mergeOfficialVideos(videos,recovered);
  await fs.writeFile(VIDEO_CACHE_FILE,JSON.stringify(enriched,null,2)+"\n");
  let data=selectWeek({events:finals,boxscores,videos:enriched,weekStart,weekEnd,publishedAt:new Date().toISOString(),previous:existing});
  data=addVerifiedStandings(data,standings);
  await fs.mkdir(path.dirname(destination),{recursive:true});
  await fs.writeFile(destination,JSON.stringify(data,null,2)+"\n");
  const archive=path.resolve(`data/generated/nba/weekly-${weekEnd}.json`);
  await fs.mkdir(path.dirname(archive),{recursive:true});
  await fs.writeFile(archive,JSON.stringify(data,null,2)+"\n");
  console.log(`Verified NBA weekly ${weekStart} to ${weekEnd}: ${data.player.name}, ${data.team.name}`);
}
if (process.argv[1] && import.meta.url===new URL("file://"+path.resolve(process.argv[1])).href) {
  main().catch(e=>{console.error("NBA weekly fail-closed:",e.message);process.exitCode=1});
}
