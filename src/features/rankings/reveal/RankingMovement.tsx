import { Link } from "react-router-dom";
import type { RankingFighter } from "../rankingModel";
import { headline, editionLabel, highlights, type Edition, type Movement } from "./history";
import { fighterName } from "./portraits";
import { useRankingHistory } from "./repository";
import "./movement.css";

export function LatestMovement({ edition }: { edition?: Edition }) {
  if (!edition) return null;
  const [lead, second] = highlights(edition);
  if (!lead && !("skcs" in edition && Array.isArray(edition.skcs) && edition.skcs.length)) return null;
  return <Link className="ranking-replay" to={`/?rankings-reveal=${edition.id}`}
    aria-label={`Replay Rankings Reveal · ${edition.event} · ${lead ? headline(lead, fighterName) : "SKCS"}`}>
    <div>
      <small>{editionLabel(edition)} &nbsp; / &nbsp; HQ Rankings</small>
      <strong>{lead ? headline(lead, fighterName) : "SKCS Rankings Reveal"}</strong>
      {second && <span>{headline(second, fighterName)}</span>}
    </div>
    <b><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16l13-8z" /></svg>Replay</b>
  </Link>;
}

export function RankChange({ change }: { change?: Movement }) {
  if (!change || (change.previous && !change.movement)) return null;
  if (!change.previous) return <small className="rank-move is-new">NEW</small>;
  const up = change.movement > 0;
  return <small className={`rank-move ${up ? "is-up" : "is-down"}`}
    title={`#${change.previous.rank} → #${change.rank}`}>
    {up ? "▲" : "▼"}{Math.abs(change.movement)}
  </small>;
}

function Trend({ points }: { points: number[] }) {
  const best = Math.min(...points);
  const span = Math.max(...points) - best;
  if (points.length < 2 || !span) return null;
  const xy = points.map((rank, i) => [6 + 108 * i / (points.length - 1), 6 + 28 * (rank - best) / span]);
  return <svg className="rank-trend" viewBox="0 0 120 40" role="img"
    aria-label={`Published placements, oldest first: ${points.map(p => "#" + p).join(", ")}`}>
    <polyline fill="none" stroke="currentColor" strokeWidth="2" points={xy.map(p => p.join(",")).join(" ")} />
    {xy.map(([x, y]) => <circle key={x} cx={x} cy={y} r="3.5" fill="currentColor" />)}
  </svg>;
}

export function FighterRankingHistory({ fighter }: { fighter: RankingFighter }) {
  const history = useRankingHistory();
  if (!history?.length) return null;
  const changes = history.flatMap(edition => edition.changes.filter(m => m.slug === fighter.slug).reverse());
  const first = changes.at(-1)?.previous;
  const points = changes.map(move => move.rank).reverse();
  if (first) points.unshift(first.rank);
  return <section className="surface-card fighter-ranking-history" aria-label="Published HQ rankings">
    <header><div><h2>HQ ranking history</h2><p>Published placements since Dec 2026</p></div>
      <Trend points={points} />
    </header>
    {!changes.length && <p>No changes recorded · #{fighter.rank} · {fighter.ovr} OVR</p>}
    {changes.map(({ event, rank, previous, ovr, reasons, passed, passedBy, milestones }, index) => (
      <article key={index}>
        <div>
          <small>{event}</small>
          <strong>{previous ? `#${previous.rank} → #${rank}` : `Debut at #${rank}`}</strong>
          <span>{previous && previous.ovr !== ovr ? `${previous.ovr} → ` : ""}{ovr} OVR</span>
        </div>
        {milestones.length > 0 && <b>{milestones[0]}</b>}
        <p>{reasons.join(" · ")}</p>
        {passed.length > 0 && <p>Passed {passed.map(fighterName).join(", ")}</p>}
        {passedBy.length > 0 && <p>Passed by {passedBy.map(fighterName).join(", ")}</p>}
      </article>
    ))}
  </section>;
}
