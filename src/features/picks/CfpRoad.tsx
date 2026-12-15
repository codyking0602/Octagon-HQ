import { useEffect, useMemo, useState } from "react";
import type { PostseasonSnapshot } from "./cfbPostseasonRepository";
import { cfpSlots, CFP_SEEDS, cfpSourceLabel, cfpAdvanceLabel } from "./cfpBracketPresentation";
import { cfpRace, rankText } from "./cfpRace";
import { CfpShow, type Show } from "./CfpShow";
import { Champions, Mark, Personal, RoundGraphic, Split, TitleVotes, school, tint, type Graphic } from "./CfpGraphics";
import { CfpStandings } from "./CfpStandings";
import { PostseasonGroupPicks } from "./PostseasonGroupPicks";
import { ChampionshipMarket, PostseasonMarket } from "./PostseasonMarket";
import "./cfpRoad.css";

const dateLabel=new Intl.DateTimeFormat("en-US",{month:"short",day:"numeric",hour:"numeric",minute:"2-digit",timeZone:"America/Chicago"});
const labels=["Picks","Race","Bracket","Replays"];

// Trace the official feeders back from the final, so a schedule change
// cannot connect the wrong opener to a quarterfinal.
function RoadMap({data,active,select}:{data:Graphic;active:number;select:(index:number)=>void}) {
  const {race,picks,logos}=data;
  const columns=[ [race.title] ];
  for (let i=0;i<3;i++) {
    const feeders=columns[0].flatMap(g=>[g.from_a,g.from_b]).filter(Boolean);
    columns.unshift(feeders.map(id=>race.games.find(g=>g.id===id)!));
  }
  return <div className="road-map">
    <div className="road-stages" role="group" aria-label="Playoff rounds">
      <svg viewBox="0 0 400 160" preserveAspectRatio="none" aria-hidden="true">
        <path d="M50 20H200V60H50 M50 100H200V140H50 M200 40H300V120H200 M300 80H350"/>
      </svg>
      {columns.map((matches,i)=>{
        const r=race.rounds[i];
        const settled=matches.filter(g=>g.winner).length;
        return <button key={r.id} type="button" aria-pressed={active===i} onClick={()=>select(i)}
          aria-label={r.label+" · "+settled+" of "+matches.length+" final"}>
          {r.short}
          <span className="road-nodes">
            {matches.map(g=>{
              const pick=picks[g.id],team=g.winner||pick;
              const hit=g.winner && pick ? pick===g.winner : null;
              return <span key={g.id} data-pending={!g.winner}>
                {team ? <Mark team={team} logos={logos}/> : "?"}
                {hit!==null && <b data-hit={hit}>{hit?"✓":"×"}</b>}
              </span>;
            })}
          </span>
          <small>{r.closed?"Final":settled+"/"+matches.length}</small>
        </button>;
      })}
    </div>
    <div className="road-key">Winners · Faded marks show your picks <b>✓ Hit</b> <b>× Miss</b></div>
  </div>;
}

function Bracket({data,now,play}:{data:Graphic;now:number;play:(show:Show)=>void}) {
  const {race,picks,logos}=data;
  const [choice,select]=useState<number|null>(null);
  const active=choice??(race.complete?3:race.rounds.findIndex(r=>!r.closed));
  const round=race.rounds[active];
  return <>
    <RoadMap data={data} active={active} select={select}/>
    {round.closed && <div className="road-summary"><RoundGraphic {...data} round={round}/>
      <button type="button" className="road-watch" onClick={()=>play(active)}><i aria-hidden="true"/>Replay {round.label.toLowerCase()}</button>
    </div>}
    {round.matches.map(game=>{
      const slots=cfpSlots(game,race.games,picks);
      const pick=picks[game.id];
      const changed=slots.some(s=>s.actualTeam!==s.team);
      const teams=slots.map(s=>s.actualTeam);
      return <article className="road-game" key={game.id}>
        <div className="road-cap"><b>{cfpSourceLabel(game)}</b><span>{game.winner?"Final":dateLabel.format(Date.parse(game.kickoff_at))+" CT"}</span></div>
        {slots.map(({actualTeam:t,from},i)=>
          <div className="road-team" key={i} data-won={!!t && game.winner===t} style={t?tint(t):undefined}>
            {t ? <><Mark team={t} logos={logos}/><span>#{CFP_SEEDS[t]}</span><strong>{school(t)}</strong>
              {t===game.winner && <b>WINNER</b>}</> : <small>Winner of {from}</small>}
          </div>)}
        <div className="road-prediction">
          {changed && slots.every(s=>s.team) && <small>Your matchup · {slots.map(s=>school(s.team!)).join(" vs ")}</small>}
          <div className="road-pair"><b>{pick?"Your pick · "+school(pick):"No pick"}</b>
            {pick && game.winner ? <strong data-hit={pick===game.winner}>{pick===game.winner?"✓ +"+game.points+(game.points===1?" pt":" pts"):"Miss"}</strong>
            : <span>{game.points} {game.points===1?"pt":"pts"}</span>}
          </div>
        </div>
        <PostseasonMarket game={game} teams={teams} now={now}/>
        {game.points!==8 && <div className="road-next">{game.winner?school(game.winner):"Winner"} → {cfpAdvanceLabel(game,race.games)}</div>}
      </article>;
    })}
  </>;
}

