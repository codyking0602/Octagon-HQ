import { useState, type CSSProperties } from "react";
import { MemberMiniAvatar } from "../members/MemberMiniAvatar";
import { postseasonTeamBrand } from "./cfbPostseasonBranding";
import { PostseasonTeamMark } from "./PostseasonTeamButton";
import { rankText, type Race, type Round } from "./cfpRace";
import { CFP_SEEDS, cfpSlots, cfpSourceLabel } from "./cfpBracketPresentation";
import type { PostseasonPicks } from "./cfbPostseason";

export const school=(team:string)=>postseasonTeamBrand(team).school;
export const delay=(i:number)=>({"--step":i} as CSSProperties);
export const tint=(team:string)=>({"--school":postseasonTeamBrand(team).color} as CSSProperties);
export type Graphic = { race: Race; profileId: string; picks: PostseasonPicks; logos?:Record<string,string> };

export function Mark({team,logos}:{team:string;logos?:Graphic["logos"]}) {
  return <PostseasonTeamMark team={team} cachedLogo={logos?.[team]}/>;
}

export function TitleVotes({race,profileId,logos}:Graphic) {
  const [expanded,expand]=useState<string|null>(null);
  const {distribution}=race;
  const total=distribution.reduce((n,d)=>n+d.members.length,0);
  const most=distribution[0]?.members.length??0;
  const label=most===total && total>1 ? "Unanimous" : most>total/2 && total>1 ? "Majority pick"
    : most===distribution[1]?.members.length ? "Split favorite" : "Most picked";
  return <section className="road-votes" aria-label="National champion predictions">
    <div className="road-cap"><b>Title picks</b><span>{total} of {race.entrants.length} brackets</span></div>
    {!total ? <p>No title picks submitted.</p> : distribution.map(({team,members},i)=>
      <div key={team} className="road-vote" style={{...delay(i),...tint(team)}}>
        <Mark team={team} logos={logos}/>
        <div>
          <div className="road-pair"><strong>{school(team)}</strong><b>{members.length} / {total}</b></div>
          <div className="road-meter"><i style={{width:100*members.length/total+"%"}}/></div>
          <button type="button" className="road-faces" aria-expanded={expanded===team}
            aria-label={"Show members who picked "+school(team)} onClick={()=>expand(expanded===team?null:team)}>
            {members.map(m=><span key={m.profile_id} role="img" aria-label={m.display_name} title={m.display_name}>
              <MemberMiniAvatar displayName={m.display_name} small/>
            </span>)}
            {members.some(m=>m.profile_id===profileId) && <small>You</small>}
            {total>1 && <small>{members.length===most ? label : members.length===1 ? "Lone pick" : ""}</small>}
            <small aria-hidden="true">{expanded===team?"−":"+"}</small>
          </button>
          {expanded===team && <div className="road-names">{members.map(m=>m.display_name).join(" · ")}</div>}
        </div>
      </div>)}
  </section>;
}

export function Split({race,logos}:Graphic) {
  const split=race.split;
  if (!split) return <p className="road-note">No opposing first-round picks.</p>;
  return <section className="road-split">
    <div className="road-cap"><b>Biggest split</b><span>{cfpSourceLabel(split.game)}</span></div>
    <div className="road-duel">
      {split.groups.map(({team,members})=><div key={team} style={tint(team)}>
        <Mark team={team} logos={logos}/><strong>{school(team)}</strong>
        <b>{members.length}</b>
        <small>{members.map(m=>m.display_name).join(" · ")}</small>
      </div>)}
    </div>
  </section>;
}

