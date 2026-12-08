import {useEffect,useState,type CSSProperties} from "react";
import {useIdentity} from "../identity/IdentityProvider";
import {CFP_LOCK_AT,changeBracket,completeBracket,postseasonOptions,postseasonPoints,type Contest,type PostseasonPicks} from "./cfbPostseason";
import {loadPostseason,savePostseason,type PostseasonSnapshot} from "./cfbPostseasonRepository";
import {postseasonTeamBrand,postseasonDateGroups} from "./cfbPostseasonBranding";
import type {PostseasonGame} from "./cfbPostseason";
import "./cfbPostseason.css";

const CFP_SEEDS:Record<string,number>={"Georgia Bulldogs":1,"Utah Utes":2,"Notre Dame Fighting Irish":3,"Wake Forest Demon Deacons":4,"Texas Longhorns":5,"Tennessee Volunteers":6,"Miami Hurricanes":7,"BYU Cougars":8,"Indiana Hoosiers":9,"Texas Tech Red Raiders":10,"Iowa Hawkeyes":11,"Boise State Broncos":12};
export function CfbPostseason({tab,visible=true}:{tab:Contest;visible?:boolean}){
 const identity=useIdentity();
 const profileId=identity.profile?.id;
 const [snapshot,setSnapshot]=useState<PostseasonSnapshot|null>(null);
 const [draft,setDraft]=useState<PostseasonPicks>({});
 const [error,setError]=useState("");
 const [saving,setSaving]=useState(false);
 const [now,setNow]=useState(Date.now());
 useEffect(()=>{
  let active=true;
  setSnapshot(null);setDraft({});setError("");
  if(!profileId)return;
  let initial=true;
  const refresh=()=>void loadPostseason().then(s=>{if(active){setSnapshot(s);setNow(Date.parse(s.server_now));if(initial){setDraft(s.picks);initial=false;}}}).catch(()=>{if(active)setError("Could not load postseason. Refresh to retry.");});
  refresh();
  const timer=window.setInterval(refresh,60_000);
  const tick=window.setInterval(()=>setNow(t=>t+1000),1000);
  return()=>{active=false;window.clearInterval(timer);window.clearInterval(tick);};
 },[profileId]);
 async function save(contest:Contest,picks:PostseasonPicks){
  if(saving)return;
  setSaving(true);setError("");
  try{const s=await savePostseason(contest,picks);setSnapshot(s);setNow(Date.parse(s.server_now));setDraft(prev=>contest==="cfp"?s.picks:{...prev,...picks});}
  catch{setError("Pick not saved. The deadline may have passed. Refresh and try again.");}
  finally{setSaving(false);}
 }
 const games=snapshot?.games.filter(g=>g.contest===tab)??[];
 const locked=now>=CFP_LOCK_AT;
 const picks=tab==="cfp"&&!locked?draft:snapshot?.picks??{};
 const bracketDirty=games.some(g=>draft[g.id]!==snapshot?.picks[g.id]);
 const bracketSaved=tab==="cfp"&&completeBracket(games,snapshot?.picks??{});
 const standings=snapshot?.standings.filter(s=>s.contest===tab)??[];
 const count=games.filter(g=>picks[g.id]).length;
 const total=games.length;
 const points=postseasonPoints(games,snapshot?.picks??{});
 const renderGame=(g:PostseasonGame)=>{
  const deadlinePassed=tab==="cfp"?locked:now>=Date.parse(g.kickoff_at);
  const options=postseasonOptions(g,picks);
  const heading=tab==="cfp"&&[1,5,9,11].includes(g.position)?({1:"FIRST ROUND",5:"QUARTERFINALS",9:"SEMIFINALS",11:"CHAMPIONSHIP"} as Record<number,string>)[g.position]:null;
  const time=new Intl.DateTimeFormat("en-US",{timeZone:"America/Chicago",...(tab==="cfp"?{month:"short",day:"numeric"} as const:{}),hour:"numeric",minute:"2-digit"}).format(new Date(g.kickoff_at));
  return <article key={g.id} className="cfb-postseason__game">
    {heading?<h3 className="cfb-postseason__round">{heading} · {g.points} PT{g.points===1?"":"S"}</h3>:null}
    <header><strong>{g.label}</strong><small>{time} CT{g.winner?" · FINAL":deadlinePassed?" · LOCKED":""}</small></header>
    <div className="cfb-postseason__teams">{options.map((team,i)=>{
      const selected=picks[g.id]===team;
      const brand=postseasonTeamBrand(team,snapshot?.logos?.[team]);
      return <button key={team} type="button" className={`football-pick-team cfb-postseason__team is-${i===0?"away":"home"}${selected?" is-selected":""}`} style={{"--football-pick-team-color":brand.color} as CSSProperties} disabled={saving||deadlinePassed} aria-pressed={selected} aria-label={`${team} — ${g.label}`} onClick={()=>tab==="bowl"?void save("bowl",{[g.id]:team}):setDraft(prev=>changeBracket(games,prev,g.id,team))}>
       <span className="football-pick-team-mark" aria-hidden="true">{brand.logo?<img src={brand.logo} alt="" loading="lazy" onError={event=>{const image=event.currentTarget;const fallback=snapshot?.logos?.[team];if(fallback&&image.src!==fallback){image.src=fallback;}else{image.style.visibility="hidden";image.parentElement?.classList.add("is-empty");}}}/>:null}</span>
       <span className="football-pick-team-copy"><strong>{tab==="cfp"&&CFP_SEEDS[team]?<span className="cfb-postseason__seed">#{CFP_SEEDS[team]} </span>:null}{brand.school}</strong></span>
       <b className="cfb-postseason__check" aria-hidden="true">{selected?"✓":"○"}</b>
      </button>;
    })}</div>
    {options.length<2&&tab==="cfp"?<small>{locked?"No complete saved prediction.":"Choose earlier winners first."}</small>:null}
    {g.winner?<small className="cfb-postseason__result">WINNER · {postseasonTeamBrand(g.winner).school}</small>:null}
  </article>;
 };
 return <section className="cfb-postseason" aria-label={tab==="bowl"?"2026 Bowl Mania":"2026–27 CFP Bracket Challenge"}>
  <header className={`cfb-postseason__hero is-${tab}`}>
    <svg className="cfb-postseason__hero-art" viewBox="0 0 180 130" fill="none" aria-hidden="true">
      {tab==="bowl"?<><ellipse cx="96" cy="68" rx="68" ry="48" transform="rotate(-25 96 68)" stroke="currentColor" strokeWidth="1.5"/><ellipse cx="96" cy="68" rx="56" ry="38" transform="rotate(-25 96 68)" stroke="currentColor" strokeWidth=".75"/><path d="M18 105 174 31M38 112 180 45M8 89 157 19" stroke="currentColor" strokeWidth="1"/><path d="M56 87C68 48 102 33 137 49 125 85 92 103 56 87Z" stroke="currentColor" strokeWidth="2"/><path d="m83 78 28-17m-23 10 4 7m3-11 4 7m3-11 4 7" stroke="currentColor" strokeWidth="2"/></>:<><path d="M12 18h28v22h34v26h29m-91 5h28V49m-28 65h28V92h34V66m102-48h-28v22h-25v26h-20m73 5h-28V49m28 65h-28V92h-25V66" stroke="currentColor" strokeWidth="1.4"/><path d="m98 26 16 23-8 36-8 8-8-8-8-36 16-23Z" fill="currentColor" fillOpacity=".17" stroke="currentColor" strokeWidth="2"/><path d="M90 93h16l8 12H82zM98 38v43" stroke="currentColor" strokeWidth="2"/></>}
    </svg>
    <p className="cfb-postseason__kicker">THE HQ · COLLEGE FOOTBALL</p>
    <h2>{tab==="bowl"?<>BOWL<br/>MANIA</>:<>CFP<br/>BRACKET</>}</h2>
    <p className="cfb-postseason__season">{tab==="bowl"?"2026 · BOWL SEASON":"2026–27 · PLAYOFF CHALLENGE"}</p>
  </header>
  <p className="cfb-postseason__rules">{tab==="bowl"?"Pick outright winners. 1 point per win · Each game locks at kickoff.":"Pick all 11 winners by Dec 18, 7 PM CT · Round points 1 / 2 / 4 / 8."}</p>
  {!profileId?<button className="primary-action" type="button" onClick={identity.openDialog}>SIGN IN TO PICK</button>:null}
  {error?<p role="alert">{error}</p>:null}
  {profileId&&!snapshot&&!error?<p role="status">Loading postseason…</p>:null}
  {snapshot?<><div className="surface-card cfb-postseason__overview">
   <div className="cfb-postseason__summary"><strong>{count}/{total} {tab==="cfp"&&bracketDirty&&!locked?"SELECTED · UNSAVED":"PICKS"}</strong><strong>{points} PTS</strong></div>
   <div className="cfb-postseason__track" role="progressbar" aria-label="Postseason picks completed" aria-valuemin={0} aria-valuemax={total} aria-valuenow={count}><span style={{width:`${total?count/total*100:0}%`}}/></div>
   <details className="cfb-postseason__standings"><summary>GROUP STANDINGS</summary>{standings.length?<ul>{standings.map(s=>{const rank=1+standings.filter(other=>other.points>s.points).length;const tied=standings.filter(other=>other.points===s.points).length>1;return <li key={s.profile_id}>{tied?"T-":""}{rank} · {s.display_name} · {s.points} pts</li>;})}</ul>:<p>Standings appear as picks lock.</p>}</details>
  </div>
  {tab==="bowl"?<div className="cfb-postseason__dates">{postseasonDateGroups(games).map(group=><section key={group.date} className="surface-card cfb-postseason__date" aria-label={group.date}><header><h3>{group.date}</h3><small>{group.games.filter(g=>picks[g.id]).length}/{group.games.length} PICKED</small></header>{group.games.map(renderGame)}</section>)}</div>:<div className="surface-card cfb-postseason__bracket">{games.map(renderGame)}
   {!locked?<button type="button" className="primary-action" disabled={saving||!bracketDirty||!completeBracket(games,draft)} onClick={()=>void save("cfp",Object.fromEntries(games.map(g=>[g.id,draft[g.id]])))}>{saving?"SAVING…":bracketSaved&&!bracketDirty?"BRACKET SAVED":"SAVE BRACKET"}</button>:null}</div>}
   {tab==="bowl"&&visible?<div className="cfb-postseason__floating" role="status"><span><b>{count}/{total}</b> PICKS SAVED</span><span>{saving?"SAVING…":`${points} PTS`}</span></div>:null}
  </>:null}
 </section>;
}
