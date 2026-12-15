import { useEffect, useId, useState, type CSSProperties } from "react";
import { MemberMiniAvatar } from "../members/MemberMiniAvatar";
import type { SeasonEdition } from "./seasonRevealRepository";
import { accuracyRank, attempts, awards, cardDate, group, percent, raceNote, type Member } from "./seasonStats";

type Scene = { e:SeasonEdition; elapsed:number; reduced:boolean };
type Motion = Pick<Scene,"elapsed"|"reduced">;
const delay = (ms:number) => ({ "--delay":ms+"ms" }) as CSSProperties;
function Counter({ motion, value, start=0, decimals=0 }: { motion:Motion; value:number; start?:number; decimals?:number }) {
  const t = motion.reduced ? 1 : Math.min(1,Math.max(0,(motion.elapsed-start)/1250));
  return <><span aria-hidden="true">{(value*(1-(1-t)**3)).toFixed(decimals)}</span>
    <span className="sr-only">{value.toFixed(decimals)}</span></>;
}

function Cage({ year }: {year:number}) {
  const id=useId();
  const octagon="116,10 244,10 335,101 335,229 244,320 116,320 25,229 25,101";
  return <div className="film-cage" aria-hidden="true">
    <svg viewBox="0 0 360 330" fill="none">
      <defs>
        <linearGradient id={id} x1=".1" y1="0" x2=".85" y2="1">
          {["#84460d","#ffeebe","#c58a30","#fff5cb","#91531a","#edcb7f"].map((color,i)=>
            <stop key={color} offset={i/5} stopColor={color}/>)}
        </linearGradient>
      </defs>
      {[1,.931,.876].map((scale,i)=><g key={scale} transform={"translate(180 165) scale("+scale+") translate(-180 -165)"}>
        <polygon points={octagon} stroke={"url(#"+id+")"} strokeWidth={i===1?8:1.6} pathLength="100" style={delay(200*i)}/>
        <polygon className="film-cage__spark" points={octagon} stroke="#fff4cc" strokeWidth="4" pathLength="100"/>
      </g>)}
    </svg>
    <div><b>UFC</b><span>PICKS</span><small>{year}</small></div>
  </div>;
}

export function Opener({e,elapsed,reduced}:Scene) {
  return <div className="film-opener">
    <Cage year={e.season}/>
    <h2>Championship</h2>
    <div className="film-triplet">
      {[[e.total,"Events"],[e.fights,"Fights predicted"],[e.members.length,"Competitors"]].map(([n,label])=>
        typeof n==="number" && <div key={label}><b><Counter motion={{elapsed,reduced}} value={n} start={850}/></b>{label}</div>)}
    </div>
    <p>Full year · {e.season}</p>
    <div className="film-caption">{e.official} Championship events from {cardDate(e.start)}</div>
  </div>;
}

export function Numbers(props:Scene) {
  const {e}=props;
  const g=group(e);
  const rate=g.predictions ? g.correct/g.predictions : 0;
  return <>
    <h2>The year in <em>numbers</em></h2>
    <p>Full year · {e.total} cards · {e.members.length} members</p>
    <div className="film-meter">
      <svg viewBox="0 0 220 125" aria-hidden="true">
        <path d="M10 112a100 100 0 1 1 200 0" pathLength="100"/>
        <path className="film-meter__fill" d="M10 112a100 100 0 1 1 200 0" pathLength="100"
          strokeDasharray="100" strokeDashoffset={100*(1-rate)}/>
      </svg>
      <strong>{g.predictions ? <><Counter motion={props} value={rate*100} decimals={1}/>%</> : "—"}</strong>
      <small>Group accuracy</small>
    </div>
    <div className="film-grid">
      {[[g.predictions,"Predictions"],[g.correct,"Correct"],[g.entered,"Card entries"],[g.perfect,"Perfect cards"]].map(([value,label],i)=>
        <div key={label} style={delay(i*150)}><b><Counter motion={props} value={Number(value)} start={i*150}/></b>{label}</div>)}
    </div>
    <div className="film-locks"><b><Counter motion={props} value={g.hits} start={600}/> / {g.locks}</b> winning underdog locks</div>
  </>;
}

