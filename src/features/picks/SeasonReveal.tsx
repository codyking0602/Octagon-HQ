import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { MemberMiniAvatar } from "../members/MemberMiniAvatar";
import { shareCanonicalDestination } from "../../app/nativeShare";
import {
  championshipPoster, loadSeasonReveal, podiumNames, publishSeasonReveal,
  type SeasonEdition, type SeasonReveal as Broadcast,
} from "./seasonRevealRepository";
import "./seasonReveal.css";

function Awards({ edition }: { edition: SeasonEdition }) {
  const leaders = (key: "wins" | "podiums" | "perfect" | "hits") => {
    const rows = key === "wins" || key === "podiums"
      ? edition.standings.map(row => ({ name: row.name, count: row[key] }))
      : edition.members.map(row => ({ name: row.name, count: row[key] }));
    const best = Math.max(0, ...rows.map(row => row.count));
    return best ? rows.filter(row => row.count === best).map(row => row.name).join(" + ") + " · " + best : "None";
  };
  return <>
    <h2>Season awards</h2>
    <p>Championship · {edition.official} events</p>
    <div className="ufc-film__stat">Most wins <b>{leaders("wins")}</b></div>
    <div className="ufc-film__stat">Most podiums <b>{leaders("podiums")}</b></div>
    <p>Full year · {edition.total} events</p>
    <div className="ufc-film__stat">Perfect cards <b>{leaders("perfect")}</b></div>
    <div className="ufc-film__stat">Winning locks <b>{leaders("hits")}</b></div>
  </>;
}

function Personal({ edition, viewer }: { edition: SeasonEdition; viewer: string }) {
  const record = edition.members.find(s => s.id === viewer);
  const official = edition.standings.find(s => s.id === viewer);
  if (!record) return <><h2>Ringside</h2><p>You didn’t enter a card this season.</p></>;
  const decided = record.correct + record.incorrect;
  return <>
    <h2>{record.name}</h2>
    <p>Championship · {edition.official} events</p>
    <div className="ufc-film__stat">{official ? "#" + official.rank + " · " + official.score + " pts" : "No entry"}
      {official && <b>{official.wins} wins · {official.podiums} podiums</b>}</div>
    <p>Full year · {record.entered} of {edition.total} cards</p>
    <div className="ufc-film__stat">Predictions <b>{record.correct}–{record.incorrect} · {decided ? (100*record.correct/decided).toFixed(1)+"%" : "—"}</b></div>
    <div className="ufc-film__stat">Wins / podiums <b>{record.wins} / {record.podiums}</b></div>
    <div className="ufc-film__stat">Perfect cards <b>{record.perfect}</b></div>
    <div className="ufc-film__stat">Underdog locks <b>{record.hits}–{record.locks-record.hits}</b></div>
    {record.upset && <><p>Biggest verified upset · frozen locks</p>
      <div className="ufc-film__stat">{record.upset.fighter} <b>+{record.upset.odds}</b></div></>}
  </>;
}

