import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Champions, Crest, TitleNight, TurningPoint, biggestExit, school, Personal, RoundGraphic, Split, TitleVotes, delay, type Graphic } from "./CfpGraphics";
import { MemberMiniAvatar } from "../members/MemberMiniAvatar";
import { rankText } from "./cfpRace";

const Paused=createContext(true);
const colors=["#ffcf68","#aae4ff","#ff906d","#76e2ba","#d4aaff"];
function RaceReplay({race,profileId}:Graphic) {
  const frames=race.rounds.filter(r=>r.closed);
  const last=frames[frames.length-1];
  const paused=useContext(Paused);
  const [step,setStep]=useState(()=>paused ? frames.length-1 : 0);
  useEffect(()=>{
    if(paused || step===frames.length-1) return;
    const timer=window.setTimeout(()=>setStep(i=>i+1),1750);
    return ()=>window.clearTimeout(timer);
  },[step,paused,frames.length]);
  const rows=frames[step].board;
  const leaders=rows.filter(r=>r.rank===1);
  const previous=frames[step-1]?.board;
  const tracked=last.board.filter((r,i)=>i<3 || r.id===profileId);
  const x=(i:number)=>25+i*262/Math.max(1,frames.length-1);
  const y=(r:number)=>12+(r-1)*92/Math.max(1,rows.length-1);
  return <div className="road-history">
    <div className="road-cap"><b>The race</b><span>{frames[step].label}</span></div>
    {frames.length>1 && <><svg viewBox="0 0 300 118" role="img" aria-label="Group rank by round, first place at the top">
      {[1,rows.length].filter((rank,i)=>!i || rank!==1).map(rank=><g key={rank}>
        <text x="0" y={y(rank)+3} fontSize="10" fill="#f5ce80">#{rank}</text>
        <path d={`M22 ${y(rank)}H295`} stroke="#ffffff33" strokeDasharray="2 4"/>
      </g>)}
      {frames.map((f,i)=><path key={f.id} d={`M${x(i)} 5v108`} stroke="#ffffff26"/>)}
      {tracked.map((r,i)=>{
        const coords=frames.slice(0,step+1).map((f,j)=>[x(j),y(f.board.find(m=>m.id===r.id)!.rank)]);
        const point=coords.at(-1)!;
        return <g key={r.id} stroke={colors[i]}>
          <polyline points={coords.map(c=>c.join(",")).join(" ")} fill="none" strokeWidth="2.5"/>
          {coords.slice(0,-1).map(([cx,cy],k)=><circle key={k} cx={cx} cy={cy} r={3-i*.45} fill={colors[i]}/>)}
          <circle cx={point[0]} cy={point[1]} r={6-i} fill={colors[i]}/>
        </g>;
      })}
    </svg>
    <div className="road-nav">{frames.map((f,i)=><button key={f.id} type="button" aria-pressed={i===step} onClick={()=>setStep(i)}>{f.short}</button>)}</div></>}
    <p className="road-note">{leaders.map(m=>m.name).join(" + ")} · {leaders.length>1?"Shared lead":"In first"} · {leaders[0].points} pts</p>
    <div className="road-order" style={{height:rows.length*37}}>
      {rows.map((r,i)=>{
        const prior=previous?.find(m=>m.id===r.id);
        return <div key={r.id} style={{transform:"translateY("+i*37+"px)"}}>
          <b style={{color:colors[tracked.findIndex(m=>m.id===r.id)]}}>{rankText(r)}</b>
          <MemberMiniAvatar displayName={r.name} small/>
          <strong>{r.name}{profileId===r.id?" · You":""}</strong>
          {prior && prior.rank!==r.rank && <span>{prior.rank>r.rank?"↑":"↓"}{Math.abs(prior.rank-r.rank)}</span>}
          <small>+{r.earned}</small><b>{r.points}</b>
        </div>;
      })}
    </div>
  </div>;
}