export function Awards({e}:Scene) {
  return <>
    <h2>Season <em>awards</em></h2>
    <p>Full year · {e.total} events</p>
    <div className="film-awards">
      {awards(e).map((a,i)=><article key={a.title} style={delay(i*1150)} data-medal={a.icon}>
        <svg aria-hidden="true" viewBox="0 0 40 40">
          {a.icon==="target" ? <><circle cx="20" cy="20" r="15"/><circle cx="20" cy="20" r="8"/><path d="M20 20L37 3M37 9V3H31"/></>
            : a.icon==="bolt" ? <path d="M24 2L5 24H18L15 38L35 15H22Z"/>
            : <path d="M20 3L25 14L37 15L28 24L30 36L20 30L10 36L12 24L3 15L15 14Z"/>}
        </svg>
        <small>{a.title}</small>
        {a.people.map(m=><div key={m.id}><MemberMiniAvatar displayName={m.name}/>
          <div><b>{m.name}</b><span>{a.detail(m)}</span></div></div>)}
      </article>)}
    </div>
    <div className="film-caption">Sharpshooter requires 5 cards and 25 graded picks. Giant Slayer uses frozen winning lock odds.</div>
  </>;
}

export const racePace=3100;
const colors=["#ffdb87","#becfec","#e79668","#81c3b3","#dca8e9","#fc9b9b","#afbd88"];
export function Race({e,elapsed,seek}:Scene & {seek:(time:number)=>void}) {
  const index=Math.min(e.race.length-1,Math.floor(elapsed/racePace));
  const frame=e.race[index];
  if (!frame) return <><h2>Championship race</h2><p>Event progression unavailable for this edition.</p></>;
  const name=(id:string)=>e.standings.find(s=>s.id===id)?.name;
  const x=(i:number)=>8+304*i/Math.max(1,e.race.length-1);
  const y=(rank:number)=>9+86*(rank-1)/Math.max(1,e.standings.length-1);
  const winners=frame.rows.filter(r=>r.place===1);
  return <>
    <h2>The <em>race</em></h2>
    <p>Championship race · {index+1} / {e.official} · {cardDate(frame.date)}</p>
    <div className="film-event" key={index}>{frame.title}</div>
    <svg className="film-chart" viewBox="0 0 320 104" role="img" aria-label="Championship rank after each event, first place at the top">
      {e.standings.map((s,i)=>{
        const coords=e.race.slice(0,index+1).flatMap((f,j)=>{
          const r=f.rows.find(p=>p.id===s.id);
          return r ? [[x(j),y(r.rank)]] : [];
        });
        const last=coords.at(-1);
        const prev=coords.at(-2);
        return <g key={s.id}>
          <path d={"M8 "+y(i+1)+"h304"} stroke="#ffffff16"/>
          <polyline points={coords.slice(0,-1).map(pt=>pt.join(",")).join(" ")} fill="none" stroke={colors[i%colors.length]} strokeWidth="2.6" strokeLinejoin="round"/>
          {last && <g key={index}>
            {prev && <line x1={prev[0]} x2={last[0]} y1={prev[1]} y2={last[1]} stroke={colors[i%colors.length]} strokeWidth="2.6" pathLength="1"/>}
            <circle cx={last[0]} cy={last[1]} r="3.6" fill={colors[i%colors.length]}/>
          </g>}
        </g>;
      })}
    </svg>
    <input className="film-scrub" type="range" aria-label="Championship event" aria-valuetext={frame.title}
      min={1} max={e.race.length} value={index+1} onChange={event=>seek((Number(event.target.value)-1)*racePace)}/>
    <div className="film-call" key={frame.date}>{raceNote(e,index)}
      {!!winners.length && <span>Card {winners.length===1?"winner":"winners"} · {winners.map(w=>name(w.id)).join(" + ")}</span>}
    </div>
    <div className="film-ranks"><small>Rank / Member</small><small>Card rank / pts · Season</small></div>
    <div className="film-track-list" style={{height:frame.rows.length*34}}>
      {frame.rows.map((row,i)=>{
        const prior=e.race[index-1]?.rows.find(p=>p.id===row.id);
        const color=colors[e.standings.findIndex(s=>s.id===row.id)%colors.length];
        return <div key={row.id} style={{transform:"translateY("+i*34+"px)"}}>
          <b style={{color}}>#{row.rank}</b><MemberMiniAvatar displayName={name(row.id)??""} small/>
          <strong>{name(row.id)}</strong>
          {prior && prior.rank!==row.rank && <span>{prior.rank>row.rank?"▲":"▼"}{Math.abs(prior.rank-row.rank)}</span>}
          <small>{row.place ? "#"+row.place+(row.points!=null?" / "+row.points:"") : "Miss"}</small><b>{row.score}</b>
        </div>;
      })}
    </div>
  </>;
}

