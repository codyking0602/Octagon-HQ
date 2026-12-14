import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useIdentity } from "../../identity/IdentityProvider";
import { editionLabel, highlights, type Edition, type Movement } from "./history";
import { fighterName, portraits } from "./portraits";
import { record, seen, useRankingHistory } from "./repository";
import { LatestMovement } from "./RankingMovement";
import "./reveal.css";

const modal = 'dialog[open],[aria-modal="true"],[role="dialog"]';
const busy = () => document.hidden || document.querySelector(modal)
  || document.activeElement?.matches("input,select,textarea,[contenteditable=true]");

export function RankingsReveal() {
  const history = useRankingHistory();
  const { profile, status, busy: signingIn, dialogOpen } = useIdentity();
  const location = useLocation();
  const requested = new URLSearchParams(location.search).get("rankings-reveal");
  const edition = requested ? history?.find(item => item.id === requested) : history?.[0];
  const moves = useMemo(() => edition ? highlights(edition) : [], [edition]);
  const [images, setImages] = useState<Map<string, HTMLImageElement>>();
  const [closed, setClosed] = useState(false);
  const interrupted = useRef(false);
  const member = profile?.id;

  // Observe from the first Home paint, including time spent fetching the edition.
  useEffect(() => {
    const stop = (event: Event) => {
      if (event.target instanceof Element && event.target.closest(modal)) return;
      interrupted.current = true;
    };
    const events = ["pointerdown", "keydown", "wheel", "touchstart"];
    for (const type of events) window.addEventListener(type, stop, true);
    return () => { for (const type of events) window.removeEventListener(type, stop, true); };
  }, []);

  useEffect(() => {
    if (!edition || !moves.length || images || closed || signingIn || dialogOpen || status === "error") return;
    if (!requested && (location.search || location.hash || seen(edition.id, member))) return;
    let active = true;
    let timer: number;
    const attempt = async () => {
      if (!active || (!requested && interrupted.current)) return;
      if (busy()) {
        timer = window.setTimeout(attempt, 500);
        return;
      }
      const ready = await portraits(moves);
      if (!active || busy() || (!requested && interrupted.current)) return;
      const won = await record(edition.id, "start", member);
      if (active && !busy() && (requested || (won && !interrupted.current))) setImages(ready);
    };
    timer = window.setTimeout(attempt, requested ? 50 : 1050);
    return () => { active = false; window.clearTimeout(timer); };
  }, [edition, moves, member, status, signingIn, dialogOpen, requested, location.search, location.hash, images, closed]);

  return <>
    <LatestMovement edition={history?.[0]} />
    {edition && images && !closed && <Broadcast edition={edition} moves={moves} images={images} member={member}
      onClose={() => setClosed(true)} replay={!!requested} />}
  </>;
}

function Broadcast({ edition, moves, images, member, onClose, replay }: {
  edition: Edition; moves: Movement[]; images: Map<string, HTMLImageElement>;
  member?: string; onClose: () => void; replay: boolean;
}) {
  const navigate = useNavigate();
  const dialog = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(() =>
    window.matchMedia("(prefers-reduced-motion: reduce)").matches || !images.size ? moves.length : -1);
  const move = moves[index];
  const done = index >= moves.length;
  const duration = !move ? 2850 : move.milestones.length ? 4900 : 4100;
  useLayoutEffect(() => {
    const node = dialog.current!;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    node.showModal();
    return () => { node.close(); document.body.style.overflow = previous; };
  }, []);
  useEffect(() => {
    if (done) {
      void record(edition.id, "completed", member);
      dialog.current?.querySelector("button")?.focus();
      return;
    }
    const timer = window.setTimeout(() => setIndex(i => i + 1), duration);
    return () => window.clearTimeout(timer);
  }, [done, index, duration, member, edition.id]);

  function close(rankings = false) {
    if (!done) void record(edition.id, "skipped", member);
    onClose();
    if (rankings || replay) navigate(rankings ? "/rankings" : "/", { replace: replay });
  }
  return <dialog className="rr" aria-label="The Rankings Reveal" ref={dialog}
    onCancel={event => { event.preventDefault(); close(); }}>
    <div className="rr-frame" data-debut={move && !move.previous}>
      <header><b>UFC</b><span>THE HQ &nbsp; / &nbsp; ALL-TIME</span>
        {!done && <button type="button" onClick={() => close()}>Skip <span aria-hidden="true">›</span></button>}
      </header>
      <div className="rr-track" aria-hidden="true">
        {[-1, ...moves.keys()].map(i => <i key={i} data-lit={i <= index} />)}
      </div>
      <div className="rr-body" aria-live="polite" aria-atomic="true">
        {done ? <section className="rr-wrap">
          <small>{editionLabel(edition)} &nbsp; / &nbsp; ALL-TIME</small>
          <h2>Rankings recap</h2>
          {moves.map(m => <div className="rr-line" key={m.slug}>
            <span>{fighterName(m.slug)}</span>
            <b>{m.previous && <s>#{m.previous.rank} →</s>} #{m.rank}</b>
            <Delta move={m} />
          </div>)}
          <button type="button" onClick={() => close(true)}>View Full Rankings</button>
          <button type="button" onClick={() => close()}>Continue to HQ</button>
        </section> : <div className="rr-scene" key={index} style={{ "--duration": duration + "ms" } as CSSProperties}>
          <div className="rr-cage" aria-hidden="true" />
          {move ? <Fighter move={move} image={images.get(move.slug)} /> :
            <div className="rr-title">
              <small>{editionLabel(edition)}</small>
              <h1>The<br />Rankings<br /><em>Reveal</em></h1>
              <span>UFC &nbsp; / &nbsp; ALL-TIME SERIES</span>
            </div>}
        </div>}
      </div>
      <footer><span>{move?.event ?? edition.event}</span>
        <span>{done ? "FINAL BOARD" : move ? `0${index + 1} / 0${moves.length}` : "RANKINGS UPDATE"}</span>
      </footer>
    </div>
  </dialog>;
}

function Delta({ move }: { move: Movement }) {
  const { movement, previous } = move;
  return <strong className="rr-delta" data-direction={!previous ? "new" : movement > 0 ? "up" : movement < 0 ? "down" : "even"}>
    {!previous ? "NEW" : movement ? (movement > 0 ? "▲ " : "▼ ") + Math.abs(movement) : "—"}
  </strong>;
}

function Fighter({ move, image }: { move: Movement; image?: HTMLImageElement }) {
  const { slug, previous, rank, ovr, milestones, passed } = move;
  const name = fighterName(slug);
  const other = passed[0];
  return <div className="rr-card">
    <small>{move.board === "men" ? "MEN’S" : "WOMEN’S"} ALL-TIME</small>
    <div className="rr-photo" aria-hidden="true" ref={node => {
      if (node && image && image.parentElement !== node) node.replaceChildren(image);
    }}>{!image && name.split(" ").map(w => w[0]).join("")}</div>
    <div className="rr-info">
      <small>{milestones[0] ?? (move.movement ? "Rank change" : "Rating update")}</small>
      <h2>{name}</h2>
      <div className="rr-numbers">
        <div className="rr-rank">
          <span>{previous ? "#" + previous.rank : "NR"}</span><b>#{rank}</b>
        </div>
        <Delta move={move} />
        <div className="rr-rating">{ovr}<small>OVR</small></div>
      </div>
      {other && milestones.includes("Overtake") ?
        <div className="rr-pass"><span>{fighterName(other)}</span><span>{name}</span></div>
        : <div className="rr-reason">{move.reasons[0]}</div>}
    </div>
  </div>;
}