export type Show = "reveal" | "recap" | number;
function scenes(data:Graphic,show:Show) {
  const {race}=data;
  const chapters:{name:string; view:ReactNode; seconds:number}[]=[];
  const add=(name:string,view:ReactNode,seconds=5)=>chapters.push({name,view,seconds});
  if(show==="reveal"){
    add("Brackets locked",<div className="road-opener">
      <svg viewBox="0 0 240 125" fill="none" aria-hidden="true">
        {[0,1,2,3].map(i=><path pathLength="1" key={i} style={delay(i)} d={`M0 ${10+i*34}H48L82 ${i<2?27:95}H115L151 61H185`}/>)}
        <path pathLength="1" d="M204 28 Q177 62 204 94 Q231 62 204 28 M204 41V81 M198 51h12m-12 7h12m-12 7h12m-12 7h12"/>
      </svg>
      <small>College Football Playoff</small><h2>Brackets<br/>locked</h2>
      <p>{race.entrants.length} entries · 11 games · 28 points</p></div>,2.6);
    add("The field",<TitleVotes {...data}/>,6);
    if(race.split) add("Opening weekend",<Split {...data}/>);
    const mine=race.distribution.find(group=>group.members.some(m=>m.profile_id===data.profileId));
    if(mine) add("Your call",<div className="road-opener">
      <small>Your national champion</small>
      <Crest team={mine.team} logos={data.logos}/>
      <h2>{school(mine.team)}</h2>
      <p>{mine.members.length===1?"You're the only one backing this team.":mine.members.length+" brackets picked this champion."}</p>
      <div className="road-backing">{mine.members.map(m=><span key={m.profile_id}>
        <MemberMiniAvatar displayName={m.display_name}/>{m.profile_id===data.profileId?"You":m.display_name}
      </span>)}</div>
    </div>);
  } else if(show==="recap") {
    const exit=biggestExit(race);
    for(const round of race.rounds.slice(0,3)) {
      add(round.label,<RoundGraphic {...data} round={round}/>,3.8);
      if(exit && round.matches.includes(exit.game)) add("The turning point",<TurningPoint {...data}/>,4.5);
    }
    add("The matchup",<TitleNight {...data}/>,4);
    add("The title",<Champions {...data}/>,6);
    if(race.entrants.length) add("Championship race",<RaceReplay {...data}/>,8);
    if(race.entrants.some(m=>m.profile_id===data.profileId)) add("Your season",<Personal {...data}/>);
  } else {
    const round=race.rounds[show];
    add(round.label,<RoundGraphic {...data} round={round}/>);
    if(race.entrants.length) add("Round standings",<RaceReplay {...data} race={{...race,rounds:race.rounds.slice(0,show+1)}}/>);
  }
  return chapters;
}

export function CfpShow({data,show,close}:{data:Graphic;show:Show;close:()=>void}) {
  const dialog=useRef<HTMLDialogElement>(null);

  const [index,setIndex]=useState(0);
  const [paused,pause]=useState(()=>window.matchMedia?.("(prefers-reduced-motion: reduce)").matches??false);
  // Pin a single confirmed edition throughout playback, even during a live refresh.
  const [chapters]=useState(()=>scenes(data,show));
  const chapter=chapters[index], last=index===chapters.length-1;
  useEffect(()=>{
    const el=dialog.current!;
    el.showModal();
    const media=window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const stop=()=>pause(true);
    media?.addEventListener("change",stop);
    document.addEventListener("visibilitychange",stop);
    const overflow=document.body.style.overflow;
    document.body.style.overflow="hidden";
    return ()=>{
      el.close(); document.body.style.overflow=overflow;
      media?.removeEventListener("change",stop);
      document.removeEventListener("visibilitychange",stop);
    };
  },[]);
  useEffect(()=>{
    if (paused || last) return;
    const t=window.setTimeout(()=>setIndex(i=>i+1),chapter.seconds*1000);
    return ()=>window.clearTimeout(t);
  },[chapter,paused,last]);
  return <dialog ref={dialog} className="road road-show" aria-label="Road to the Title replay"
    onCancel={e=>{e.preventDefault();close();}}>
    <header><b>THE HQ &nbsp; / &nbsp; CFP</b><span>{chapter.name}</span><button type="button" onClick={close}>{last?"Close":"Skip"} ×</button></header>
    <div className="road-progress">{chapters.map((c,i)=><i key={i} data-on={i<=index}/>)}</div>
    <div className="road-stage" key={index} onWheel={()=>pause(true)} onTouchMove={()=>pause(true)}
      onClick={()=>pause(true)} aria-live="polite"><div className="road-scene"><Paused.Provider value={paused}>{chapter.view}</Paused.Provider></div></div>
    <footer><button type="button" disabled={!index} onClick={()=>setIndex(index-1)}>Back</button>
      <button type="button" onClick={()=>last?setIndex(0):pause(!paused)}>{last?"Replay":paused?"Play":"Pause"}</button>
      <button type="button" onClick={()=>last?close():setIndex(index+1)}>{last?"Done":"Next →"}</button></footer>
  </dialog>;
}
