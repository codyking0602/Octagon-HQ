import {postseasonTeamBrand} from "./cfbPostseasonBranding";
import type {PostseasonGame,ChampionshipOdds} from "./cfbPostseason";
import type {PublishedFootballSport} from "../home/footballWeeklyPublication";
const school=(team:string)=>postseasonTeamBrand(team).school;
export const americanOdds=(n:number)=>n>0?"+"+n:String(n);
export const impliedWin=(n:number)=>Math.round(100*(n>0?100/(n+100):-n/(-n+100)));
const current=(at:string,now:number)=>Number.isFinite(Date.parse(at))&&Date.parse(at)<=now+60_000&&now-Date.parse(at)<=48*3600_000;
const matches=(a:string,b:string,teams:readonly (string|null)[])=>teams.length===2&&teams.includes(a)&&teams.includes(b)&&a!==b;
const observed=(at:string)=>new Intl.DateTimeFormat("en-US",{timeZone:"America/Chicago",month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}).format(new Date(at))+" CT";
export function postseasonLine(game:PostseasonGame,teams:readonly (string|null)[],now:number){
 const o=game.odds_snapshot,locked=now>=Date.parse(game.kickoff_at);
 if(!o||!matches(o.team_a,o.team_b,teams)||typeof o.spread_a!=="number"||typeof o.spread_b!=="number"||!Number.isFinite(o.spread_a)||o.spread_a!==-o.spread_b||(!locked&&!current(o.observed_at,now))||Date.parse(o.observed_at)>Date.parse(game.kickoff_at))return null;
 return o.spread_a===0?"PICK’EM":o.spread_a<0?school(o.team_a)+" "+o.spread_a:school(o.team_b)+" "+o.spread_b;
}
export function PostseasonMarket({game,teams,now}:{game:PostseasonGame;teams:readonly (string|null)[];now:number}){
 const line=postseasonLine(game,teams,now);
 if(!line&&!teams.every(Boolean))return null;
 return <div className="football-pick-game__line cfb-postseason__line"><small>{now>=Date.parse(game.kickoff_at)?"FROZEN LINE":"GAME LINE"}</small><strong>{line??"LINE TBD"}</strong></div>;
}
export function ChampionshipMarket({odds,now,eligible}:{odds?:ChampionshipOdds|null;now:number;eligible:readonly string[]}){
 const offers=odds?.offers?.filter(o=>eligible.includes(o.team))??[];
 return <details className="surface-card postseason-market__futures"><summary>NATIONAL CHAMPIONSHIP ODDS</summary>{odds&&current(odds.observed_at,now)&&offers.length?<><div className="postseason-market__futures-list">{offers.map(o=><div key={o.team}><strong>{school(o.team)}</strong><b>{americanOdds(o.moneyline)} · {impliedWin(o.moneyline)}%</b></div>)}</div><small>{odds.book} via The Odds API · {observed(odds.observed_at)} · implied probabilities include bookmaker margin.</small></>:<p>Verified championship odds not available.</p>}</details>;
}
export function PostseasonPreviewCard({game,teams,published}:{game:PostseasonGame;teams:readonly (string|null)[];published?:PublishedFootballSport|null}){
 const p=game.preview_snapshot;
 const approved=published?.game&&published.breakdown&&Date.parse(published.game.kickoff_at)===Date.parse(game.kickoff_at)&&teams.every(Boolean)&&[published.game.away_team,published.game.home_team].every(name=>teams.some(t=>t&&(t===name||school(t)===name)));
 const verified=p&&p.source==="espn"&&matches(p.team_a,p.team_b,teams)&&/^\d+$/.test(p.event_id);
 if(!verified&&!approved)return null;
 return <details className="postseason-market__preview"><summary>MATCHUP PREVIEW</summary>{verified?<div><strong>{school(p.team_a)} {p.record_a&&"("+p.record_a+")"} vs {school(p.team_b)} {p.record_b&&"("+p.record_b+")"}</strong>{p.venue?<p>{p.venue}{p.neutral_site?" · Neutral site":""}</p>:null}<a href={`https://www.espn.com/college-football/game/_/gameId/${p.event_id}`} target="_blank" rel="noreferrer">ESPN matchup information ↗</a></div>:null}{approved?<div><strong>HQ · GAME OF THE WEEK</strong>{published.breakdown.setup.map((line,i)=><p key={i}>{line}</p>)}{published.breakdown.things.map((thing,i)=><p key={i}><b>{thing.title}</b> · {thing.body}</p>)}{"bottom_line" in published.breakdown?<p>{published.breakdown.bottom_line}</p>:null}</div>:null}</details>;
}
