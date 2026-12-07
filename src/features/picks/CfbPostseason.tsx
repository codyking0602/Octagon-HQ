import {useEffect,useState} from "react";
import {useIdentity} from "../identity/IdentityProvider";
import {CFP_LOCK_AT,changeBracket,completeBracket,postseasonOptions,postseasonPoints,type Contest,type PostseasonPicks} from "./cfbPostseason";
import {loadPostseason,savePostseason,type PostseasonSnapshot} from "./cfbPostseasonRepository";
import "./cfbPostseason.css";

const CFP_SEEDS:Record<string,number>={"Georgia Bulldogs":1,"Utah Utes":2,"Notre Dame Fighting Irish":3,"Wake Forest Demon Deacons":4,"Texas Longhorns":5,"Tennessee Volunteers":6,"Miami Hurricanes":7,"BYU Cougars":8,"Indiana Hoosiers":9,"Texas Tech Red Raiders":10,"Iowa Hawkeyes":11,"Boise State Broncos":12};
export function CfbPostseason(){
 const identity=useIdentity();
 const profileId=identity.profile?.id;
 const [tab,setTab]=useState<Contest>("bowl");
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
  try{const s=await savePostseason(contest,picks);setSnapshot(s);setNow(Date.parse(s.server_now));setDraft(prev=>contest==="cfp"?s.picks:{...prev,...s.picks});}
  catch{setError("Pick not saved. The deadline may have passed. Refresh and try again.");}
  finally{setSaving(false);}
 }
 const games=snapshot?.games.filter(g=>g.contest===tab)??[];
 const locked=now>=CFP_LOCK_AT;
 const picks=tab==="cfp"&&!locked?draft:snapshot?.picks??{};
 const bracketDirty=games.some(g=>draft[g.id]!==snapshot?.picks[g.id]);
 const bracketSaved=tab==="cfp"&&completeBracket(games,snapshot?.picks??{});
 const standings=snapshot?.standings.filter(s=>s.contest===tab)??[];
 return <section className="surface-card cfb-postseason" aria-label="2026 college football postseason">
  <header><p className="eyebrow">SPECIAL PICKS EVENTS</p><h2>COLLEGE FOOTBALL POSTSEASON</h2></header>
  <div className="cfb-postseason__tabs" role="group" aria-label="Postseason competition">
   <button type="button" aria-pressed={tab==="bowl"} onClick={()=>setTab("bowl")}>BOWL MANIA</button>
   <button type="button" aria-pressed={tab==="cfp"} onClick={()=>setTab("cfp")}>CFP BRACKET</button>
  </div>
  <p>{tab==="bowl"?"Pick each non-playoff FBS bowl winner. 1 point per correct pick; each game locks at kickoff.":"Predict all 11 winners before Dec 18 · 7 PM CT. Points by round: 1 / 2 / 4 / 8."}</p>
  {!profileId?<button className="primary-action" type="button" onClick={identity.openDialog}>SIGN IN TO PICK</button>:null}
  {error?<p role="alert">{error}</p>:null}
  {profileId&&!snapshot&&!error?<p role="status">Loading postseason…</p>:null}
  {snapshot?<><div className="cfb-postseason__summary"><strong>{games.filter(g=>picks[g.id]).length}/{games.length} {tab==="cfp"&&bracketDirty&&!locked?"SELECTED · UNSAVED":"PICKS"}</strong><strong>{postseasonPoints(games,snapshot.picks)} PTS</strong></div>
   <details><summary>GROUP STANDINGS</summary>{standings.length?<ul>{standings.map(s=>{const rank=1+standings.filter(other=>other.points>s.points).length;const tied=standings.filter(other=>other.points===s.points).length>1;return <li key={s.profile_id}>{tied?"T-":""}{rank} · {s.display_name} · {s.points} pts</li>;})}</ul>:<p>Standings appear as picks lock.</p>}</details>
   <details className="cfb-postseason__matchups" key={tab}><summary>{tab==="bowl"?"VIEW ALL BOWL MATCHUPS":"VIEW FULL PLAYOFF BRACKET"}</summary>
   {games.map(g=>{
    const disabled=saving||(tab==="cfp"?locked:now>=Date.parse(g.kickoff_at));
    const options=postseasonOptions(g,picks);
    const heading=tab==="cfp"&&[1,5,9,11].includes(g.position)?({1:"FIRST ROUND",5:"QUARTERFINALS",9:"SEMIFINALS",11:"CHAMPIONSHIP"} as Record<number,string>)[g.position]:null;
    return <div key={g.id} className="cfb-postseason__game">{heading?<h3>{heading} · {g.points} PT{g.points===1?"":"S"}</h3>:null}<header><strong>{g.label}</strong><small>{new Intl.DateTimeFormat("en-US",{timeZone:"America/Chicago",month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}).format(new Date(g.kickoff_at))} CT · {g.winner?"FINAL":disabled&&!saving?"LOCKED":"OPEN"}</small></header>
    <div className="cfb-postseason__teams">{options.map(team=><button key={team} type="button" disabled={disabled} aria-pressed={picks[g.id]===team} onClick={()=>tab==="bowl"?void save("bowl",{[g.id]:team}):setDraft(prev=>changeBracket(games,prev,g.id,team))}>{snapshot.logos?.[team]?<span className="football-pick-team-mark" aria-hidden="true"><img src={snapshot.logos[team]} alt="" loading="lazy" onError={event=>event.currentTarget.remove()}/></span>:null}<span>{tab==="cfp"&&CFP_SEEDS[team]?<small>#{CFP_SEEDS[team]} </small>:null}{team}</span><b aria-hidden="true">{picks[g.id]===team?"✓":"○"}</b></button>)}</div>
    {options.length<2&&tab==="cfp"?<small>{locked?"No complete saved prediction for this matchup.":"Choose the preceding winners first."}</small>:null}{g.winner?<small>WINNER · {g.winner}</small>:null}</div>;
   })}
   {tab==="cfp"&&!locked?<button type="button" className="primary-action" disabled={saving||!bracketDirty||!completeBracket(games,draft)} onClick={()=>void save("cfp",Object.fromEntries(games.map(g=>[g.id,draft[g.id]])))}>{saving?"SAVING…":bracketSaved&&!bracketDirty?"BRACKET SAVED":"SAVE BRACKET"}</button>:null}
   </details>
  </>:null}
 </section>;
}
