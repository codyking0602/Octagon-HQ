// Both teams must match, even at a neutral site; never use single-team fallback.
type Json=Record<string,any>;
export type FeedGame={id:string;contest:string;kickoff_at:string;team_a:string|null;team_b:string|null;from_a:string|null;from_b:string|null;winner:string|null};
export const postseasonKey=(name:unknown)=>String(name??"").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").replace(/^miami-fl-hurricanes$/,"miami-hurricanes").replace(/^app-state-mountaineers$/,"appalachian-state-mountaineers").replace(/^connecticut-huskies$/,"uconn-huskies").replace(/^louisiana-lafayette-ragin-cajuns$/,"louisiana-ragin-cajuns");
const equal=(a:unknown,b:unknown)=>!!postseasonKey(a)&&postseasonKey(a)===postseasonKey(b);
const close=(a:unknown,b:unknown)=>Math.abs(Date.parse(String(a))-Date.parse(String(b)))<=30*60_000;
const price=(v:unknown):v is number=>typeof v==="number"&&Number.isInteger(v)&&Math.abs(v)>=100&&Math.abs(v)<=1_000_000;
const spread=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v)&&Math.abs(v)<=100&&v*2===Math.trunc(v*2);
const bookOrder=["draftkings","fanduel","betmgm","caesars","betrivers","espnbet"];
const books=(event:Json)=>Array.isArray(event.bookmakers)?[...event.bookmakers].filter(b=>bookOrder.includes(b.key)).sort((a,b)=>bookOrder.indexOf(a.key)-bookOrder.indexOf(b.key)):[];
const fresh=(value:unknown,now:number)=>{const t=Date.parse(String(value));return Number.isFinite(t)&&t<=now+60_000&&t>=now-48*3600_000;};
const outcome=(market:Json|undefined,team:string)=>{const found=(market?.outcomes??[]).filter((o:Json)=>equal(o.name,team));return found.length===1?found[0]:null;};
export function actualTeams(game:FeedGame,rows:readonly FeedGame[]){
 return [game.team_a??rows.find(r=>r.id===game.from_a)?.winner??null,game.team_b??rows.find(r=>r.id===game.from_b)?.winner??null] as const;
}
export function matchupOdds(game:FeedGame,rows:readonly FeedGame[],events:Json[],now:number){
 const [a,b]=actualTeams(game,rows);
 if(!a||!b||game.winner||Date.parse(game.kickoff_at)<=now)return null;
 const matches=events.filter(e=>close(e.commence_time,game.kickoff_at)&&((equal(e.home_team,a)&&equal(e.away_team,b))||(equal(e.home_team,b)&&equal(e.away_team,a))));
 if(matches.length!==1)return null;
 const e=matches[0];
 for(const book of books(e)){
  if(!fresh(book.last_update,now))continue;
  const ml=book.markets?.find((m:Json)=>m.key==="h2h"), ats=book.markets?.find((m:Json)=>m.key==="spreads");
  const ma=outcome(ml,a),mb=outcome(ml,b),sa=outcome(ats,a),sb=outcome(ats,b);
  const hasMoney=price(ma?.price)&&price(mb?.price),hasSpread=spread(sa?.point)&&spread(sb?.point)&&sa.point===-sb.point;
  if(!hasMoney&&!hasSpread)continue;
  return {source:"the-odds-api",book:String(book.title??book.key),observed_at:new Date(book.last_update).toISOString(),event_id:String(e.id),team_a:a,team_b:b,moneyline_a:hasMoney?ma.price:null,moneyline_b:hasMoney?mb.price:null,spread_a:hasSpread?sa.point:null,spread_b:hasSpread?sb.point:null};
 }
 return null;
}
export function championshipOdds(rows:readonly FeedGame[],events:Json[],now:number){
 const final=rows.find(r=>r.contest==="cfp"&&r.id==="f");
 if(!final||final.winner||Date.parse(final.kickoff_at)<=now)return null;
 const candidates=events.filter(e=>close(e.commence_time,final.kickoff_at));
 if(candidates.length!==1)return null;
 const eliminated=new Set(rows.filter(r=>r.contest==="cfp"&&r.winner).flatMap(r=>actualTeams(r,rows).filter(t=>t&&t!==r.winner)));
 const teams=[...new Set(rows.filter(r=>r.contest==="cfp").flatMap(r=>[r.team_a,r.team_b]).filter((t):t is string=>!!t&&!eliminated.has(t)))];
 for(const book of books(candidates[0])){
  if(!fresh(book.last_update,now))continue;
  const market=book.markets?.find((m:Json)=>m.key==="outrights");
  const offers=teams.flatMap(team=>{const o=outcome(market,team);return price(o?.price)?[{team,moneyline:o.price}]:[];});
  if(offers.length)return {source:"the-odds-api",book:String(book.title??book.key),observed_at:new Date(book.last_update).toISOString(),offers:offers.sort((a,b)=>a.moneyline-b.moneyline)};
 }
 return null;
}
export function matchupPreview(game:FeedGame,rows:readonly FeedGame[],events:Json[]){
 const [a,b]=actualTeams(game,rows);if(!a||!b)return null;
 const matches=events.filter(e=>{
  const c=e.competitions?.[0],teams=c?.competitors??[];
  return /^\d+$/.test(String(e.id))&&Date.parse(c?.date??e.date)===Date.parse(game.kickoff_at)&&teams.length===2&&teams.some((x:Json)=>equal(x.team?.displayName,a))&&teams.some((x:Json)=>equal(x.team?.displayName,b));
 });
 if(matches.length!==1)return null;
 const e=matches[0],c=e.competitions[0];
 const record=(team:string)=>{const item=c.competitors.find((x:Json)=>equal(x.team?.displayName,team));const overall=item?.records?.find((r:Json)=>r.type==="total"||r.name==="overall");return typeof overall?.summary==="string"&&/^\d+-\d+(?:-\d+)?$/.test(overall.summary)?overall.summary:null;};
 return {source:"espn",event_id:String(e.id),team_a:a,team_b:b,record_a:record(a),record_b:record(b),venue:typeof c.venue?.fullName==="string"?c.venue.fullName:null,neutral_site:c.neutralSite===true,url:`https://www.espn.com/college-football/game/_/gameId/${e.id}`};
}
export async function refreshCfbPostseasonFeed(admin:any,fetchOdds:(sport:string,markets:string)=>Promise<Json[]>,fetchDate:(date:string)=>Promise<Json[]>){
 const claim=await admin.rpc("claim_cfb_postseason_feed_2026");if(claim.error)throw claim.error;if(!claim.data)return {claimed:false};
 const {data,error}=await admin.from("cfb_postseason_games_2026").select("id,contest,kickoff_at,team_a,team_b,from_a,from_b,winner");if(error)throw error;
 const rows=(data??[]) as FeedGame[],now=Date.now();
 const active=rows.filter(r=>!r.winner&&Date.parse(r.kickoff_at)>now);
 const [markets,futures]=await Promise.allSettled([fetchOdds("americanfootball_ncaaf","h2h,spreads"),fetchOdds("americanfootball_ncaaf_championship_winner","outrights")]);
 let odds=0,previews=0;
 // ESPN dates: bounded to next 14 days; range query avoids 36 individual requests.
 let events:Json[]=[];
 try{const date=(v:number)=>new Date(v).toISOString().slice(0,10).replaceAll("-","");events=await fetchDate(date(now-86400_000)+"-"+date(now+14*86400_000));}catch{console.warn("CFB postseason previews unavailable");}
 for(const game of active){
  const line=markets.status==="fulfilled"?matchupOdds(game,rows,markets.value,now):null;
  const preview=matchupPreview(game,rows,events);
  if(!line&&!preview)continue;
  const saved=await admin.from("cfb_postseason_games_2026").update({...line?{odds_snapshot:line}:{},...preview?{preview_snapshot:preview}:{}}).eq("id",game.id).eq("kickoff_at",game.kickoff_at).is("winner",null).gt("kickoff_at",new Date().toISOString());
  if(saved.error)throw saved.error;
  if(line)odds++;if(preview)previews++;
 }
 const championship=futures.status==="fulfilled"?championshipOdds(rows,futures.value,now):null;
 if(championship){const saved=await admin.from("cfb_postseason_feed_2026").update({championship_odds:championship}).eq("singleton",true);if(saved.error)throw saved.error;}
 return {claimed:true,odds,previews,championship:championship?.offers.length??0,provider_available:markets.status==="fulfilled",futures_available:futures.status==="fulfilled"};
}
