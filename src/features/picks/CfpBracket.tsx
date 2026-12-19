import {useId,useRef,useState} from "react";
import {completeBracket,postseasonPoints,type PostseasonGame,type PostseasonPicks} from "./cfbPostseason";
import {CFP_ROUNDS,CFP_SEEDS,cfpInitialRound,cfpRoundGames,cfpValidPick,cfpSlots,cfpSourceLabel,cfpAdvanceLabel,type CfpRoundId} from "./cfpBracketPresentation";
import {postseasonTeamBrand} from "./cfbPostseasonBranding";
import {PostseasonTeamButton,PostseasonTeamMark} from "./PostseasonTeamButton";
import "./cfpBracket.css";
import {PostseasonMarket} from "./PostseasonMarket";
import type {PublishedFootballSport} from "../home/footballWeeklyPublication";

type Props={games:PostseasonGame[];picks:PostseasonPicks;saved:PostseasonPicks;logos?:Record<string,string>;now?:number;published?:PublishedFootballSport|null;locked:boolean;lateEntry?:boolean;saving:boolean;visible:boolean;onPick:(id:string,team:string)=>void;onSave:()=>void};
const formatTime=new Intl.DateTimeFormat("en-US",{timeZone:"America/Chicago",month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});
const name=(team:string)=>postseasonTeamBrand(team).school;

