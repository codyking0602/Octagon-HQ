import {postseasonTeamBrand} from "./cfbPostseasonBranding";
import type {PostseasonGame,ChampionshipOdds} from "./cfbPostseason";
import type {PublishedFootballSport} from "../home/footballWeeklyPublication";
const school=(team:string)=>postseasonTeamBrand(team).school;
export const americanOdds=(n:number)=>n>0?"+"+n:String(n);
export const impliedWin=(n:number)=>Math.round(100*(n>0?100/(n+100):-n/(-n+100)));
const current=(at:string,now:number)=>Number.isFinite(Date.parse(at))&&Date.parse(at)<=now+60_000&&now-Date.parse(at)<=48*3600_000;
const matches=(a:string,b:string,teams:readonly (string|null)[])=>teams.length===2&&teams.includes(a)&&teams.includes(b)&&a!==b;
const observed=(at:string)=>new Intl.DateTimeFormat("en-US",{timeZone:"America/Chicago",month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}).format(new Date(at))+" CT";
export function PostseasonMarket({game,teams,now}:{game:PostseasonGame;teams:readonly (string|null)[];now:number}){
 const o=game.odds_snapshot;const known=teams.every(Boolean)&&teams.length===2;
 if(!known)return <small className="postseason-market__pending">Odds appear when actual opponents are confirmed.</small>;
 if(!o||!matches(o.team_a,o.team_b,teams)||!current(o.observed_at,now))return <small className="postseason-market__pending">Verified odds not available.</small>;
 const money=(v:number|null)=>v==null?"—":americanOdds(v)+" · "+impliedWin(v)+"%";
 const spread=(v:number|null)=>v==null?"—":v===0?"PK":americanOdds(v);
 return <div className="postseason-market" aria-label="Informational pregame odds"><div className="postseason-market__row"><small>TEAM</small><small>ML · IMPLIED</small><small>SPREAD</small></div>{([{team:o.team_a,ml:o.moneyline_a,line:o.spread_a},{team:o.team_b,ml:o.moneyline_b,line:o.spread_b}]).map(item=><div className="postseason-market__row" key={item.team}><span>{school(item.team)}</span><b>{money(item.ml)}</b><b>{spread(item.line)}</b></div>)}<small>{o.book} via The Odds API · {observed(o.observed_at)} · {now>=Date.parse(game.kickoff_at)?"Pregame snapshot":"Informational"}</small></div>;
}
export function ChampionshipMarket({odds,now,eligible}:{odds?:ChampionshipOdds|null;now:number;eligible:readonly string[]}){
 const offers=odds?.offers?.filter(o=>eligible.includes(o.team))??[];
 return <details className="surface-card postseason-market__futures"><summary>NATIONAL CHAMPIONSHIP ODDS</summary>{odds&&current(odds.observed_at,now)&&offers.length?<><div className="postseason-market__futures-list">{offers.map(o=><div key={o.team}><strong>{school(o.team)}</strong><b>{americanOdds(o.moneyline)} · {impliedWin(o.moneyline)}%</b></div>)}</div><small>{odds.book} via The Odds API · {observed(odds.observed_at)} · implied probabilities include bookmaker margin.</small></>:<p>Verified championship odds not available.</p>}</details>;
}
export function PostseasonPreviewCard({game,teams,published}:{game:PostseasonGame;teams:readonly (string|null)[];published?:PublishedFootballSport|null}){
 const p=game.preview_snapshot;
 const approved=published&&Date.parse(published.game.kickoff_at)===Date.parse(game.kickoff_at)&&teams.every(Boolean)&&[published.game.away_team,published.game.home_team].every(name=>teams.some(t=>t&&(t===name||school(t)===name)));
 const verified=p&&p.source==="espn"&&matches(p.team_a,p.team_b,teams)&&/^\d+$/.test(p.event_id);
 if(!verified&&!approved)return null;
 return <details className="postseason-market__preview"><summary>MATCHUP PREVIEW</summary>{verified?<div><strong>{school(p.team_a)} {p.record_a&&"("+p.record_a+")"} vs {school(p.team_b)} {p.record_b&&"("+p.record_b+")"}</strong>{p.venue?<p>{p.venue}{p.neutral_site?" · Neutral site":""}</p>:null}<a href={`https://www.espn.com/college-football/game/_/gameId/${p.event_id}`} target="_blank" rel="noreferrer">ESPN matchup information ↗</a></div>:null}{approved?<div><strong>HQ · GAME OF THE WEEK</strong>{published.breakdown.setup.map((line,i)=><p key={i}>{line}</p>)}{published.breakdown.things.map((thing,i)=><p key={i}><b>{thing.title}</b> · {thing.body}</p>)}{"bottom_line" in published.breakdown?<p>{published.breakdown.bottom_line}</p>:null}</div>:null}</details>;
}
