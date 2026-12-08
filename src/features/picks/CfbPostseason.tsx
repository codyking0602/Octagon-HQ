import {useEffect,useRef,useState} from "react";
import {useIdentity} from "../identity/IdentityProvider";
import {CFP_LOCK_AT,changeBracket,postseasonOptions,postseasonPoints,type Contest,type PostseasonPicks} from "./cfbPostseason";
import {loadPostseason,savePostseason,type PostseasonSnapshot} from "./cfbPostseasonRepository";
import {postseasonTeamBrand,postseasonDateGroups} from "./cfbPostseasonBranding";
import type {PostseasonGame} from "./cfbPostseason";
import "./cfbPostseason.css";

import {CfpBracket} from "./CfpBracket";
import {PostseasonTeamButton} from "./PostseasonTeamButton";
import {PostseasonMarket,ChampionshipMarket} from "./PostseasonMarket";
import type {PublishedFootballSport} from "../home/footballWeeklyPublication";
export function CfbPostseason({tab,visible=true,published}:{tab:Contest;visible?:boolean;published?:PublishedFootballSport|null}){
 const identity=useIdentity();
 const profileId=identity.profile?.id;
 const [snapshot,setSnapshot]=useState<PostseasonSnapshot|null>(null);
 const [draft,setDraft]=useState<PostseasonPicks>({});
 const [loadError,setLoadError]=useState("");
 const [saveError,setSaveError]=useState("");
 const [saving,setSaving]=useState(false);
 const [now,setNow]=useState(Date.now());
 const savingRef=useRef(false);
 const version=useRef(0);
 const refreshRef=useRef<()=>void>(()=>{});
 useEffect(()=>{
  let active=true,initial=true,inFlight=false;
  let retry:number|undefined;
  setSnapshot(null);setDraft({});setLoadError("");setSaveError("");
  if(!profileId)return;
  const refresh=()=>{
   if(!active||inFlight||savingRef.current)return;
   inFlight=true;
   const requested=version.current;
   void loadPostseason().then(s=>{
    if(!active||requested!==version.current)return;
    setSnapshot(s);setNow(Date.parse(s.server_now));setLoadError("");
    if(initial){setDraft(s.picks);initial=false;}
   }).catch(()=>{
    if(!active||requested!==version.current)return;
    setLoadError("Could not refresh postseason.");
    if(initial&&retry===undefined)retry=window.setTimeout(refresh,1500);
   }).finally(()=>{inFlight=false;});
  };
  refreshRef.current=refresh;refresh();
  const timer=window.setInterval(refresh,60_000);
  const tick=window.setInterval(()=>setNow(t=>t+1000),1000);
  return()=>{active=false;version.current++;window.clearTimeout(retry);window.clearInterval(timer);window.clearInterval(tick);refreshRef.current=()=>{};};
 },[profileId]);
 async function save(contest:Contest,picks:PostseasonPicks){
  if(savingRef.current)return;
  savingRef.current=true;version.current++;setSaving(true);setSaveError("");
  try{
   const s=await savePostseason(contest,picks);
   setSnapshot(s);setNow(Date.parse(s.server_now));setLoadError("");
   setDraft(prev=>contest==="cfp"?s.picks:{...prev,...picks});
  }catch{setSaveError("Pick not saved. Please try again before the deadline.");}
  finally{savingRef.current=false;setSaving(false);}
 }
 const games=snapshot?.games.filter(g=>g.contest===tab)??[];
 const locked=now>=CFP_LOCK_AT;
 const picks=tab==="cfp"&&!locked?draft:snapshot?.picks??{};
 const bracketDirty=games.some(g=>draft[g.id]!==snapshot?.picks[g.id]);
 const standings=snapshot?.standings.filter(s=>s.contest===tab)??[];
 const count=games.filter(g=>picks[g.id]).length;
 const total=games.length;
 const points=postseasonPoints(games,snapshot?.picks??{});
 const renderGame=(g:PostseasonGame)=>{
  const deadlinePassed=now>=Date.parse(g.kickoff_at);
  const time=new Intl.DateTimeFormat("en-US",{timeZone:"America/Chicago",hour:"numeric",minute:"2-digit"}).format(new Date(g.kickoff_at));
  return <article key={g.id} className="cfb-postseason__game">
    <header><strong>{g.label}</strong><small>{time} CT{g.winner?" · FINAL":deadlinePassed?" · LOCKED":""}</small></header>
    <div className="cfb-postseason__teams">{postseasonOptions(g,picks).map((team,i)=><PostseasonTeamButton key={team} team={team} side={i===0?"away":"home"} selected={picks[g.id]===team} disabled={saving||deadlinePassed} label={`${team} — ${g.label}`} cachedLogo={snapshot?.logos?.[team]} onClick={()=>void save("bowl",{[g.id]:team})}/>)}</div>
    <PostseasonMarket game={g} teams={[g.team_a,g.team_b]} now={now}/>
    {g.winner?<small className="cfb-postseason__result">WINNER · {postseasonTeamBrand(g.winner).school}</small>:null}
  </article>;
 };
 return <section className="cfb-postseason" aria-label={tab==="bowl"?"2026 Bowl Mania":"2026–27 CFP Bracket Challenge"}>
  <header className={`cfb-postseason__hero is-${tab}`}>
    <img key={tab} className="cfb-postseason__owner-art" src={tab==="bowl"?"https://imgproxy.divecdn.com/s028b8O8Q28tXCIbRPvI4rQIZwNH0WYNzujmS4zCCcw/g:nowe:0:102/c:3000:1694/rs:fill:1200:675:1/Z3M6Ly9kaXZlc2l0ZS1zdG9yYWdlL2RpdmVpbWFnZS9SVFNTUk5ORC5KUEc=.webp":"https://library.sportingnews.com/styles/crop_style_16_9_desktop_webp/s3/2025-08/CFP-FTR_0.jpg.webp?itok=Cg3x7UIa"} alt="" onError={event=>{event.currentTarget.style.display="none";}}/>
    <p className="cfb-postseason__kicker">THE HQ · COLLEGE FOOTBALL</p>
    <h2>{tab==="bowl"?<>BOWL<br/>MANIA</>:<>CFP<br/>BRACKET</>}</h2>
    <p className="cfb-postseason__season">{tab==="bowl"?"2026 · BOWL SEASON":"2026–27 · PLAYOFF CHALLENGE"}</p>
  </header>
  <p className="cfb-postseason__rules">{tab==="bowl"?"Pick outright winners. 1 point per win · Each game locks at kickoff.":"Pick all 11 winners by Dec 18, 7 PM CT · Round points 1 / 2 / 4 / 8."}</p>
  {!profileId?<button className="primary-action" type="button" onClick={identity.openDialog}>SIGN IN TO PICK</button>:null}
  {loadError?<div className="cfb-postseason__retry" role="status"><span>{snapshot?"Showing last saved data.":"Could not load postseason."}</span><button type="button" onClick={()=>refreshRef.current()}>RETRY</button></div>:null}
  {saveError?<p role="alert">{saveError}</p>:null}
  {profileId&&!snapshot&&!loadError?<p role="status">Loading postseason…</p>:null}
  {snapshot?<><div className="surface-card cfb-postseason__overview">
   <div className="cfb-postseason__summary"><strong>{count}/{total} {tab==="cfp"&&bracketDirty&&!locked?"SELECTED · UNSAVED":"PICKS"}</strong><strong>{points} PTS</strong></div>
   <div className="cfb-postseason__track" role="progressbar" aria-label="Postseason picks completed" aria-valuemin={0} aria-valuemax={total} aria-valuenow={count}><span style={{width:`${total?count/total*100:0}%`}}/></div>
   <details className="cfb-postseason__standings"><summary>GROUP STANDINGS</summary>{standings.length?<ul>{standings.map(s=>{const rank=1+standings.filter(other=>other.points>s.points).length;const tied=standings.filter(other=>other.points===s.points).length>1;return <li key={s.profile_id}>{tied?"T-":""}{rank} · {s.display_name} · {s.points} pts</li>;})}</ul>:<p>Standings appear as picks lock.</p>}</details>
  </div>
  {tab==="cfp"?<ChampionshipMarket odds={snapshot.championship_odds} now={now} eligible={[...new Set(games.flatMap(g=>[g.team_a,g.team_b]).filter((t):t is string=>!!t))].filter(t=>!games.some(g=>g.winner&&g.winner!==t&&[g.team_a??games.find(x=>x.id===g.from_a)?.winner,g.team_b??games.find(x=>x.id===g.from_b)?.winner].includes(t)))}/>:null}
  {tab==="bowl"?<div className="cfb-postseason__dates">{postseasonDateGroups(games).map(group=><section key={group.date} className="surface-card cfb-postseason__date" aria-label={group.date}><header><h3>{group.date}</h3><small>{group.games.filter(g=>picks[g.id]).length}/{group.games.length} PICKED</small></header>{group.games.map(renderGame)}</section>)}</div>:<CfpBracket games={games} picks={picks} saved={snapshot.picks} logos={snapshot.logos} now={now} published={published} locked={locked} saving={saving} visible={visible} onPick={(id,team)=>setDraft(prev=>changeBracket(games,prev,id,team))} onSave={()=>void save("cfp",Object.fromEntries(games.map(g=>[g.id,draft[g.id]])))}/>}
   {tab==="bowl"&&visible?<div className="cfb-postseason__floating" role="status"><span><b>{count}/{total}</b> PICKS SAVED</span><span>{saving?"SAVING…":`${points} PTS`}</span></div>:null}
  </>:null}
 </section>;
}