export function Finale({e}:Scene) {
  return <>
    <h2>Final <em>standings</em></h2><p>Championship · {e.official} events</p>
    <div className="film-finish">{e.standings.map((s,i)=>
      <div key={s.id} data-medal={s.rank} style={delay(280*(e.standings.length-1-i))}>
        <b>#{s.rank}</b><MemberMiniAvatar displayName={s.name}/>
        <strong>{s.rank===1 && <small>{e.standings[1]?.rank===1?"Co-champion":"Champion"}</small>}{s.name}</strong>
        <b>{s.score}</b></div>)}</div>
  </>;
}

function PersonalAccuracy({member,reduced}:{member:Member; reduced:boolean}) {
  const [elapsed,setElapsed]=useState(0);
  useEffect(()=>{
    if(reduced) return;
    const start=performance.now();
    const timer=window.setInterval(()=>{
      const time=performance.now()-start;
      setElapsed(time);
      if(time>=1250) window.clearInterval(timer);
    },40);
    return ()=>window.clearInterval(timer);
  },[reduced]);
  return <strong><Counter motion={{elapsed,reduced}} value={100*member.correct/attempts(member)} decimals={1}/>%</strong>;
}

export function Personal({e,member:m,viewer,select,reduced}:Scene & {
  member?:Member;viewer:string;select:(id:string)=>void;
}) {
  const g=group(e);
  const official=e.standings.find(s=>s.id===m?.id);
  const ranks=e.race.flatMap(f=>f.rows.filter(r=>r.id===m?.id).map(r=>r.rank));
  const delta=m && attempts(m) && g.predictions ? 100*(m.correct/attempts(m)-g.correct/g.predictions) : null;
  const rank=m && accuracyRank(e,m);
  return <>
    <h2>Your <em>season</em></h2>
    <label className="film-select">
      {m && <MemberMiniAvatar displayName={m.name}/>}
      <select aria-label="Explore member season" value={m?.id??""} onChange={ev=>select(ev.target.value)}>
        {!e.members.some(p=>p.id===viewer) && <option value="">Your season · No entry</option>}
        {e.members.map(p=><option key={p.id} value={p.id}>{p.name}{p.id===viewer?" · You":""}</option>)}
      </select>
    </label>
    {!m ? <p>You didn’t enter a card. Choose a member to explore their season.</p> :
      <section key={m.id} className="film-person">
        <p>Championship · {e.official} events</p>
        {official ? <div className="film-line film-official">
          <b>#{official.rank} · {official.score} pts</b><span>{official.entered}/{e.official} entered{ranks.length ? " · Best #"+Math.min(...ranks) : ""}</span>
          <span>{official.wins} wins · {official.podiums} podiums</span>
        </div> : <div className="film-caption">No Championship entry</div>}
        <p>Full year · {m.entered} of {e.total} events · {percent(m.entered,e.total)}</p>
        <div className="film-accuracy">
          {attempts(m)>0 && <PersonalAccuracy member={m} reduced={reduced}/>}
          <div><b>{m.correct} correct · {m.incorrect} wrong</b>
            {delta!=null && <span>{delta>0?"+":""}{delta.toFixed(1)} pts vs group ({percent(g.correct,g.predictions)})</span>}
            <span>{rank ? "#"+rank+" qualified accuracy" : "Unranked accuracy"} · 5 cards / 25 picks min.</span>
          </div>
        </div>
        <div className="film-grid">
          <div><b>{m.wins} / {m.podiums}</b>Wins / podiums</div>
          <div><b>{m.perfect}</b>Perfect cards</div>
          {m.splits?.streak!=null && <div><b>{m.splits.streak}</b>Longest run of correct picks</div>}
          <div><b>{m.locks ? m.hits+"/"+m.locks+" · "+percent(m.hits,m.locks) : "None"}</b>{m.locks ? "Winning locks" : "Underdog locks"}</div>
        </div>
        {m.splits && ([["Main event",m.splits.main],["Favorite",m.splits.favorite],["Underdog",m.splits.dog]] as const).map(([label,[hit,total]])=>
          total>0 && <div className="film-line" key={label}>{label} accuracy <b>{hit}/{total} · {percent(hit,total)}</b></div>)}
        {m.splits && (m.splits.dog[1]+m.splits.favorite[1]>0) && <div className="film-caption">Odds splits cover only verified pre-lock lines.</div>}
        {m.best && <div className="film-highlight"><small>Best card · {m.best.points} pts · {m.best.correct}–{m.best.incorrect}</small>{m.best.title}</div>}
        {m.upset && <div className="film-highlight"><small>Biggest winning lock · +{m.upset.odds}</small>{m.upset.fighter} · {m.upset.event}</div>}
      </section>}
  </>;
}
