import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { shareCanonicalDestination } from "../../app/nativeShare";
import { FighterPhoto } from "../rankings/FighterPhoto";
import { awards, finalBoard, outlook, review, reviewStats, timeline } from "./skcs2026Review";
import { skcs2026Released, skcs2026ReviewVisible } from "./skcsReviewRelease";
import "../../styles/skcs-review.css";

const chapters = ["Opening", "By the numbers", "The year in motion", ...awards.map(a => a.title), "The 2026 board", "2027 prospect to watch", "Closing"];
const stats = reviewStats();
export const skcsChapterDurations = [8500, 15000, 30000, 12500, 12500, 12500, 17000, 17000, 23000, 12500, 0] as const;
const cover = "/assets/skcs/2026-year-in-review.jpeg";
const dateLabel = (date: string) => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(date + "T00:00:00Z"));

const storyBeats = [
  { date: "2026-07-30", label: "The beginning", title: "Four names. One vision.", copy: "Shane’s inaugural ranked board featured Gable Steveson at #1, Fatima Kline at #2, Abdul Rakhman Yakhyaev at #3 and Daniil Donchenko at #4." },
  { date: "2026-08-12", label: "The arrival", title: "Salkilld enters at #2.", copy: "After submitting Mateusz Gamrot in August, Quillan Salkilld joined the board just behind its original leader." },
  { date: "2026-09-21", label: "The turning point", title: "A new name at the top.", copy: "Steveson’s loss to Sean Sharaf reshaped the rankings. Salkilld took #1, while Raul Rosas Jr. joined at #4 before rising to #2 later that month." },
  { date: "2026-10-04", label: "The next wave", title: "The board gets deeper.", copy: "Damian Pinas joined at #7 as Ateba Gautier fell to #9. Alice Pereira arrived at #11 a week later, bringing the board to eleven prospects." },
  { date: "2026-10-26", label: "The validation", title: "An early call pays off.", copy: "Yakhyaev’s statement win over Nikita Krylov moved him to #2, reinforcing the high ranking Shane gave him in July." },
  { date: "2026-12-13", label: "The closing stretch", title: "Pinas makes his move.", copy: "A fourth first-round UFC stoppage propelled Pinas from #7 to #4. Salkilld remained on top of an eleven-fighter board." },
] as const;

