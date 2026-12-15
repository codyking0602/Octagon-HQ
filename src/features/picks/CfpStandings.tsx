import { useState } from "react";
import { MemberMiniAvatar } from "../members/MemberMiniAvatar";
import { eligibility, rankText, type Contender, type Finish } from "./cfpRace";
import { Mark, school, type Graphic } from "./CfpGraphics";
import { cfpSourceLabel } from "./cfpBracketPresentation";

function Winners({finish,data}:{finish:Finish;data:Graphic}) {
  return <strong>{data.race.entrants.filter(r=>finish.winners.includes(r.profile_id)).map(r=>r.display_name).join(" + ")}
    {" · "}{finish.score} pts{finish.winners.length>1?" · Shared title":""}</strong>;
}

function Routes({data,row}:{data:Graphic;row:Contender}) {
  const [index,select]=useState(0);
  const [shared,toggle]=useState(false);
  const {finishes,pending}=data.race;
  const split=row.solo>0 && row.shared>0;
  const routes=finishes.filter(f=>f.winners.includes(row.profile_id) && (!split || (f.winners.length>1)===shared));
  const current=Math.min(index,routes.length-1);
  const finish=routes[current];
  if (!finish) return <p className="road-note">No remaining combination gives {row.display_name} first place, even in a tie.</p>;
  // Keep only the furthest required win for each school. Those later wins
  // already imply every feeder the school must survive.
  const required=pending.filter(g=>routes.every(f=>f.results[g.id]===finish.results[g.id]))
    .filter((g,i,list)=>!list.slice(i+1).some(later=>finish.results[later.id]===finish.results[g.id]));
  return <div className="road-routes">
    {split ? <div className="road-nav" role="group" aria-label="Winning outcomes">
      {[false,true].map(tied=><button type="button" key={String(tied)} aria-pressed={shared===tied}
        onClick={()=>{toggle(tied);select(0);}}>{tied?row.shared+" shared":row.solo+" outright"}</button>)}
    </div> : <p>{row.solo} outright · {row.shared} shared · {finishes.length.toLocaleString("en-US")} possible finishes</p>}
    {required.length>0 && pending.length>1 && <p>Required in every {split?(shared?"shared":"outright"):"winning"} path · {required.map(g=>
      school(finish.results[g.id])+" wins "+cfpSourceLabel(g)).join(" · ")}</p>}
    {routes.length>1 && <div className="road-pair">
      <button type="button" disabled={!current} onClick={()=>select(current-1)} aria-label="Previous scenario">‹</button>
      <b>Winning path {current+1} of {routes.length}</b>
      <button type="button" disabled={current===routes.length-1} onClick={()=>select(current+1)} aria-label="Next scenario">›</button>
    </div>}
    {pending.map(g=><div className="road-pair" key={g.id}><span>{cfpSourceLabel(g)}</span><b>{school(finish.results[g.id])}</b></div>)}
    <Winners data={data} finish={finish}/>
  </div>;
}

export function CfpStandings(data:Graphic) {
  const {race,logos,profileId}=data;
  const [selected,set]=useState<string|null>(null);
  const {entrants,complete,pending,finishes,title}=race;
  if(!entrants.length) return <p className="road-note">No brackets submitted.</p>;
  return <>
    {pending.length===1 && pending[0]===title && <div className="road-if">
      <div className="road-cap"><b>Two ways it ends</b><span>8 pts at stake</span></div>
      {finishes.map(f=><div key={f.results[title.id]} className="road-call">
        <Mark team={f.results[title.id]} logos={logos}/>
        <div>If {school(f.results[title.id])} wins<Winners data={data} finish={f}/></div>
      </div>)}
    </div>}
    <section className="road-board" aria-label="CFP standings">
      <div className="road-cap"><b>{complete?"Final standings":"Title race"}</b><span>{complete?"Title pick · Points":"Earned / Max"}</span></div>
      {entrants.map(row=>{
        const open=selected===row.profile_id;
        const pick=row.picks[title.id];
        return <div key={row.profile_id} className="road-rank" data-mine={row.profile_id===profileId}>
          <button type="button" aria-expanded={open} onClick={()=>set(open?null:row.profile_id)}>
            <b>{rankText(row)}</b><MemberMiniAvatar displayName={row.display_name} small/>
            <div>
              <strong>{row.display_name}{row.profile_id===profileId?" · You":""}</strong>
              <small data-out={!row.solo&&!row.shared}>{eligibility(row,finishes.length,complete)}</small>
              {!complete && <div className="road-meter">
                <i style={{width:100*row.maximum/28+"%"}}/><i style={{width:100*row.points/28+"%"}}/>
              </div>}
            </div>
            {pick ? <Mark team={pick} logos={logos}/> : <span>—</span>}
            <strong>{row.points}{!complete && <small> / {row.maximum}</small>}</strong>
            <span>{open?"−":"+"}</span>
          </button>
          {open && <div className="road-more">
            <b>Title pick · {pick?school(pick):"None"}</b>
            {complete ? <div className="road-path">{race.rounds.map(r=><div key={r.id}><span>{r.short}</span>
              <b>+{r.board.find(m=>m.id===row.profile_id)?.earned}</b></div>)}</div>
              : <Routes data={data} row={row}/>}
          </div>}
        </div>;
      })}
      {!complete && <p className="road-note">Tap a member for winning paths. Max includes earned points. Paths count possible results. Each result counts once.</p>}
    </section>
  </>;
}
