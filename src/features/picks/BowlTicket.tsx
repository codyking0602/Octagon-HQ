import { useEffect, useMemo, useState, type CSSProperties } from "react";
import type { PostseasonSnapshot } from "./cfbPostseasonRepository";
import { postseasonTeamBrand } from "./cfbPostseasonBranding";
import { PostseasonTeamMark } from "./PostseasonTeamButton";
import { MemberMiniAvatar } from "../members/MemberMiniAvatar";
import { bowlTicket, bowlTime } from "./bowlScorecard";
import { postseasonFinalScore } from "./cfbPostseason";
import "./bowlTicket.css";

const marks = { win:"✓", loss:"×", pending:"", empty:"–" };
const labels = { win:"Correct", loss:"Incorrect", pending:"Pending", empty:"No pick" };
const school = (team: string) => postseasonTeamBrand(team).school;
const padded = (n: number) => String(n).padStart(2, "0");

function jumpToBowl(id: string) {
  const target = document.getElementById(id);
  if (!target) return;
  target.focus({preventScroll:true});
  target.scrollIntoView({block:id==="bowl-ticket"?"start":"center", behavior:"instant"});
}

export function BowlTicket({ snapshot, profileId }: {snapshot: PostseasonSnapshot; profileId: string}) {
  const ticket = useMemo(() => bowlTicket(snapshot.games,snapshot.picks,snapshot.standings,
    profileId,Date.parse(snapshot.server_now)),[snapshot,profileId]);
  const { slots, wins, losses, remaining, rank, tied, gap, slate, leaders, finished, upsets } = ticket;
  const [replay,setReplay] = useState(0);
  const entered = slots.some(s => s.status !== "empty");
  const missing = slots.filter(s => s.status === "empty").length;
  const place = rank ? (tied ? "T-" : "#") + rank : "—";
  return <section className="bowl-pass" id="bowl-ticket" tabIndex={-1} aria-label="Bowl season scorecard">
    <div className="bowl-pass__stock">
      <header>
        <div><small>THE HQ &nbsp; / &nbsp; 2026–27</small><h2>Bowl Mania</h2></div>
        <div className="bowl-pass__stub"><i aria-hidden="true"/><b>{finished ? "FINAL" : "ADMIT ONE"}</b></div>
      </header>
      <div className="bowl-pass__totals">
        <div><b>{entered ? wins+"–"+losses : "—"}</b>Record</div>
        <div><b>{place}</b>Rank</div>
        <div><b>{gap ?? "—"}</b>Pts back</div>
        <div><b>{remaining}</b>Left</div>
      </div>
      <div className="bowl-pass__perforation"><span>Your scorecard</span><span>Tap a game ↓</span></div>
      <div className="bowl-pass__grid" key={replay}>
        {slots.map(({game:g,status},i) => <button type="button" key={g.id} data-grade={status}
          style={{"--punch":i} as CSSProperties} aria-controls={"bowl-game-"+g.id}
          aria-label={g.position+". "+g.label+" · "+labels[status]+(snapshot.picks[g.id] ? " · "+school(snapshot.picks[g.id]) : "")}
          onClick={()=>jumpToBowl("bowl-game-"+g.id)}>
          <span key={status}>{marks[status] || padded(g.position)}</span>
          {status !== "pending" && <small>{padded(g.position)}</small>}
        </button>)}
      </div>
      <div className="bowl-pass__key"><span>✓ Win</span><span>× Loss</span><span>01 Pending</span><span>– No pick{missing ? " ("+missing+")" : ""}</span></div>
    </div>
    {finished ? <section className="bowl-pass__finish" aria-label="Bowl Mania final recap">
      <div key={replay} className="bowl-pass__awards">
        <small>★ &nbsp; THE FINAL TICKET &nbsp; ★</small>
        {!!leaders.length ? <>
          <h3>{leaders.length > 1 ? "HQ co-champions" : "HQ champion"}</h3>
          {leaders.map(row=><div className="bowl-pass__winner" key={row.profile_id}>
            <MemberMiniAvatar displayName={row.display_name}/><strong>{row.display_name}</strong><b>{row.points} PTS</b>
          </div>)}
        </> : <p>Final standings unavailable.</p>}
        {entered ? <>
          <div className="bowl-pass__line">Your finish <b>{place} · {wins}–{losses}</b></div>
          <div className="bowl-pass__line">Longest win streak <b>{ticket.longest} in a row</b></div>
          {upsets.length ? upsets.filter(u=>u.margin === upsets[0].margin).map(({game,margin})=>
            <button key={game.id} className="bowl-pass__upset" type="button" onClick={()=>jumpToBowl("bowl-game-"+game.id)}>
              <PostseasonTeamMark team={game.winner!} cachedLogo={snapshot.logos?.[game.winner!]}/>
              <span>BEST UPSET · FROZEN LINE<strong>{school(game.winner!)} +{margin}</strong>{game.label} →</span>
            </button>) : <p>No winning underdog pick with a verified spread.</p>}
        </> : <p>You did not enter Bowl Mania.</p>}
      </div>
      <button type="button" className="bowl-pass__replay" onClick={()=>setReplay(v=>v+1)}>Replay finish ↻</button>
    </section> : <section className="bowl-pass__slate">
      <h3>{ticket.date === ticket.today ? "Today's bowls" : slate.some(s=>!s.locked) ? "Up next" : "Awaiting results"}<span>{ticket.date}</span></h3>
      {slate.map(({game,locked,final,status,against,same,total})=>{
        const pick = snapshot.picks[game.id];
        const detail = final ? school(game.winner!)+" won"+(postseasonFinalScore(game)?" "+postseasonFinalScore(game):"")+" · "+labels[status]
          : !locked ? bowlTime(game)+" · "+(pick ? "You picked "+school(pick) : "Pick still open")
          : !pick ? "Locked · No pick"
          : against ? "Opposite "+against+(against===1 ? " leader" : " leaders")+" · 1 pt at stake"
          : total ? same+" of "+total+" on "+school(pick) : "Awaiting result";
        return <button type="button" key={game.id} onClick={()=>jumpToBowl("bowl-game-"+game.id)}>
          <b>{padded(game.position)}</b><span><strong>{game.label}</strong>{detail}</span><i aria-hidden="true">›</i>
        </button>;
      })}
      {ticket.waiting.length>0 && <button type="button" onClick={()=>jumpToBowl("bowl-game-"+ticket.waiting[0].game.id)}>
        {ticket.waiting.length} still awaiting a result →</button>}
    </section>}
  </section>;
}

export function BowlDock({count,total,saving,points}: {
  count:number; total:number; saving:boolean; points:number;
}) {
  const [show,setShow] = useState(false);
  useEffect(()=>{
    const ticket = document.getElementById("bowl-ticket");
    if (!ticket || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry])=>{
      setShow(!entry.isIntersecting && entry.boundingClientRect.bottom <= 120);
    },{rootMargin:"-120px 0px 0px 0px"});
    observer.observe(ticket);
    return ()=>observer.disconnect();
  },[]);
  return show ? <div className="cfb-postseason__floating">
    <button type="button" className="bowl-ticket-link" onClick={()=>jumpToBowl("bowl-ticket")}>↑ TICKET</button>
    <span role="status"><b>{count}/{total}</b> PICKS SAVED</span>
    <span>{saving ? "SAVING…" : points+" PTS"}</span>
  </div> : null;
}
