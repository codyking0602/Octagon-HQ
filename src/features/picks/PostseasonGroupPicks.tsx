import {useState} from "react";
import {MemberMiniAvatar} from "../members/MemberMiniAvatar";
import {footballStandingRankLabel} from "./footballGroupLiveStandings";
import {CFP_LOCK_AT,type Contest,type PostseasonGame,type PostseasonPicks} from "./cfbPostseason";
import {postseasonTeamBrand} from "./cfbPostseasonBranding";
import type {PostseasonStanding} from "./cfbPostseasonRepository";

type Props={tab:Contest;games:PostseasonGame[];standings:PostseasonStanding[];profileId:string;myPicks:PostseasonPicks;serverNow:number};
const school=(team:string|undefined)=>team?postseasonTeamBrand(team).school:"No pick";
export function PostseasonGroupPicks({tab,games,standings,profileId,myPicks,serverNow}:Props){
 const [selectedId,setSelectedId]=useState<string|null>(null);
 const lockedGames=games.filter(g=>tab==="cfp"?serverNow>=CFP_LOCK_AT:serverNow>=Date.parse(g.kickoff_at)).sort((a,b)=>a.position-b.position);
 const completed=(s:PostseasonStanding)=>s.completed??lockedGames.filter(g=>!!s.revealed_picks?.[g.id]).length;
 const hasRevealed=(s:PostseasonStanding)=>lockedGames.some(g=>!!s.revealed_picks?.[g.id]);
 const rows=standings.filter(s=>completed(s)>0).sort((a,b)=>lockedGames.length?Number(hasRevealed(b))-Number(hasRevealed(a))||b.points-a.points||completed(b)-completed(a)||a.display_name.localeCompare(b.display_name)||a.profile_id.localeCompare(b.profile_id):completed(b)-completed(a)||a.display_name.localeCompare(b.display_name)||a.profile_id.localeCompare(b.profile_id));
 const ranked=rows.filter(hasRevealed);
 const rank=(s:PostseasonStanding)=>footballStandingRankLabel(1+ranked.filter(other=>other.points>s.points).length,ranked.filter(other=>other.points===s.points).length>1);
 const current=rows.find(s=>s.profile_id===profileId);
 const remaining=games.length-lockedGames.length;
 return <details className="cfb-postseason__standings" open>
  <summary><span>GROUP PICKS</span><strong>{current&&hasRevealed(current)?rank(current):rows.length?rows.length+" ENTERED":""}</strong></summary>
  {!rows.length?<p>No saved entries yet.</p>:<div className="picks-group-progress__members cfb-postseason__group-members">
   {rows.map(s=>{
    const expanded=selectedId===s.profile_id;
    const isMe=s.profile_id===profileId;
    const revealed=s.revealed_picks;
    const correct=lockedGames.filter(g=>g.winner&&g.winner===revealed?.[g.id]).length;
    const record=revealed&&s.settled>0?correct+"-"+(s.settled-correct):null;
    const entered=completed(s);
    const isComplete=games.length>0&&entered===games.length;
    const showRank=hasRevealed(s);
    return <div className="picks-group-progress__member" key={s.profile_id}>
     <button type="button" className={[isMe?"is-current-user":"",isComplete?"is-complete":""].filter(Boolean).join(" ")} aria-expanded={expanded} onClick={()=>setSelectedId(expanded?null:s.profile_id)}>
      <span className="picks-group-progress__member-status" aria-hidden="true"><MemberMiniAvatar displayName={s.display_name} small/>{isComplete?<i className="picks-group-progress__complete-mark">✓</i>:null}</span>
      <strong>{s.display_name}{isMe?" · YOU":""}</strong>
      <span className="football-group-live">{showRank?<><b>{record?record+" · ":""}{rank(s)}</b><small>{s.points} PTS · {entered}/{games.length} PICKS</small></>:<b>{entered}/{games.length} PICKS</b>}</span>
     </button>
     {expanded?<section className="picks-group-progress__comparison" aria-label={s.display_name+" pick comparison"}>
      <header className="picks-group-progress__comparison-header"><div><span>{s.display_name.toUpperCase()}'S PICKS</span><strong>{showRank?`${rank(s)} · ${s.points} PTS · `:""}{entered}/{games.length} COMPLETE</strong></div></header>
      {!lockedGames.length?<div className="picks-group-progress__privacy"><strong>PICKS ARE PRIVATE</strong><p>{tab==="cfp"?"Brackets reveal at the bracket deadline.":"Picks reveal at each game’s kickoff."}</p></div>:!revealed?<p>Pick details unavailable. Refresh to try again.</p>:<>
       <div className="picks-group-progress__comparison-list">
        {lockedGames.map(g=>{
         const other=revealed[g.id];const mine=myPicks[g.id];const same=!!other&&other===mine;
         return <article key={g.id} className={"picks-group-progress__fight "+(same?"is-same":"is-different")}>
          <div className="picks-group-progress__matchup"><b>{g.position}</b><span>{g.label}{tab==="bowl"&&g.team_a&&g.team_b?" · "+school(g.team_a)+" vs "+school(g.team_b):""}</span></div>
          <div className="picks-group-progress__choices"><div><small>{s.display_name}</small><strong>{school(other)}</strong></div><em>{other&&mine?(same?"SAME":"DIFF"):"—"}</em><div className="is-you"><small>YOU</small><strong>{school(mine)}</strong></div></div>
          {g.winner?<div className="cfb-postseason__group-result"><span>WINNER · {school(g.winner)}</span><b className={other===g.winner?"is-correct":"is-incorrect"}>{other===g.winner?"+"+g.points+" PTS":other?"MISSED":"NO PICK"}</b></div>:null}
         </article>;
        })}
       </div>
       {remaining>0?<div className="picks-group-progress__privacy"><strong>{remaining} {remaining===1?"GAME":"GAMES"} STILL OPEN</strong><p>Those picks reveal at kickoff.</p></div>:null}
      </>}
     </section>:null}
    </div>;
   })}
  </div>}
 </details>;
}