export function Skcs2026Reveal({ released = skcs2026Released }: { released?: boolean }) {
  const [step, setStep] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [paused, setPaused] = useState(() => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false);
  const [message, setMessage] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const scene = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const interacted = useRef(false);
  const exit = useNavigate();
  const award = awards[step - 3];
  const last = chapters.length - 1;
  const boardStep = awards.length + 3;
  const duration = skcsChapterDurations[step] ?? 0;
  function navigate(index: number) {
    interacted.current = true;
    setElapsed(0);
    setMessage("");
    setStep(Math.max(0, Math.min(last, index)));
  }
  useLayoutEffect(() => {
    const node = dialog.current!;
    if (typeof node.showModal === "function") node.showModal();
    else node.setAttribute("open", "");
    const media = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const motion = () => { if (media?.matches) setPaused(true); };
    const visibility = () => { if (document.hidden) setPaused(true); };
    media?.addEventListener?.("change", motion);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      media?.removeEventListener?.("change", motion);
      document.removeEventListener("visibilitychange", visibility);
      if (typeof node.close === "function") node.close();
      else node.removeAttribute("open");
    };
  }, []);
  useLayoutEffect(() => {
    if (scene.current) scene.current.scrollTop = 0;
    if (interacted.current) heading.current?.focus({ preventScroll: true });
  }, [step]);
  useEffect(() => {
    if (paused || !duration) return;
    let previous = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const delta = now - previous;
      previous = now;
      setElapsed(value => value + delta);
    }, 100);
    return () => window.clearInterval(timer);
  }, [step, paused, duration]);
  useEffect(() => {
    if (paused || !duration) return;
    if (elapsed >= duration) {
      setElapsed(0);
      setStep(current => Math.min(last, current + 1));
      return;
    }
    const node = scene.current;
    if (node && node.scrollHeight > node.clientHeight) {
      const ratio = Math.min(1, Math.max(0, (elapsed / duration - .18) / .65));
      node.scrollTop = (node.scrollHeight - node.clientHeight) * ratio;
    }
  }, [elapsed, paused, duration, last]);
  async function share() {
    setPaused(true);
    const result = await shareCanonicalDestination({
      destination: { kind: "skcs-2026-review" },
      title: "Shane King’s Contender Series · 2026 Year in Review",
      text: "11 prospects. 24 wins. 3 losses. Spot the talent. Follow the rise.",
    });
    setMessage(result === "copied" ? "Review link copied" : result === "unavailable" ? "Sharing unavailable" : "");
  }
  const metrics = [
    [stats.appearances, "UFC fights"], [stats.winRate, "Win rate"],
    [stats.finishes, "Finishing wins"], [stats.finishRate, "Finish rate"],
    [stats.koTkoWins, "KO / TKO wins"], [stats.submissionWins, "Submission wins"],
    [stats.firstRoundWins, "First-round wins"], [stats.undefeatedFighters, "Undefeated in 2026"],
    [stats.prospects, "Prospects"], [stats.officialRankedFighters, "UFC ranked"],
  ];
  const title = step === 0 ? "2026 Year in Review" : step === last ? "Until next year." : chapters[step];
  return (
    <dialog ref={dialog} className="skcs-review skcs-film" aria-label="SKCS 2026 year in review"
      data-paused={paused} onCancel={event => { event.preventDefault(); exit("/fighters-to-watch"); }}>
      <header className="skcs-review__masthead">
        <span>SKCS <b> / 2026</b></span>
        {released && <button type="button" onClick={share} aria-label="Share review">Share ↗</button>}
        <Link className="skcs-film__close" to="/fighters-to-watch" aria-label="Close review">×</Link>
      </header>
      <div className="skcs-review__progress" aria-label={`Chapter ${step + 1} of ${chapters.length}`}>
        {chapters.map((chapter, index) => <button type="button" key={chapter}
          aria-label={`Go to ${chapter}`} aria-current={index === step ? "step" : undefined}
          onClick={() => navigate(index)}><i style={{ transform: `scaleX(${index < step || step === last ? 1 : index === step ? Math.min(1, elapsed / duration) : 0})` }} /></button>)}
      </div>
      <main ref={scene} className="skcs-film__viewport" onWheel={() => setPaused(true)} onTouchMove={() => setPaused(true)}>
      <article key={step} data-scene={step} className={`skcs-review__chapter ${step === 0 || step === last ? "skcs-review__chapter--cover" : ""}`}>
        {(!released || step === 0) && <p className="skcs-review__notice">{released ? "2026 review · data through " : "Preview · data through "}{dateLabel(review.asOf)}, 2026{released ? "" : " · not published"}</p>}
        <h1 ref={heading} tabIndex={-1}>{title}</h1>
        {step === 0 && <>
          <img className="skcs-review__opening-art" src={cover} width={1405} height={736} alt="Shane King’s Contender Series — 2026 Year in Review: 11 prospects, 24 wins, 3 losses." decoding="async" />
          <p className="skcs-review__lead">The board. The breakthroughs. The calls that paid off.</p>
          <p>Eleven prospects and a year of scouting, setbacks and statement performances.</p>
        </>}
        {step === 1 && <>
          <div className="skcs-review__record"><strong>{stats.wins}–{stats.losses}</strong><span>COMBINED 2026 UFC RECORD</span></div>
          <div className="skcs-review__winbar" aria-hidden="true"><i style={{ width: stats.winRate }} /></div>
          <div className="skcs-review__metrics">{metrics.map(([value, label]) => <div key={label}><strong>{value}</strong><span>{label}</span></div>)}</div>
          <p className="skcs-review__footnote">Calendar-year UFC fights, including before SKCS entry. Finish rate is finishing wins divided by wins. Official UFC ranks observed {dateLabel(review.asOf)}.</p>
        </>}
        {step === 2 && <>
          <p className="skcs-review__lead">From four names to eleven. Six moments that shaped the inaugural season.</p>
          <ol className="skcs-review__story" aria-label="Six turning points">
            {storyBeats.map(beat => <li key={beat.date}>
              <div className="skcs-review__story-date"><time dateTime={beat.date}>{dateLabel(beat.date)}</time><span>{beat.label}</span></div>
              <h2>{beat.title}</h2><p>{beat.copy}</p>
            </li>)}
          </ol>
          <details className="skcs-review__history" onToggle={event => { if (event.currentTarget.open) setPaused(true); }}>
            <summary>View all {timeline.length} ranking updates</summary>
            <ol className="skcs-review__timeline">{timeline.map(snapshot => <li key={snapshot.commit}>
              <time dateTime={snapshot.date}>{dateLabel(snapshot.date)}</time>
              <div><strong>{snapshot.leader} · #1</strong>
                {snapshot.additions.length > 0 && <p>Added: {snapshot.additions.join(", ")}</p>}
                {snapshot.moves.length > 0 && <p>{snapshot.moves.map(move => `${move.name} #${move.from} → #${move.to}`).join(" · ")}</p>}
              </div>
            </li>)}</ol>
          </details>
        </>}
        {award && <>
          <div className="skcs-review__award-hero"><FighterPhoto name={award.fighter.name} src={award.fighter.photo} />{award.opponent && <FighterPhoto name={award.opponent} src="/assets/fighters/raoni-barcelos-spotlight.webp" />}</div>
          <p className="skcs-review__award-label">2026 AWARD RECIPIENT</p>
          <h2>{award.fighter.name}{award.opponent ? <span> vs. {award.opponent}</span> : null}</h2>
          <div className="skcs-review__statline">{award.stat}</div>
          <h3>{award.headline}</h3><p>{award.body}</p>
          {award.fighterId === "abdul-rakhman-yakhyaev" && <div className="skcs-review__scouting" aria-label="Scouting call milestones">
            <div><strong>#3</strong><span>JUL 30 · INAUGURAL BOARD</span></div>
            <div><strong>Krylov</strong><span>OCT 24 · STATEMENT WIN</span></div>
            <div><strong>#2</strong><span>DEC 13 · SKCS BOARD</span></div>
          </div>}
          {award.fighterId === "raul-rosas-jr" && <a className="skcs-film__watch" href="https://youtu.be/pRLv9tnvbRA?is=l04QSmMZJsQMMTzM" target="_blank" rel="noreferrer" onClick={() => setPaused(true)}>▶ Watch Fight of the Year</a>}
          <a className="skcs-review__source" onClick={() => setPaused(true)} href={award.fighter.source} target="_blank" rel="noreferrer">Official UFC fight history ↗</a>
        </>}
        {step === boardStep && <>
          <p className="skcs-review__lead">2026 board at the review cutoff · movement since each prospect’s first published rank.</p>
          <ol className="skcs-review__board">{finalBoard.map(f => <li key={f.id}>
            <b>#{f.rank}</b><FighterPhoto name={f.name} src={f.photo} />
            <div><strong>{f.name}</strong><small>{f.wins}–{f.losses} UFC in 2026 · {f.finishes} {f.finishes === 1 ? "finish" : "finishes"}</small></div>
            <span className="skcs-review__movement" data-direction={f.movement > 0 ? "up" : f.movement < 0 ? "down" : "same"} aria-label={f.movement === 0 ? "No net rank change" : `${Math.abs(f.movement)} places ${f.movement > 0 ? "up" : "down"}`}>{f.movement > 0 ? "↑" + f.movement : f.movement < 0 ? "↓" + Math.abs(f.movement) : "—"}</span>
          </li>)}</ol>
          <p className="skcs-review__footnote">New entries can move an existing prospect down even after a winning year. Movement is not a rating of ability.</p>
        </>}
        {step === boardStep + 1 && <>
          <div className="skcs-review__award-hero"><FighterPhoto name={outlook.fighter.name} src={outlook.fighter.photo} /></div>
          <p className="skcs-review__award-label">THE NEXT CHAPTER</p>
          <h2>{outlook.fighter.name}</h2><div className="skcs-review__statline">2–0 · 2 stoppages · UFC #13</div>
          <p>{outlook.body}</p>
          <a className="skcs-review__source" onClick={() => setPaused(true)} href={outlook.fighter.source} target="_blank" rel="noreferrer">Official UFC fight history ↗</a>
        </>}
        {step === last && <>
          <img className="skcs-review__opening-art" src={cover} width={1405} height={736} alt="Shane King’s Contender Series 2026 artwork" decoding="async" />
          <div className="skcs-review__signature">
            <span className="skcs-review__signature-kicker">INAUGURAL SEASON · 2026</span>
            <div className="skcs-review__closing-mark" aria-hidden="true">SKCS<span>2026</span></div>
            <strong>SHANE KING’S<br />CONTENDER SERIES</strong>
            <span className="skcs-review__signature-edition">THE ANNUAL ARCHIVE · VOL. 01</span>
          </div>
          <p className="skcs-review__lead">Spot the talent. Follow the rise.</p>
          <p>The first chapter of an annual tradition. The board evolves, but the 2026 story stays in the archive.</p>
          {released && <button type="button" className="skcs-film__gold" onClick={share}>Share year in review ↗</button>}
          <Link className="skcs-film__exit" to="/fighters-to-watch">Return to the board</Link>
        </>}
      </article>
      </main>
      <footer className="skcs-film__footer">
        {message && <div role="status">{message}</div>}
        <nav className="skcs-review__controls" aria-label="Reveal chapters">
          <button type="button" disabled={step === 0} onClick={() => navigate(step - 1)}>← Back</button>
          <button type="button" disabled={step === last} onClick={() => setPaused(value => !value)}>{paused ? "Resume" : "Pause"}</button>
          <button type="button" className="skcs-film__gold" onClick={() => { if (step === last) setPaused(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false); navigate(step === last ? 0 : step + 1); }}>{step === last ? "Replay" : "Next →"}</button>
        </nav>
        <small>{step + 1} / {chapters.length}</small>
      </footer>
    </dialog>
  );
}

export default function Skcs2026ReviewPage() {
  if (!skcs2026ReviewVisible) return <div className="page watchlist-page"><Link className="watchlist-back" to="/fighters-to-watch">← SKCS board</Link><section className="surface-card"><h1>2026 Year in Review</h1><p>The annual review has not been released yet.</p></section></div>;
  return <Skcs2026Reveal />;
}
