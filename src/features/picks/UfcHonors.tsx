import { Link } from "react-router-dom";
import { MemberMiniAvatar } from "../members/MemberMiniAvatar";
import { memberProfilePath } from "../members/memberProfilesModel";
import { ufcSeason } from "./ufcSeason";
import type { UfcLeague, UfcCareer } from "./ufcLeague";
import type { SportChampionship } from "../play/sportChampionshipRepository";
import "./ufcHonors.css";

export function Career({ player, profile = false }: {player: UfcCareer; profile?:boolean}) {
  const total = player.correct+player.incorrect;
  return <article className="ufc-career">
    <header>{profile ? <strong>Lifetime UFC Picks</strong> :
      <Link to={memberProfilePath(player.name)}><MemberMiniAvatar displayName={player.name} small/> {player.name}</Link>}
      <b>{player.titles.length} {player.titles.length===1 ? "title" : "titles"}</b></header>
    {!!player.titles.length && <div className="ufc-crowns">
      {player.titles.map(y => <Link to={"/championship/ufc?season="+y} key={y}>★ {y} Champion</Link>)}
      {player.titles.includes(ufcSeason()-1) && <strong>Defending champion</strong>}
    </div>}
    <div className="ufc-career__line">
      <span>{player.wins} wins</span><span>{player.podiums} podiums</span><span>{player.perfect} perfect cards</span>
    </div>
    <div className="ufc-career__line">
      <span>{player.correct}–{player.incorrect} picks · {total ? (100*player.correct/total).toFixed(1)+"%" : "—"}</span>
      <span>{player.hits}–{player.locks-player.hits} locks</span>
    </div>
  </article>;
}

export function UfcHomeHonors({league, year}:{league?:UfcLeague;year:number}) {
  const winners = league?.podiums.filter(p => p.place===1 && p.season===year);
  const defending = league?.podiums.filter(p => p.place===1 && p.season===year-1);
  const names = (winners?.length ? winners : defending)?.map(p => p.name).join(" + ");
  if (!names) return null;
  return <Link className="ufc-honor-line" to={"/championship/ufc?season="+year}>
    <span>★ {names} · {winners?.length ? year+" champion" : "Defending champion"}</span>
    <strong>Standings →</strong>
  </Link>;
}

export function Lifetime({league}:{league?:UfcLeague}) {
  if (!league) return <p role="status">Waiting for Picks history…</p>;
  return <>
    <h2 className="ufc-section-title">Championship history</h2>
    {[...new Set(league.podiums.map(p=>p.season))].map(year =>
      <Link key={year} className="ufc-titles" to={"/championship/ufc?season="+year}>
        <strong>{year} · Final standings →</strong>
        {league.podiums.filter(p=>p.season===year).map(p=>
          <span key={p.id}>#{p.place} {p.name} <b>{p.score}</b></span>)}
      </Link>)}
    <h2 className="ufc-section-title">Lifetime Picks</h2>
    <small>Titles use official windows. All other numbers cover the full event archive.</small>
    {league.members.map(p=><Career key={p.id} player={p}/>)}
  </>;
}

export function SeasonHighlights({data,league}:{data:SportChampionship;league?:UfcLeague}) {
  const podium = data.entries.filter(p=>p.rank<=3);
  const leader = data.entries[0];
  const defending = league?.podiums.filter(p=>p.season===data.season-1 && p.place===1);
  return <>
    {data.final && <section className="ufc-podium" aria-label="Final Championship podium">
      <small>OFFICIAL · {data.event_counts.picks} CHAMPIONSHIP EVENTS</small>
      {podium.map(p=><div key={p.profile_id} data-place={p.rank}>
        <b>0{p.rank}</b><MemberMiniAvatar displayName={p.display_name}/><strong>{p.display_name}</strong>
        <span>{p.rating}</span></div>)}
    </section>}
    {!data.final && !!defending?.length && <Link className="ufc-honor-line" to={"/championship/ufc?season="+(data.season-1)}>
      <span>★ Defending champion · {defending.map(d=>d.name).join(" + ")}</span><strong>{data.season-1} →</strong>
    </Link>}
    {!data.final && !!leader?.scenarios?.length && <details className="ufc-scenarios">
      <summary>Title scenarios · {leader.display_name}</summary>
      <p>Compare the leader’s score after missing every remaining card with the best possible challenger, including late entrants. Both totals include drops.</p>
      {leader.scenarios.map(s=><div key={s.remaining}>
        <span>{s.remaining} more {s.remaining===1 ? "card" : "cards"}</span>
        <b>{s.floor} vs {s.rival}</b><span>{s.floor>s.rival ? "Title secure" : s.floor===s.rival ? "Tiebreak" : "Still open"}</span>
      </div>)}
      <p>Only selected cards count. These scenarios assume the stated number of cards.</p>
    </details>}
    {(data.final || data.event_counts.picks>0) && <Link className="ufc-archive-link" to={"/picks?season="+data.season}>Full-year Picks archive →</Link>}
  </>;
}
