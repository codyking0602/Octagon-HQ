import {useEffect,useState,type CSSProperties} from "react";
import {getSupabaseClient} from "../../lib/supabase";
import {NBA_TEAM_BY_ID} from "./nbaFutures";
import {NbaTeamMark,nbaTeamColor} from "./nbaTeamBranding";
import {CUP_BRACKET_LOCK_AT,CUP_BRACKET_SLOTS,CUP_QUARTERFINALS,cupBracketOptions,changeCupBracket,validCupBracket,type CupBracketPicks} from "./nbaCup2026";
export function NbaCupBracket({profileId}:{profileId:string}){
  const [picks,setPicks]=useState<CupBracketPicks>({});
  const [saved,setSaved]=useState<CupBracketPicks>({});
  const [loading,setLoading]=useState(true);
  const [ready,setReady]=useState(false);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState("");
  const [locked,setLocked]=useState(Date.now()>=CUP_BRACKET_LOCK_AT);
  useEffect(()=>{
    let active=true;
    const client=getSupabaseClient();
    if(!client){setError("NBA Cup is not connected.");setLoading(false);return;}
    void (async()=>{
      try{
        const {data,error}=await client.from("nba_cup_bracket_picks_2026").select("picks").eq("profile_id",profileId).maybeSingle();
        if(error)throw error;
        if(active){if(data){if(!validCupBracket(data.picks))throw new Error("Saved bracket could not be verified.");setPicks(data.picks);setSaved(data.picks);}setReady(true);}
      }catch{if(active)setError("Could not load your bracket.");}finally{if(active)setLoading(false);}
    })();
    const timer=window.setInterval(()=>setLocked(Date.now()>=CUP_BRACKET_LOCK_AT),1000);
    return()=>{active=false;window.clearInterval(timer);};
  },[profileId]);
  const dirty=CUP_BRACKET_SLOTS.some(slot=>picks[slot]!==saved[slot]);
  async function save(){
    if(!ready||locked||Date.now()>=CUP_BRACKET_LOCK_AT||saving||!validCupBracket(picks))return;
    const client=getSupabaseClient();if(!client)return;
    setSaving(true);setError("");
    try{
      const {error}=await client.from("nba_cup_bracket_picks_2026").upsert({profile_id:profileId,picks},{onConflict:"profile_id"});
      if(error)throw error;
      setSaved(picks);
    }catch{setError("Could not save bracket. Picks must be complete and submitted before the first tipoff.");}
    finally{setSaving(false);}
  }
  return <section className="nba-cup__group nba-cup__bracket" aria-label="NBA Cup knockout bracket">
    <header><h2>KNOCKOUT BRACKET</h2><small>{locked?"LOCKED":"OPEN"}</small></header>
    <p>Pick all seven winners. Locks Dec 4 at 6 PM CT. Quarterfinals: 5 pts each · Semifinals: 10 pts each · Champion: 30 pts.</p>
    {loading?<p role="status">Loading bracket…</p>:null}
    {error?<p role="alert">{error}</p>:null}
    {CUP_BRACKET_SLOTS.map(slot=>{
      const game=CUP_QUARTERFINALS.find(q=>q.id===slot);
      const options=cupBracketOptions(slot,picks);
      const label=game?"QUARTERFINAL · "+new Intl.DateTimeFormat("en-US",{timeZone:"America/Chicago",month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}).format(new Date(game.startAt)):slot==="ES"?"EAST SEMIFINAL":slot==="WS"?"WEST SEMIFINAL":"CHAMPIONSHIP";
      return <div key={slot} className="nba-cup__bracket-game"><small>{label}</small><div className="nba-cup__teams">
        {options.map(id=>{const team=NBA_TEAM_BY_ID.get(id);if(!team)return null;const chosen=picks[slot]===id;return <button key={id} type="button" disabled={!ready||locked||saving} aria-pressed={chosen} className={"nba-cup__team"+(chosen?" is-selected":"")} style={{"--team-accent":nbaTeamColor(id)} as CSSProperties} onClick={()=>setPicks(prev=>changeCupBracket(prev,slot,id))}><NbaTeamMark team={team}/><span>{team.name}</span><b>{chosen?"✓":"○"}</b></button>;})}
        {!options.length?<small>Select the preceding winners first.</small>:null}
      </div></div>;
    })}
    {!locked?<button className="primary-action" type="button" disabled={!ready||saving||!dirty||!validCupBracket(picks)} onClick={()=>void save()}>{saving?"SAVING…":!dirty&&validCupBracket(saved)?"BRACKET SAVED ✓":"SAVE BRACKET"}</button>:null}
  </section>;
}