type Props={snapshot:PostseasonSnapshot;profileId:string;visible:boolean;retry:()=>void;stale:boolean};
export function CfpRoad({snapshot,profileId,visible,retry,stale}:Props) {
  const race=useMemo(()=>cfpRace(snapshot),[snapshot]);
  const [show,play]=useState<Show|null>(null);
  const [choice,select]=useState<number|null>(null);
  const now=Date.parse(snapshot.server_now);
  useEffect(()=>{ if(!visible) play(null); },[visible]);
  if (!race) return <section className="cfb-postseason" aria-label="2026–27 CFP Bracket Challenge">
    <p role="status">Waiting for verified bracket results and entries.</p>
    <button type="button" onClick={retry}>Retry</button>
  </section>;
  const data={race,profileId,logos:snapshot.logos,picks:snapshot.picks};
  const {games,rounds,entrants,complete,pending}=race;
  const settled=games.length-pending.length;
  const last=rounds.filter(r=>r.closed).length-1;
  const me=entrants.find(r=>r.profile_id===profileId);
  const active=choice??(!settled?0:1);
  const action:Show=complete?"recap":last>=0?last:"reveal";
  const teams=games.flatMap(g=>[g.team_a,g.team_b]).filter((t):t is string=>!!t);
  const alive=teams.filter(t=>!games.some(g=>g.winner && g.winner!==t &&
    cfpSlots(g,games,snapshot.picks).some(s=>s.actualTeam===t)));
  const latest=games.filter(g=>g.winner).sort((a,b)=>Date.parse(b.kickoff_at)-Date.parse(a.kickoff_at))[0];
  const titlePick=me?.picks[race.title.id];
  return <section className="cfb-postseason road" aria-label="2026–27 CFP Bracket Challenge">
    {stale && <div className="cfb-postseason__retry" role="status">Showing last saved data.<button type="button" onClick={retry}>RETRY</button></div>}
    <header className="road-hero">
      <img src="/assets/football/postseason/2026/cfp-owner.webp" alt="CFP Bracket — 2026 championship trophy"/>
      <div>
        <small>CFP &nbsp; / &nbsp; 2026–27</small>
        <h2>{complete?<>The road<br/>ends here</>:<>The road<br/>to the title</>}</h2>
        <button type="button" onClick={()=>play(action)}><i aria-hidden="true"/>{complete?"Title recap":last>=0?rounds[last].label+" recap":"Picks reveal"}</button>
      </div>
      <footer><b>{complete?"FINAL":!settled?"BRACKETS LOCKED":alive.length+" TEAMS LEFT"}</b>
        <span>{settled?settled+" / 11 final":entrants.length+" entries"} &nbsp; · &nbsp; 28 pts</span></footer>
    </header>
    {!!me ? <div className="road-strip">
      {titlePick && <Mark team={titlePick} logos={snapshot.logos}/>}
      <div><small>Your champion</small><strong>{titlePick?school(titlePick):"No pick"}</strong></div>
      <div><small>{settled?"Rank":"Picks"}</small><strong>{settled?rankText(me):Object.keys(me.picks).length+"/11"}</strong></div>
      <div><small>{complete?"Score":"Pts / Max"}</small><strong>{me.points} / {complete?28:me.maximum}</strong></div>
    </div> : <p className="road-note">No bracket entered · Follow the group below.</p>}
    <div className="road-nav" role="group" aria-label="Tournament coverage">
      {labels.map((label,i)=><button key={label} type="button" aria-pressed={active===i} onClick={()=>select(i)}>{label}</button>)}
    </div>
    {active===0 && <>
      <TitleVotes {...data}/><Split {...data}/>
    </>}
    {active===1 && <>
      {complete ? <Champions {...data}/> : latest && pending.length>1 ?
        <div className="road-call road-latest"><Mark team={latest.winner!} logos={snapshot.logos}/>
          <div>{cfpSourceLabel(latest)} · Final<strong>{school(latest.winner!)} → {cfpAdvanceLabel(latest,games)}</strong></div>
        </div>:null}
      <CfpStandings {...data}/>
      {complete && <Personal {...data}/>}
    </>}
    {active===2 && <Bracket data={data} now={now} play={play}/>}
    {active===3 && <div className="road-library">
      <button type="button" onClick={()=>play("reveal")}><b>01</b> Group picks reveal <i aria-hidden="true"/></button>
      {rounds.map((r,i)=>r.closed && <button type="button" key={r.id} onClick={()=>play(i)}>
        <b>0{i+2}</b>{r.label} recap <i aria-hidden="true"/>
      </button>)}
      {complete && <button type="button" onClick={()=>play("recap")}><b>06</b> The road ends here <i aria-hidden="true"/></button>}
      {last>=0 && <RoundGraphic {...data} round={rounds[last]}/>}
    </div>}
    <div className="surface-card cfb-postseason__overview">
      <PostseasonGroupPicks tab="cfp" games={games} standings={entrants} profileId={profileId} myPicks={snapshot.picks} serverNow={now}/>
    </div>
    {!complete && <ChampionshipMarket odds={snapshot.championship_odds} now={now} eligible={alive}/>}
    {show!==null && visible && <CfpShow show={show} data={data} close={()=>play(null)}/>}
  </section>;
}
