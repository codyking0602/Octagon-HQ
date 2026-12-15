import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useIdentity } from "../../identity/IdentityProvider";
import { editionLabel, broadcastMoves, broadcastBoards, resolveBroadcast, type BroadcastEdition, type BroadcastMove } from "./history";
import { fighterName, portraits } from "./portraits";
import { record, seen, useRevealBroadcasts, useRevealDraft } from "./repository";
import "./reveal.css";

const modal = 'dialog[open],[aria-modal="true"],[role="dialog"]';
const busy = () => document.hidden || document.querySelector(modal)
  || document.activeElement?.matches("input,select,textarea,[contenteditable=true]");

export function RankingsReveal() {
  const { profile, status, busy: signingIn, dialogOpen } = useIdentity();
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const requested = params.get("rankings-reveal");
  const previewToken = params.get("rankings-preview");
  const member = profile?.id;
  // Only an authenticated member on plain Home is eligible for automatic playback.
  // Explicit replay and owner preview remain independent of the once-per-member claim.
  const automatic = Boolean(member && !location.search && !location.hash);
  const history = useRevealBroadcasts(Boolean(requested) || automatic);
  const preview = useRevealDraft(Boolean(previewToken && profile?.canControlPicks), profile?.id);
  const previewEdition = previewToken && preview.data?.token === previewToken && profile?.canControlPicks ? preview.data.edition : undefined;
  const edition = previewEdition ?? (automatic ? history?.[0] : resolveBroadcast(history, requested));
  const moves = useMemo(() => edition ? broadcastMoves(edition) : [], [edition]);
  const [images, setImages] = useState<Map<string, HTMLImageElement>>();
  const [closed, setClosed] = useState(false);

  useEffect(() => {
    if (!edition || !moves.length || images || closed || signingIn || dialogOpen || status === "error") return;
    if (automatic && seen(edition.id, member)) return;
    let active = true;
    let timer: number;
    let prepared: Map<string, HTMLImageElement> | undefined;
    let claimed = false;
    const attempt = async () => {
      if (!active) return;
      if (busy()) { timer = window.setTimeout(attempt, 500); return; }
      prepared ??= await portraits(moves);
      if (!active) return;
      if (busy()) { timer = window.setTimeout(attempt, 500); return; }
      if (!previewEdition && !claimed) {
        const won = await record(edition.id, "start", member);
        if (!active || (automatic && !won)) return;
        claimed = true;
      }
      if (busy()) { timer = window.setTimeout(attempt, 500); return; }
      setImages(prepared);
    };
    timer = window.setTimeout(attempt, automatic ? 1050 : 50);
    return () => { active = false; window.clearTimeout(timer); };
  }, [edition, moves, member, status, signingIn, dialogOpen, images, closed, previewEdition, automatic]);

  return edition && images && !closed ? <Broadcast edition={edition} moves={moves} images={images} member={member}
    onClose={() => setClosed(true)} preview={!!previewEdition} /> : null;
}

function Broadcast({ edition, moves, images, member, onClose, preview }: {
  edition: BroadcastEdition; moves: BroadcastMove[]; images: Map<string, HTMLImageElement>;
  member?: string; onClose: () => void; preview: boolean;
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
      if (!preview) void record(edition.id, "completed", member);
      dialog.current?.querySelector("button")?.focus();
      return;
    }
    const timer = window.setTimeout(() => setIndex(i => i + 1), duration);
    return () => window.clearTimeout(timer);
  }, [done, index, duration, member, edition.id, preview]);

  function close(rankings = false) {
    if (!done && !preview) void record(edition.id, "skipped", member);
    onClose();
    navigate(rankings || preview ? "/rankings" : "/", { replace: true });
  }
  return <dialog className="rr" aria-label="The Rankings Reveal" ref={dialog}
    onCancel={event => { event.preventDefault(); close(); }}>
    <div className="rr-frame" data-debut={move && !move.previous} data-skcs={move?.board === "skcs"} data-combined={!!edition.skcs?.length}>
      <header><b>UFC</b><span>THE HQ &nbsp; / &nbsp; {move?.board === "skcs" ? "SKCS" : move ? "ALL-TIME" : broadcastBoards(edition)}</span>
        {!done && <button type="button" onClick={() => close()}>Skip <span aria-hidden="true">›</span></button>}
      </header>
      <div className="rr-track" aria-hidden="true">
        {[-1, ...moves.keys()].map(i => <i key={i} data-lit={i <= index} />)}
      </div>
      <div className="rr-body" aria-live="polite" aria-atomic="true">
        {done ? <section className="rr-wrap">
          <small>{editionLabel(edition)} &nbsp; / &nbsp; {broadcastBoards(edition)}</small>
          <h2>Rankings recap</h2>
          {moves.map(m => <div className="rr-line" key={m.board + ":" + m.slug}>
            <span>{fighterName(m.slug)}{m.board === "skcs" && <small className="rr-recap-board">SKCS</small>}</span>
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
              <span>UFC &nbsp; / &nbsp; {broadcastBoards(edition)}</span>
            </div>}
        </div>}
      </div>
      <footer><span>{move?.event ?? edition.event}</span>
        <span>{done ? "FINAL BOARD" : move ? `0${index + 1} / 0${moves.length}` : "RANKINGS UPDATE"}</span>
      </footer>
    </div>
  </dialog>;
}

function Delta({ move }: { move: BroadcastMove }) {
  const { movement, previous } = move;
  return <strong className="rr-delta" data-direction={!previous ? "new" : movement > 0 ? "up" : movement < 0 ? "down" : "even"}>
    {!previous ? "NEW" : movement ? (movement > 0 ? "▲ " : "▼ ") + Math.abs(movement) : "—"}
  </strong>;
}

function Fighter({ move, image }: { move: BroadcastMove; image?: HTMLImageElement }) {
  const { slug, previous, rank, milestones, passed } = move;
  const name = fighterName(slug);
  const other = passed[0];
  return <div className="rr-card">
    <small>{move.board === "skcs" ? "SHANE KING’S CONTENDER SERIES" : (move.board === "men" ? "MEN’S" : "WOMEN’S") + " ALL-TIME"}</small>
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
        {move.board !== "skcs" && <div className="rr-rating">{move.ovr}<small>OVR</small></div>}
      </div>
      {other && milestones.includes("Overtake") ?
        <div className="rr-pass"><span>{fighterName(other)}</span><span>{name}</span></div>
        : <div className="rr-reason">{move.reasons[0]}</div>}
    </div>
  </div>;
}