const chapters = ["Season opener","Podium","Coronation","Final standings","Awards","Your season"];
function Film({ broadcast, viewer, onClose, onPublished }: {
  broadcast: Broadcast; viewer: string; onClose: () => void; onPublished: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [step,setStep] = useState(0);
  const [confirm,setConfirm] = useState(false);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState("");
  const [poster,setPoster] = useState<File>();
  const [download,setDownload] = useState("");
  const { edition:e, published, token } = broadcast;
  const last = step === chapters.length-1;
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  useEffect(() => {
    if (!published) return;
    let active = true;
    let url = "";
    championshipPoster(e).then(file => {
      if (active) { setPoster(file); url = URL.createObjectURL(file); setDownload(url); }
    }).catch(() => { /* The canonical link is still shareable. */ });
    return () => { active = false; if (url) URL.revokeObjectURL(url); };
  }, [published,e]);
  async function publish() {
    if (!confirm || !token || busy) return;
    setBusy(true);
    try {
      const created = await publishSeasonReveal(e.season,token);
      setMessage(created ? "Published" : "Already published");
      onPublished();
    } catch { setMessage("Publication unconfirmed. Reopen the preview to check."); }
    finally { setBusy(false); setConfirm(false); }
  }
  async function share() {
    const result = await shareCanonicalDestination({
      destination: {kind:"ufc-season",season:e.season}, title:e.season + " UFC Picks Championship",
      text:podiumNames(e,1) + " · " + e.standings[0].score + " pts", files:poster ? [poster] : undefined,
    });
    setMessage(result === "copied" ? "Replay link copied" : result === "unavailable" ? "Sharing unavailable" : "");
  }
  return <dialog aria-label="UFC Picks season recap" ref={dialog} className="ufc-film" onCancel={onClose}>
    <header><strong>UFC <span>PICKS</span> / {e.season}</strong>
      <small>{published ? "REPLAY" : "OWNER PREVIEW"}</small>
      <button onClick={onClose} aria-label="Close recap">×</button></header>
    <div className="ufc-film__track">{chapters.map((c,i) => <i key={c} data-lit={i<=step} />)}</div>
    <main key={step} aria-live="polite">
      <small>0{step+1} &nbsp; / &nbsp; {chapters[step]}</small>
      {step === 0 && <><div className="ufc-film__seal">{e.season}</div><h2>Season<br/>Recap</h2>
        <p>{e.official} Championship events from {e.start}</p><p>{e.total} full-year Picks events</p></>}
      {step === 1 && <><h2>The podium</h2><p>Championship · {e.official} events</p>
        <section className="ufc-film__podium">{[2,1,3].map(rank =>
          <div key={rank} data-place={rank}><b>{rank===1 ? "?" : podiumNames(e,rank) || "—"}</b><strong>0{rank}</strong></div>)}</section></>}
      {step === 2 && <><div className="ufc-film__seal">01</div><p>{e.season} UFC Picks {e.standings[1]?.rank===1 ? "co-champions" : "champion"}</p>
        <h2 className="ufc-film__winner">{podiumNames(e,1)}</h2>
        <p>{e.standings[0].score} points · {e.official} Championship events</p>
        <small>{[2,3].filter(rank => podiumNames(e,rank)).map(rank => "#" + rank + " " + podiumNames(e,rank)).join("  /  ")}</small></>}
      {step === 3 && <><h2>Final table</h2><p>Championship · {e.official} events</p>
        {e.standings.map(s => <div className="ufc-film__stat" key={s.id}>
          <span>#{s.rank} <MemberMiniAvatar displayName={s.name} small /> {s.name}</span><b>{s.score}</b></div>)}</>}
      {step === 4 && <Awards edition={e}/>}
      {last && <Personal edition={e} viewer={viewer}/>}
    </main>
    <footer>
      {message && <div role="status">{message}</div>}
      {confirm ? <>
        <p>Publish this edition permanently and notify members in-app and by UFC phone push?</p>
        <button disabled={busy} onClick={() => setConfirm(false)}>Cancel</button>
        <button className="gold" disabled={busy} onClick={publish}>Confirm publish</button>
      </> : <>
        {step>0 && <button onClick={() => setStep(step-1)}>Back</button>}
        {!last ? <button className="gold" onClick={() => setStep(step+1)}>Next &nbsp; →</button>
          : published ? <>{download && <a href={download} download={poster?.name}>Save PNG</a>}<button className="gold" onClick={share}>Share</button></>
          : <button className="gold" onClick={() => setConfirm(true)}>Publish recap</button>}
      </>}
    </footer>
  </dialog>;
}

export function SeasonReveal({ year, viewer, owner }: { year:number; viewer:string; owner:boolean }) {
  const [search,setSearch] = useSearchParams();
  const [broadcast,setBroadcast] = useState<Broadcast | null>(null);
  const [open,setOpen] = useState(false);
  const [failed,setFailed] = useState(false);
  const requested = search.get("reveal") === "1";
  useEffect(() => {
    let active=true;
    loadSeasonReveal(year).then(data => {
      if (active && (data?.published || (owner && data?.token))) setBroadcast(data);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active=false; };
  }, [year,viewer,owner]);
  if (!broadcast) return failed ? <p role="status">Season recap unavailable.</p> : null;
  function close() {
    setOpen(false);
    if (requested) {
      const next = new URLSearchParams(search);
      next.delete("reveal"); setSearch(next,{replace:true});
    }
  }
  return <>
    <button className="ufc-replay" onClick={() => setOpen(true)}>▶ &nbsp; {broadcast.published ? "Replay" : "Preview"} {year} season recap</button>
    {(open || (requested && broadcast.published)) && <Film broadcast={broadcast} viewer={viewer} onClose={close}
      onPublished={() => setBroadcast({edition:broadcast.edition,published:true})}/>}
  </>;
}
