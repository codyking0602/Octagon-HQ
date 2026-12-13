import type {CSSProperties} from "react";
import {NBA_TEAM_BY_ID} from "./nbaFutures";
import {NbaTeamMark,nbaTeamColor} from "./nbaTeamBranding";
import {
  CUP_BRACKET_DISPLAY_SLOTS,CUP_GROUPS,CUP_GROUP_WINNERS,
  cupBracketOptions,cupCorrectGroups,cupWildcardCount,
  type CupBracketPicks,
} from "./nbaCup2026";
import type {cupStandings} from "./nbaCupStandings";
import "./nbaCupConclusion.css";

function Mark({id}:{id:string}){
  const team=NBA_TEAM_BY_ID.get(id);
  return team?<NbaTeamMark team={team}/>:null;
}

type Props={
  results:Required<CupBracketPicks>;
  scores?:Record<string,number>;
  standings:ReturnType<typeof cupStandings>;
  profileId?:string;
  loading:boolean;
  failed:boolean;
};

export function NbaCupConclusion({results,scores,standings,profileId,loading,failed}:Props){
  const champion=results.F;
  const opponent=champion===results.ES?results.WS:results.ES;
  const rows=failed||loading?[]:standings;
  const leaders=rows.filter(row=>row.total===rows[0].total);
  const mine=rows.find(row=>row.profile_id===profileId);
  return <section className="cup-final" aria-label="NBA Cup results">
    <header className="cup-final__banner" style={{"--winner":nbaTeamColor(champion)} as CSSProperties}>
      <div className="cup-final__title">
        <span>2026 NBA CUP · CHAMPIONS</span>
        <h1>{NBA_TEAM_BY_ID.get(champion)?.name}</h1>
      </div>
      <div className="cup-final__score">
        <Mark id={champion}/>{champion} <b>{scores?.[champion]}</b>
        <small>{scores?"FINAL":"DEF."}</small>
        <b>{scores?.[opponent]}</b> {opponent}<Mark id={opponent}/>
      </div>
    </header>
    {failed?<p role="alert">Final standings unavailable. Reload to try again.</p>
      :loading?<p role="status">Loading final standings…</p>
      :!rows.length?<p>No picks were submitted.</p>:<>
      <div className="cup-final__winner">
        <svg aria-hidden="true" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
          <path d="M6 3h12v5c0 5-3 8-6 8s-6-3-6-8zM6 5H2q0 7 6 7m10-7h4q0 7-6 7m-4 4v5m-5 0h10"/>
        </svg>
        <div><small>THE HQ · PICKS {leaders.length>1?"CO-CHAMPIONS":"CHAMPION"}</small>
          <strong>{leaders.map(row=>row.display_name).join(" & ")}</strong>
        </div>
        <b>{leaders[0].total} <small>PTS</small></b>
      </div>
      {mine?<div className="cup-final__mine" aria-label="Your performance">
        <div><b>{mine.rank}</b>YOUR RANK</div>
        <div><b>{mine.total}</b>POINTS</div>
        <div><b>{cupCorrectGroups(mine.picks)}/{CUP_GROUPS.length}</b>GROUPS</div>
        <div><b>{CUP_BRACKET_DISPLAY_SLOTS.filter(slot=>mine.bracket[slot]===results[slot]).length}/{CUP_BRACKET_DISPLAY_SLOTS.length}</b>KNOCKOUT</div>
      </div>:null}
      <div className="cup-final__board">
        <h2>FINAL STANDINGS</h2>
        <div className="cup-final__row cup-final__labels"><span>#</span><span>MEMBER</span><span>TITLE PICK</span><span>PTS</span></div>
        {rows.map(row=><details key={row.profile_id}>
          <summary className="cup-final__row">
            <b>{row.rank}</b>
            <strong>{row.display_name}{row===mine?<small> YOU</small>:null}</strong>
            <span className={row.bracket.F===champion?"cup-result-win":""}>
              {row.bracket.F?<><Mark id={row.bracket.F}/>{row.bracket.F}{row.bracket.F===champion?" ✓":""}</>:"No pick"}
            </span>
            <b>{row.total}</b>
          </summary>
          <div className="cup-final__breakdown">
            <div>Groups · {cupCorrectGroups(row.picks)} correct · {cupWildcardCount(row.picks)} WC <b>{row.group} PTS</b></div>
            <div>Group<span>Pick / Winner</span></div>
            {CUP_GROUPS.map(g=><div key={g.id}>{g.name}<span>{row.picks[g.id]??"—"} / {CUP_GROUP_WINNERS[g.id]}</span></div>)}
            <div>Knockout · Pick / Winner <b>{row.knockout} PTS</b></div>
            {CUP_BRACKET_DISPLAY_SLOTS.map(slot=><div key={slot}>{cupBracketOptions(slot,results).join(" vs ")}
              <span className={row.bracket[slot]===results[slot]?"cup-result-win":""}>{row.bracket[slot]??"—"} / {results[slot]}</span></div>)}
          </div>
        </details>)}
      </div>
    </>}
    <details className="nba-cup__group-history">
      <summary className="nba-cup__locked-section-heading"><h2>KNOCKOUT RESULTS</h2><small>7 FINAL <span aria-hidden="true">⌄</span></small></summary>
      <div className="cup-final__breakdown">{CUP_BRACKET_DISPLAY_SLOTS.map(slot=>
        <div key={slot}>{slot==="F"?"Final":slot==="ES"||slot==="WS"?"Semi":"Quarter"} · {cupBracketOptions(slot,results).join(" vs ")}
          <b>{NBA_TEAM_BY_ID.get(results[slot])?.name}</b></div>)}</div>
    </details>
  </section>;
}
