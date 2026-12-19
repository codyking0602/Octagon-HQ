import {CfpRoad} from "./CfpRoad";
import {useEffect,useRef,useState} from "react";
import {useIdentity} from "../identity/IdentityProvider";
import {CFP_LOCK_AT,cfpLateEntryAllowed,changeBracket,postseasonOptions,postseasonPoints,postseasonFinalScore,type Contest,type PostseasonPicks} from "./cfbPostseason";
import {loadPostseason,savePostseason,type PostseasonSnapshot} from "./cfbPostseasonRepository";
import {postseasonTeamBrand,postseasonDateGroups} from "./cfbPostseasonBranding";
import type {PostseasonGame} from "./cfbPostseason";
import "./cfbPostseason.css";

import {CfpBracket} from "./CfpBracket";
import {PostseasonGroupPicks} from "./PostseasonGroupPicks";
import {BowlTicket,BowlDock} from "./BowlTicket";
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
    if(initial){setDraft(cfpLateEntryAllowed(Date.parse(s.server_now),s.games,s.picks)?{...Object.fromEntries(s.games.filter(g=>g.contest==="cfp"&&g.winner).map(g=>[g.id,g.winner!])),...s.picks}:s.picks);initial=false;}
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
 // Only a fresh server snapshot authorizes the group broadcast. The tick
 // still freezes editing at the original deadline while a refresh is pending.
 const lateEntry=tab==="cfp"&&!!snapshot&&cfpLateEntryAllowed(now,snapshot.games,snapshot.picks);
 if(tab==="cfp" && snapshot && profileId && Date.parse(snapshot.server_now)>=CFP_LOCK_AT&&!lateEntry){
   return <CfpRoad snapshot={snapshot} profileId={profileId} visible={visible} stale={!!loadError} retry={()=>refreshRef.current()}/>;
 }
 const games=snapshot?.games.filter(g=>g.contest===tab)??[];
 const locked=now>=CFP_LOCK_AT&&!lateEntry;
 const picks=tab==="cfp"&&!locked?draft:snapshot?.picks??{};
 const bracketDirty=games.some(g=>draft[g.id]!==snapshot?.picks[g.id]);
 const standings=snapshot?.standings.filter(s=>s.contest===tab)??[];
 const count=games.filter(g=>picks[g.id]).length;
 const total=games.length;
 const points=postseasonPoints(games,snapshot?.picks??{});
 const renderGame=(g:PostseasonGame)=>{
  const deadlinePassed=now>=Date.parse(g.kickoff_at);
  const time=new Intl.DateTimeFormat("en-US",{timeZone:"America/Chicago",hour:"numeric",minute:"2-digit"}).format(new Date(g.kickoff_at));
  return <article key={g.id} tabIndex={-1} id={"bowl-game-"+g.id} className="cfb-postseason__game">
    <header><strong>{g.label}</strong><small>{time} CT{g.winner?" · FINAL":deadlinePassed?" · LOCKED":""}</small></header>
    <div className="cfb-postseason__teams">{postseasonOptions(g,picks).map((team,i)=><PostseasonTeamButton key={team} team={team} side={i===0?"away":"home"} selected={picks[g.id]===team} disabled={saving||deadlinePassed} label={`${team} — ${g.label}`} cachedLogo={snapshot?.logos?.[team]} onClick={()=>void save("bowl",{[g.id]:team})}/>)}</div>
    <PostseasonMarket game={g} teams={[g.team_a,g.team_b]} now={now}/>
    {g.winner?<small className="cfb-postseason__result">WINNER · {postseasonTeamBrand(g.winner).school}{postseasonFinalScore(g)?" · "+postseasonFinalScore(g):""}</small>:null}
  </article>;
 };
 return <section className="cfb-postseason" aria-label={tab==="bowl"?"2026 Bowl Mania":"2026–27 CFP Bracket Challenge"}>
  <header className={`cfb-postseason__hero cfb-postseason__hero--owner is-${tab}`}>
    <img key={tab} className="cfb-postseason__owner-art" src={tab==="bowl"?"/assets/football/postseason/2026/bowl-mania-owner.jpeg":"/assets/football/postseason/2026/cfp-owner.webp"} alt={tab==="bowl"?"Bowl Mania — Pop-Tarts Bowl mascot atop the giant toaster":"CFP Bracket — 2026 championship trophy"} />
  </header>
  <p className="cfb-postseason__rules">{tab==="bowl"?"Pick outright winners. 1 point per win · Each game locks at kickoff.":lateEntry?"Outage recovery: new brackets only until Dec 19, 12:50 PM CT. Games already started earn no points; select their advancing teams to complete the bracket. Existing brackets stay locked.":"Pick all 11 winners by Dec 18, 7 PM CT · Round points 1 / 2 / 4 / 8."}</p>
  {!profileId?<button className="primary-action" type="button" onClick={identity.openDialog}>SIGN IN TO PICK</button>:null}
  {loadError?<div className="cfb-postseason__retry" role="status"><span>{snapshot?"Showing last saved data.":"Could not load postseason."}</span><button type="button" onClick={()=>refreshRef.current()}>RETRY</button></div>:null}
  {saveError?<p role="alert">{saveError}</p>:null}
  {profileId&&!snapshot&&!loadError?<p role="status">Loading postseason…</p>:null}
  {snapshot && tab==="bowl" && <BowlTicket snapshot={snapshot} profileId={profileId??""}/>}
  {snapshot?<><div className="surface-card cfb-postseason__overview">
   <div className="cfb-postseason__summary"><strong>{count}/{total} {tab==="cfp"&&bracketDirty&&!locked?"SELECTED · UNSAVED":"PICKS"}</strong><strong>{points} PTS</strong></div>
   <div className="cfb-postseason__track" role="progressbar" aria-label="Postseason picks completed" aria-valuemin={0} aria-valuemax={total} aria-valuenow={count}><span style={{width:`${total?count/total*100:0}%`}}/></div>
   {!lateEntry&&<PostseasonGroupPicks key={tab} tab={tab} games={games} standings={standings} profileId={profileId??""} myPicks={snapshot.picks} serverNow={Date.parse(snapshot.server_now)}/>}
  </div>
  {tab==="cfp"?<ChampionshipMarket odds={snapshot.championship_odds} now={now} eligible={[...new Set(games.flatMap(g=>[g.team_a,g.team_b]).filter((t):t is string=>!!t))].filter(t=>!games.some(g=>g.winner&&g.winner!==t&&[g.team_a??games.find(x=>x.id===g.from_a)?.winner,g.team_b??games.find(x=>x.id===g.from_b)?.winner].includes(t)))}/>:null}
  {tab==="bowl"?<div className="cfb-postseason__dates">{postseasonDateGroups(games).map(group=><section key={group.date} className="surface-card cfb-postseason__date" aria-label={group.date}><header><h3>{group.date}</h3><small>{group.games.filter(g=>picks[g.id]).length}/{group.games.length} PICKED</small></header>{group.games.map(renderGame)}</section>)}</div>:<CfpBracket games={games} picks={picks} saved={snapshot.picks} logos={snapshot.logos} now={now} published={published} locked={locked} lateEntry={lateEntry} saving={saving} visible={visible} onPick={(id,team)=>setDraft(prev=>lateEntry&&games.some(g=>g.id===id&&g.winner&&g.winner!==team)?prev:changeBracket(games,prev,id,team))} onSave={()=>void save("cfp",Object.fromEntries(games.map(g=>[g.id,draft[g.id]])))}/>}
   {tab==="bowl" && visible && <BowlDock count={count} total={total} saving={saving} points={points}/>}
  </>:null}
 </section>;
}
