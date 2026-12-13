import {useEffect,useRef,useState,type CSSProperties} from "react";
import {Navigate} from "react-router-dom";
import {useIdentity} from "../identity/IdentityProvider";
import {NBA_TEAM_BY_ID} from "./nbaFutures";
import {NbaTeamMark,nbaTeamColor} from "./nbaTeamBranding";
import {CUP_GROUPS,cupGroupsFinal,cupPickCount,type CupGroupPicks} from "./nbaCup2026";
import {loadCupPreview,loadCupStandings,saveCupPreview,type CupStandingMember} from "./nbaCupRepository";
import {NbaCupBracket} from "./NbaCupBracket";
import {NbaCupLockedView} from "./NbaCupLockedView";
import {loadCupScoreFeed} from "./nbaCupScoresRepository";
import {CUP_NIGHTS,type CupScoreFeed} from "./nbaCupTracker";
import "../../styles/nba-hq.css";
import "./nbaCup2026.css";

const serializePicks=(value:CupGroupPicks)=>JSON.stringify(Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b))));

/** Cup group picks live directly within Basketball Picks; the old /nba/cup URL redirects. */
export function NbaCupGroups(){
  const {profile}=useIdentity();
  const [conference,setConference]=useState<"East"|"West">("East");
  const [picks,setPicks]=useState<CupGroupPicks|null>(null);
  const [saved,setSaved]=useState("{}");
  const [locked,setLocked]=useState(false);
  const [members,setMembers]=useState<CupStandingMember[]>([]);
  const [standingsLoading,setStandingsLoading]=useState(false);
  const [standingsError,setStandingsError]=useState("");
  const [scoreFeed,setScoreFeed]=useState<CupScoreFeed|null>(null);
  const [scoresLoading,setScoresLoading]=useState(false);
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [saveVisible,setSaveVisible]=useState(true);
  const tabsRef=useRef<HTMLDivElement>(null);
  const saveRef=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    let active=true;
    setLoading(true);setError("");setMembers([]);setStandingsError("");setStandingsLoading(false);
    if(!profile?.id){setLoading(false);return()=>{active=false};}
    void loadCupPreview().then(snapshot=>{
      if(!active)return;
      setPicks(snapshot.picks);setSaved(serializePicks(snapshot.picks));
      setLocked(snapshot.locked);setLoading(false);
      if(snapshot.locked){
        setStandingsLoading(true);
        void loadCupStandings().then(entries=>{if(active)setMembers(entries);})
          .catch(reason=>{if(active)setStandingsError(reason instanceof Error?reason.message:"Standings unavailable.");})
          .finally(()=>{if(active)setStandingsLoading(false);});
      }
    }).catch(err=>{if(active){setError(err instanceof Error?err.message:"Could not load Cup picks.");setLoading(false);}});
    return()=>{active=false};
  },[profile?.id]);
  useEffect(()=>{
    if(!locked||!profile?.id)return;
    let active=true;
    const refresh=()=>{
      void loadCupScoreFeed().then(feed=>{if(active)setScoreFeed(previous=>previous?.knockoutResults?.F&&!feed.knockoutResults?.F?previous:feed);})
        .catch(()=>{if(active)setScoreFeed(previous=>previous??{byGame:{},failedDates:[...CUP_NIGHTS],refreshedAt:new Date().toISOString()});})
        .finally(()=>{if(active)setScoresLoading(false);});
    };
    setScoresLoading(true);
    refresh();
    const easternParts=new Intl.DateTimeFormat("en-US",{
      timeZone:"America/New_York",year:"numeric",month:"2-digit",day:"2-digit",
    }).formatToParts(new Date());
    const dateParts=Object.fromEntries(easternParts.map(part=>[part.type,part.value]));
    const today=dateParts.year+"-"+dateParts.month+"-"+dateParts.day;
    const interval=window.setInterval(()=>{
      if(document.visibilityState==="visible")refresh();
    },CUP_NIGHTS.some(day=>day===today)?90_000:15*60_000);
    const focus=()=>refresh();
    const visible=()=>{if(document.visibilityState==="visible")refresh();};
    window.addEventListener("focus",focus);
    document.addEventListener("visibilitychange",visible);
    return()=>{active=false;window.clearInterval(interval);window.removeEventListener("focus",focus);document.removeEventListener("visibilitychange",visible);};
  },[locked,profile?.id]);

  const dirtySaveTarget=picks!==null&&serializePicks(picks)!==saved;
  useEffect(()=>{
    const target=saveRef.current;
    if(!target||typeof IntersectionObserver==="undefined")return;
    const observer=new IntersectionObserver(entries=>setSaveVisible(entries[0]?.isIntersecting??false),{
      rootMargin:"0px 0px -105px 0px",threshold:0.1,
    });
    observer.observe(target);
    return()=>observer.disconnect();
  },[loading,dirtySaveTarget]);
  const count=cupPickCount(picks??{});
  const dirty=picks!==null&&serializePicks(picks)!==saved;
  const complete=count===6&&!dirty;
  async function save(){
    if(!picks||locked||saving||!dirty)return;
    setSaving(true);setError("");setNotice("");
    try{
      const response=await saveCupPreview(picks);
      setPicks(response.picks);setSaved(serializePicks(response.picks));setLocked(response.locked);
      setNotice("Picks saved.");
    }catch(err){setError(err instanceof Error?err.message:"Unable to save picks.");}
    finally{setSaving(false);}
  }
  function switchConference(next:"East"|"West",scroll=false){
    setConference(next);
    if(scroll)tabsRef.current?.scrollIntoView({behavior:"smooth",block:"start"});
  }
  return <section className="nba-cup" data-testid="nba-cup-picks" aria-label="NBA Cup 2026">
    <div className={"nba-cup__main"+(locked?" nba-cup__main--locked":"")}>
      {locked&&scoreFeed?.knockoutResults?.F?null:<section className="nba-cup__summary" aria-label="NBA Cup group-pick progress">
        <h1>NBA Cup 2026</h1>
        <div className="nba-cup__summary-title"><strong>{locked&&cupGroupsFinal()?"KNOCKOUT ROUNDS":"GROUP WINNERS"}</strong><span>{locked&&cupGroupsFinal()?"DEC 4 – 11":"OCT 30 – NOV 27"}</span></div>
        <p>{locked&&cupGroupsFinal()?"Group play final. Eight teams compete for the Cup.":"Six group winners. December knockout bracket coming next."}</p>
        {!locked?<div className="nba-cup__progress-line">
          <div className="nba-cup__progress" role="progressbar" aria-label="Groups picked" aria-valuenow={count} aria-valuemin={0} aria-valuemax={6}><span style={{width:(count/6*100)+"%"}} /></div>
          <strong>{count}/6 {dirty?"SELECTED · UNSAVED":complete?"PICKS SAVED ✓":locked?"LOCKED":"PICKED"}</strong>
        </div>:null}
      </section>}
      {loading?<p role="status">Loading NBA Cup picks…</p>:null}
      {error?<p role="alert" className="nba-hq-error">{error}</p>:null}
      {picks&&locked?<NbaCupLockedView key={profile?.id} picks={picks} members={members} loading={standingsLoading} error={standingsError} scoreFeed={scoreFeed} scoresLoading={scoresLoading} profileId={profile?.id} bracket={cupGroupsFinal()&&profile?.id?<NbaCupBracket key={profile.id} profileId={profile.id} results={scoreFeed?.knockoutResults}/>:null}/>:picks?<><div className="nba-cup__tabs" ref={tabsRef} role="group" aria-label="Conference">
        {(["East","West"] as const).map(conf=><button key={conf} type="button" aria-pressed={conference===conf} className={conference===conf?"is-active":""} onClick={()=>switchConference(conf)}>
          {conf.toUpperCase()} · {CUP_GROUPS.filter(g=>g.conference===conf&&picks[g.id]).length}/3
        </button>)}
      </div>
      {CUP_GROUPS.filter(g=>g.conference===conference).map(group=><section className="nba-cup__group" key={group.id} aria-label={group.name}>
        <header><h2>{group.name}</h2>{picks[group.id]?<small>✓ PICKED</small>:null}</header>
        <div className="nba-cup__teams">{group.teams.map(id=>{
          const team=NBA_TEAM_BY_ID.get(id);
          if(!team)return null;
          const chosen=picks[group.id]===id;
          return <button key={id} type="button" disabled={locked||saving} aria-pressed={chosen}
            className={"nba-cup__team"+(chosen?" is-selected":"")}
            style={{"--team-accent":nbaTeamColor(id)} as CSSProperties}
            onClick={()=>{setPicks(x=>({...x,[group.id]:id}));setNotice("");}}>
            <NbaTeamMark team={team}/><span>{team.name}</span><b aria-hidden="true">{chosen?"✓":"○"}</b>
          </button>;
        })}</div>
      </section>)}
      <button className="nba-cup__conference-next" type="button" onClick={()=>switchConference(conference==="East"?"West":"East",true)}>
        {conference==="East"?"CONTINUE TO WEST GROUPS →":"← REVIEW EAST GROUPS"}
      </button>
      {dirty&&!locked?<section className="nba-cup__save" ref={saveRef}>
        <div><strong>{count===6?"ALL SIX GROUPS SELECTED":(6-count)+" PICKS REMAIN"}</strong><small>Unsaved changes</small></div>
        <button type="button" className="primary-action" disabled={saving} onClick={()=>void save()}>
          {saving?"SAVING…":"SAVE PICKS"}
        </button>
      </section>:null}
      <span className="sr-only" role="status" aria-live="polite">{notice}</span>
      {dirty&&!locked&&!saveVisible?<div className="nba-cup__floating-save" role="region" aria-label="Unsaved NBA Cup picks">
        <span>{count}/6 SELECTED</span><button type="button" disabled={saving} onClick={()=>void save()}>{saving?"SAVING…":"SAVE PICKS"}</button>
      </div>:null}
      </>:null}
    </div>
  </section>;
}

/** Legacy deep links go to the single Basketball Picks screen, with the same server-side Cup gate. */
export default function NbaCup2026Page(){return <Navigate to="/nba/picks" replace/>;}