export function RoundGraphic({race,round,profileId,logos,picks}:Graphic & {round:Round}) {
  const mine=round.board.find(r=>r.id===profileId);
  const index=race.rounds.indexOf(round);
  const prior=race.rounds[index-1]?.board.find(r=>r.id===profileId);
  const count=round.matches.filter(g=>picks[g.id]).length;
  const difference=mine && prior ? prior.rank-mine.rank : 0;
  return <div className="road-round">
    <div className="road-cap"><b>{round.label}</b><span>{round.points===8?"National champion":round.matches.length+" advance"}</span></div>
    <div className="road-advance">
      {round.matches.map((g,i)=><div key={g.id} style={{...delay(i),...tint(g.winner!)}}>
        <Mark team={g.winner!} logos={logos}/>
        <strong>{school(g.winner!)}</strong>
        <small data-hit={g.winner===picks[g.id]}>{!picks[g.id]?"No pick":g.winner===picks[g.id]?"✓ +"+g.points:"Miss"}</small>
      </div>)}
    </div>
    {mine ? <div className="road-stats">
      <div><b>{count?mine.earned/round.points+"/"+count:"—"}</b>Correct</div>
      <div><b>+{mine.earned}</b>Round pts</div>
      <div><b>{rankText(mine)} {difference!==0 && <i>{difference>0?"↑":"↓"}{Math.abs(difference)}</i>}</b>Group rank</div>
    </div> : <p className="road-note">You did not enter this bracket.</p>}
    {round.board.length>0 && <p className="road-note">
      {round.points===8?"Final":"After this round"} · {round.board.filter(r=>r.rank===1).map(r=>r.name).join(" + ")} on top with {round.board[0].points} pts
    </p>}
  </div>;
}

// The champion's opponents come from the settled bracket, never a member's projections.
function defeated(race:Race,game:Race["title"]) {
  return cfpSlots(game,race.games,{}).find(s=>s.actualTeam!==game.winner)?.actualTeam;
}
export function biggestExit(race:Race) {
  return race.games.flatMap(game=>{
    if(!game.winner || game===race.title) return [];
    const lost=defeated(race,game);
    const group=race.distribution.find(d=>d.team===lost);
    return group ? [{game,group}] : [];
  }).sort((a,b)=>b.group.members.length-a.group.members.length || b.game.points-a.game.points)[0];
}
export function TurningPoint({race,logos}:Graphic) {
  const {game,group}=biggestExit(race)!;
  return <div className="road-turn">
    <div className="road-cap"><b>Bracket breaker</b><span>{cfpSourceLabel(game)}</span></div>
    <div className="road-upset">
      {[game.winner!,group.team].map((t,i)=><div key={t} style={tint(t)}>
        <Mark team={t} logos={logos}/><strong>{school(t)}</strong>
        <small>{i===0?"Advances":"Eliminated"}</small>
      </div>)}
    </div>
    <strong>{group.members.length}</strong>
    <p>{group.members.length===1?"title pick knocked out":"title picks knocked out"}</p>
    <div className="road-backing">{group.members.map(m=><span key={m.profile_id}>
      <MemberMiniAvatar displayName={m.display_name}/>{m.display_name}
    </span>)}</div>
  </div>;
}

export function TitleNight({race,logos}:Graphic) {
  const semis=race.rounds[2];
  const leaders=semis.board.filter(m=>m.rank===1);
  return <div className="road-night">
    <div className="road-cap"><b>Title night</b><span>National championship · {race.title.points} points</span></div>
    <div className="road-upset">
      {semis.matches.map(g=>{
        const team=g.winner!;
        const count=race.distribution.find(group=>group.team===team)?.members.length??0;
        return <div key={team} style={tint(team)}>
          <small>No. {CFP_SEEDS[team]}</small><Mark team={team} logos={logos}/>
          <strong>{school(team)}</strong>
          <small>{count} title {count===1?"pick":"picks"}</small>
        </div>;
      })}
    </div>
    {!!leaders.length && <><small>{leaders.length===1?"Leader at kickoff":"Shared lead at kickoff"}</small>
      <p>{leaders.map(m=>m.name).join(" + ")} · {leaders[0].points} pts</p></>}
  </div>;
}