export function CfpBracket({games,picks,saved,logos,now=Date.now(),published,locked,lateEntry=false,saving,visible,onPick,onSave}:Props){
 const [round,setRound]=useState<CfpRoundId>(()=>cfpInitialRound(games,picks,locked));
 const panelId=useId();
 const navRef=useRef<HTMLDivElement>(null);
 const active=CFP_ROUNDS.findIndex(r=>r.id===round);
 const current=CFP_ROUNDS[active];
 const roundGames=cfpRoundGames(games,round);
 const count=games.filter(g=>cfpValidPick(g,picks)).length;
 const complete=completeBracket(games,picks);
 const dirty=games.some(g=>picks[g.id]!==saved[g.id]);
 const isSaved=completeBracket(games,saved)&&!dirty;
 const final=games.find(g=>g.points===8);
 const champion=final&&cfpValidPick(final,picks)?picks[final.id]:null;
 const actualChampion=final?.winner??null;
 const roundComplete=roundGames.every(g=>cfpValidPick(g,picks));
 const navigate=(next:CfpRoundId,focus=false)=>{setRound(next);if(focus){navRef.current?.querySelector<HTMLButtonElement>(`[data-round="${next}"]`)?.focus();}};
 return <section className="cfp-bracket" aria-label="Playoff bracket">
  <div className="cfp-bracket__champion">
   <div className="cfp-bracket__champion-copy"><small>YOUR NATIONAL CHAMPION</small><strong>{champion?name(champion):"Make your prediction"}</strong><span>{champion?(locked?"Bracket locked":isSaved?"Prediction saved":"Projected winner · 8 points"):"Four rounds. One champion."}</span>{actualChampion?<span className="cfp-bracket__actual-champion">Actual champion: {name(actualChampion)}</span>:null}</div>
   {champion?<PostseasonTeamMark key={champion} team={champion} cachedLogo={logos?.[champion]}/>:<svg className="cfp-bracket__trophy" viewBox="0 0 48 58" fill="none" aria-hidden="true"><path d="M24 3 37 19 31 43 24 50 17 43 11 19 24 3Z" stroke="currentColor" strokeWidth="2"/><path d="M24 12v29M17 51h14l5 5H12z" stroke="currentColor" strokeWidth="2"/></svg>}
  </div>
  {locked&&!complete?<p className="cfp-bracket__notice">No complete bracket was submitted before the deadline. Results are shown below.</p>:null}
  <div className="cfp-bracket__round-nav" role="group" aria-label="Playoff rounds" ref={navRef}>
   {CFP_ROUNDS.map(r=>{const items=cfpRoundGames(games,r.id);const done=items.filter(g=>locked?!!g.winner:cfpValidPick(g,picks)).length;return <button type="button" key={r.id} data-round={r.id} aria-pressed={round===r.id} aria-controls={panelId} aria-label={r.label} onClick={()=>navigate(r.id)}><span>{r.short}</span><small>{done===items.length&&items.length>0?"✓ ": ""}{done}/{items.length}</small></button>;})}
  </div>
  <div id={panelId} className="surface-card cfp-bracket__panel" aria-label={current.label}>
   <header className="cfp-bracket__round-header"><div><h3>{current.label}</h3><small>{roundGames.length} {roundGames.length===1?"MATCHUP":"MATCHUPS"}</small></div><strong>{current.points} {current.points===1?"POINT":"POINTS"} EACH</strong></header>
   {roundGames.map(game=>{
    const slots=cfpSlots(game,games,picks);
    const ready=slots.every(slot=>!!slot.team);
    const selected=picks[game.id];
    const hasActualMatchup=slots.every(slot=>!!slot.actualTeam);
    const actualDiffers=hasActualMatchup&&slots.some(slot=>slot.actualTeam!==slot.team);
    return <article className="cfp-bracket__game" key={game.id} aria-label={cfpSourceLabel(game)}>
     <header><strong>{cfpSourceLabel(game)}</strong><small>{formatTime.format(new Date(game.kickoff_at))} CT{game.winner?" · FINAL":lateEntry&&now>=Date.parse(game.kickoff_at)?" · STARTED":""}{lateEntry&&(game.winner||now>=Date.parse(game.kickoff_at))?" · NO POINTS":""}</small></header>
     <div className="cfp-bracket__slots">
      {slots.map((slot,i)=><div key={i} className="cfp-bracket__slot">
       {slot.from?<small className="cfp-bracket__source">FROM {slot.from}</small>:game.points===2?<small className="cfp-bracket__source">FIRST-ROUND BYE</small>:null}
       {slot.team?<PostseasonTeamButton team={slot.team} seed={CFP_SEEDS[slot.team]} selected={selected===slot.team} disabled={locked||saving||!ready||(lateEntry&&!!game.winner&&game.winner!==slot.team)} cachedLogo={logos?.[slot.team]} label={`${slot.team} — ${cfpSourceLabel(game)}`} onClick={()=>onPick(game.id,slot.team!)} result={locked&&selected===slot.team&&game.winner?game.winner===slot.team?"correct":"incorrect":undefined}/>:<div className="cfp-bracket__placeholder" aria-label={`Winner of ${slot.from??"previous matchup"} pending`}><span className="cfp-bracket__empty-mark" aria-hidden="true">?</span><span>{locked?"No predicted team":"Awaiting your pick"}</span></div>}
      </div>)}
     </div>
     {locked&&actualDiffers?<div className="cfp-bracket__actual">Actual matchup: {slots.map(s=>name(s.actualTeam!)).join(" vs ")}</div>:null}
     <PostseasonMarket game={game} teams={slots.map(s=>s.actualTeam)} now={now}/>
     {game.winner?<div className="cfp-bracket__result"><span>WINNER · {name(game.winner)}</span>{lateEntry?<b>NO POINTS · ALREADY STARTED</b>:selected?<b className={game.winner===selected?"is-correct":"is-incorrect"}>{game.winner===selected?`+${game.points} PTS`:"MISSED"}</b>:null}</div>:<div className="cfp-bracket__advance"><span>WINNER ADVANCES TO</span><b>{cfpAdvanceLabel(game,games)}</b></div>}
    </article>;
   })}
   <div className="cfp-bracket__navigation">
    <button type="button" disabled={active===0} onClick={()=>navigate(CFP_ROUNDS[active-1].id,true)}>‹ Previous</button>
    {active<CFP_ROUNDS.length-1?<button type="button" className="cfp-bracket__next" onClick={()=>navigate(CFP_ROUNDS[active+1].id,true)}>{roundComplete?"Next round":"View next round"} ›</button>:<span>{complete?"✓ All rounds selected":"Complete earlier rounds"}</span>}
   </div>
  </div>
  {visible?<div className="cfp-bracket__save-dock">
   <div className="cfp-bracket__save-copy" role="status"><strong>{count}/{games.length} PICKS{locked?" LOCKED":""}</strong><small>{locked?`${postseasonPoints(games,saved)}/28 points`:saving?"Saving bracket…":isSaved?"✓ All picks saved":complete?"Ready to submit":`${games.length-count} selections remaining`}</small></div>
   {!locked?<button type="button" className={`primary-action cfp-bracket__save${isSaved&&!saving?" is-saved":""}`} disabled={saving||!complete||!dirty} onClick={onSave}>{saving?"SAVING…":isSaved?"✓ SAVED":"SAVE BRACKET"}</button>:<span className="cfp-bracket__locked">LOCKED</span>}
  </div>:null}
 </section>;
}
