import { SkcsHome, type HomeCard } from "./SkcsHome";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getSupabaseClient } from "../../lib/supabase";
import type { SkcsMatch } from "../picks-monitoring/skcsSchedule";
import { NextNumberedUfcEvent } from "../picks/NextNumberedUfcEvent";
import { ShaneContenderBadge, shaneContenderForSlug } from "../picks/ShaneContenderSpotlight";
import { FighterThumbnail } from "../picks/FighterThumbnail";
import { WatchFighterPhoto } from "./ShanesWatchlistCard";

export function SkcsFightWeek({ showCountdown = true, home }: { showCountdown?: boolean; home?: HomeCard } = {}) {
  const [matches,setMatches] = useState<SkcsMatch[]>([]);
  useEffect(() => {
    const client=getSupabaseClient();
    if (!client || home?.signedIn === false) return;
    const controller=new AbortController();
    const refresh=async () => {
      try {
        const { data,error }=await client.rpc("skcs_fight_week").abortSignal(controller.signal);
        if (!controller.signal.aborted) setMatches(!error && Array.isArray(data) ? data : []);
      } catch {
        // A feed outage must not interfere with Picks or leave stale spotlights.
        if (!controller.signal.aborted) setMatches([]);
      }
    };
    void refresh();
    const interval=setInterval(()=>void refresh(), 5*60_000);
    return () => { clearInterval(interval); controller.abort(); };
  },[home?.signedIn]);
  if (home) return <><SkcsHome home={home} matches={home.signedIn ? matches : []} />{home.signedIn && matches.length > 0 && showCountdown ? <NextNumberedUfcEvent canControl={false} /> : null}</>;
  if (!matches.length) return null;
  return <>
    {matches.map(m => {
      const fighter=shaneContenderForSlug(m.slug);
      if (!fighter) return null;
      const timing=new Date(m.expected).toLocaleString(undefined,{
        weekday:"short",month:"short",day:"numeric",hour:"numeric",minute:"2-digit",timeZoneName:"short",
      });
      const status=m.state==="scheduled" ? "Estimated • "+timing : m.state==="live" ? "Live now"
        : (m.result?.replace("_"," ") ?? "Awaiting official result");
      return <article className="surface-card skcs-week" aria-label={`${fighter.name} fight spotlight`} key={m.card+"-"+m.slug}>
        <div><ShaneContenderBadge fighters={[fighter]} /> FIGHT SPOTLIGHT</div>
        <small>{m.event}</small>
        <div className="skcs-week__pair">
          <WatchFighterPhoto fighter={fighter} />
          <h3>{fighter.name} <small>{m.record}</small><br />vs {m.opponent} <small>{m.opponentRecord}</small></h3>
          <FighterThumbnail name={m.opponent} slug={m.opponent.toLowerCase().replace(/[^a-z0-9]+/g,"-")}
            officialHeadshot={"https://a.espncdn.com/i/headshots/mma/players/full/"+m.opponentId+".png"} suppressContenderBadge />
        </div>
        <strong>{status}</strong>
        <p>{fighter.scoutingSnapshot.split(/(?<=\.)\s/)[0]} {m.state === "scheduled" &&
          (m.opponentRecord.split("-")[1] === "0"
            ? `${m.opponent} comes in unbeaten.`
            : `${m.opponent} brings ${m.opponentRecord.split("-")[0]} career wins to this matchup.`)}</p>
        <Link to={"/fighters-to-watch#"+fighter.id}>VIEW SHANE’S SCOUTING PROFILE →</Link>
      </article>;
    })}
    {showCountdown ? <NextNumberedUfcEvent canControl={false} /> : null}
  </>;
}