export function Crest({team,logos}:{team:string;logos:Graphic["logos"]}) {
  return <div className="road-crest" style={tint(team)}>
    <svg viewBox="-160 -94 320 188" aria-hidden="true" fill="none">
      <g stroke="currentColor">
        {[-1,1].map(side=><g key={side} transform={`scale(${side} 1)`}>
          {[0,1,2,3,4].map(i=><path key={i} pathLength="1" style={delay(i)}
            d={`M${152-5*i} ${-63+14*i} L${101-3*i} ${-25+14*i} Q${85-3*i} ${-13+14*i} ${69-3*i} ${-13+14*i}H41`}/>)}
        </g>)}
        <circle r="71" strokeDasharray="1 5.1959" strokeWidth="7"/>
        <circle r="79" strokeDasharray="100 24.1" strokeWidth="1"/>
        <circle r="64" strokeWidth="2"/>
      </g>
    </svg>
    <Mark team={team} logos={logos}/>
  </div>;
}

export function Champions({race,logos}:Graphic) {
  const winner=race.title.winner!;
  const top=race.entrants.filter(r=>r.rank===1);
  const opponent=defeated(race,race.title);
  const route=race.games.filter(g=>g.winner===winner);
  return <div className="road-crown" style={tint(winner)}>
    <small>National champion · No. {CFP_SEEDS[winner]}</small>
    <Crest team={winner} logos={logos}/>
    <h2>{school(winner)}</h2>
    {opponent && <p>Defeated {school(opponent)}</p>}
    <div className="road-opponents" aria-label="Championship path">
      {route.map((game,i)=>{
        const team=defeated(race,game)!;
        const round=race.rounds.find(r=>r.points===game.points)!;
        return <div key={game.id} style={delay(i)}>
          <small>{round.short}</small><Mark team={team} logos={logos}/><b>W · {school(team)}</b>
        </div>;
      })}
    </div>
    {top.length>0 && <div className="road-medals">
      <small>The HQ · {top.length>1?"Co-champions":"Picks champion"}</small>
      {top.map(m=><div key={m.profile_id}>
        <MemberMiniAvatar displayName={m.display_name}/><strong>{m.display_name}</strong><b>{m.points} PTS</b>
      </div>)}
    </div>}
  </div>;
}

export function Personal({race,profileId,picks,logos}:Graphic) {
  const mine=race.entrants.find(m=>m.profile_id===profileId);
  const correct=race.games.filter(g=>g.winner&&g.winner===picks[g.id]);
  const best=correct.sort((a,b)=>b.points-a.points)[0];
  const titlePick=picks[race.title.id];
  return <div className="road-personal">
    <div className="road-cap"><b>Your road</b><span>2026–27</span></div>
    {mine && <div className="road-person">
      <MemberMiniAvatar displayName={mine.display_name}/>
      <strong>{mine.display_name}</strong><small>{mine.rank===1?(mine.tied?"Co-champion":"Champion"):"Final results"}</small>
    </div>}
    {!mine ? <p>No bracket entered.</p> : <>
      <div className="road-stats">
        <div><b>{rankText(mine)}</b>Finish</div>
        <div><b>{mine.points}/28</b>Points</div>
        <div><b>{correct.length}/{Object.keys(mine.picks).length}</b>Correct</div>
      </div>
      <div className="road-path">{race.rounds.map((r,i)=><div key={r.id} style={delay(i)}>
        <span>{r.short}</span><b>+{r.board.find(m=>m.id===profileId)?.earned}</b>
      </div>)}</div>
      {titlePick && <div className="road-call"><Mark team={titlePick} logos={logos}/><div>Your title pick<strong>{school(titlePick)} {titlePick===race.title.winner?"✓":""}</strong></div></div>}
      {best && <p className="road-note">Top scoring pick · {school(best.winner!)} in {cfpSourceLabel(best)} (+{best.points})</p>}
    </>}
  </div>;
}
