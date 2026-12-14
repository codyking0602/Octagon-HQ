import { useEffect, useRef, useState } from "react";
import { ARTWORK_STAGGER_MS, useCaseOpening, useDecodedEntrance } from "./crownsMotion";
import { Link } from "react-router-dom";
import { CrownsWordmark } from "./CrownsWordmark";
import { cardLabel, cardOrientation, crownsSubjectNumber, type CrownsCard, type CrownsData } from "./crownsData";
import { type crownsHomeFeatures } from "./crownsHomeFeatures";

type HomeFeatures = ReturnType<typeof crownsHomeFeatures>;

function DisplayArtwork({card, data, urls, onOpen, seen, slot, index, signing, passive = false}: {
  card: CrownsCard; data: CrownsData; urls: Record<string,string>; onOpen: (id:number)=>void;
  seen: Set<string>; slot: string; index: number; signing: boolean; passive?: boolean;
}) {
  const path = card.front_path;
  const src = path ? urls[path] : undefined;
  const key = slot + ":" + card.id + ":" + path;
  const entrance = useDecodedEntrance(src, key, seen);
  const [failed, setFailed] = useState("");
  const [retried, setRetried] = useState("");
  useEffect(() => {
    if (!src || failed !== src || retried === src) return;
    const timer = setTimeout(() => { setRetried(src); setFailed(""); }, 600);
    return () => clearTimeout(timer);
  }, [src, failed, retried]);
  const label = cardLabel(card,data.subjects);
  const waiting = !!path && signing && urls[path] === undefined;
  const orientation = cardOrientation(card,data.series);
  const well = <span className="crowns-home-well">
      {src && failed !== src ? <img src={src} alt={label} loading="eager" decoding="async"
        fetchPriority={index < 3 || passive ? "high" : "auto"} draggable={false} ref={entrance.imageRef}
        data-crowns-pending={!entrance.ready}
        className={entrance.animate ? "crowns-home-art-arrival" : undefined}
        style={{animationDelay: (passive ? 0 : index * ARTWORK_STAGGER_MS) + "ms"}}
        onLoad={entrance.onLoad}
        onError={() => {entrance.reset();setFailed(src);}}/> :
        <span className="crowns-home-art-placeholder">{waiting || (src && retried !== src) ? "Loading artwork…" : "Artwork unavailable"}</span>}
      {passive && <span className="crowns-daily-display__lid" aria-hidden="true"><span className="crowns-daily-display__magnet"/></span>}
    </span>;
  return passive ? <span className="crowns-home-display" data-orientation={orientation}>{well}</span> :
    <button type="button" className="crowns-home-display" data-orientation={orientation}
      aria-label={"Open Spotlight for " + label} onClick={()=>onOpen(card.id)}>{well}</button>;
}

export function CrownsHome({data,urls,onExplore2026,onOpen,features,seen,signing}: {
  onOpen:(id:number)=>void; data:CrownsData; urls:Record<string,string>; onExplore2026:()=>void;
  features:HomeFeatures; seen:Set<string>; signing:boolean;
}) {
  const daily = features.daily;
  const displayRef = useRef<HTMLDivElement>(null);
  const openCase = useCaseOpening(String(daily?.id));
  const openDaily = () => {
    if (!daily) return;
    const display = displayRef.current;
    const holder = display?.querySelector<HTMLElement>(".crowns-home-display");
    const lid = display?.querySelector<HTMLElement>(".crowns-daily-display__lid");
    const image = display?.querySelector<HTMLImageElement>("img[data-crowns-pending=false]");
    openCase(image ? lid ?? null : null, () => onOpen(daily.id), holder);
  };
  const dailySeries = daily && data.series.find(s=>s.slug===daily.series_slug);
  return <div className="crowns-introduction">
    <section className="crowns-intro-hero" aria-label="CROWNS Card Company">
      <CrownsWordmark className="crowns-intro-wordmark" />
      <div className="crowns-intro-company">CARD COMPANY</div>
      <div className="crowns-eyebrow">ESTABLISHED 2022</div>
      <h1>More than a card.</h1>
      <p>Inspired by greatness. Built with passion. Collected with purpose.</p>
    </section>
    <section aria-labelledby="crowns-our-collections">
      <div className="crowns-home-section-heading">
        <h2 id="crowns-our-collections">Our Collections</h2>
        <span className="crowns-eyebrow">2026</span>
      </div>
      <div className="crowns-intro-families">
        {features.families.map((family,index)=>{
          const card = family.card;
          return <div key={family.id} className={"crowns-intro-family crowns-intro-family--"+family.id}>
            {card ? <DisplayArtwork key={card.id} card={card} data={data} urls={urls} onOpen={onOpen}
              seen={seen} slot={family.id} index={index} signing={signing}/> :
              <div className="crowns-home-well crowns-home-art-placeholder">Preview pending</div>}
            <Link to={"/crowns/family/"+family.id} onClick={onExplore2026}>
              <strong>{family.label}</strong><span aria-hidden="true">↗</span>
            </Link>
          </div>;
        })}
      </div>
      <Link className="crowns-action crowns-intro-explore" to="/crowns/collections" onClick={onExplore2026}>Explore the 2026 Collection</Link>
    </section>
    {daily && <section className="crowns-home-daily" aria-labelledby="crowns-card-of-day">
      <div className="crowns-home-section-heading">
        <h2 id="crowns-card-of-day">Card of the Day</h2>
        <span className="crowns-home-daily-arrow" aria-hidden="true">↗</span>
      </div>
      <div className="crowns-home-daily-content" data-orientation={cardOrientation(daily,data.series)}>
        <div ref={displayRef} className="crowns-daily-display" data-orientation={cardOrientation(daily,data.series)}>
          <span className="crowns-daily-display__hardware" aria-hidden="true"><i/><i/><i/><i/></span>
          <div className="crowns-daily-display__alcove">
            <span className="crowns-daily-display__light" aria-hidden="true"/>
            <DisplayArtwork key={daily.id} card={daily} data={data} urls={urls} onOpen={onOpen}
              seen={seen} slot="daily" index={4} signing={signing} passive/>
          </div>
        </div>
        <div className="crowns-home-daily-copy">
          <small>{dailySeries?.name}</small>
          <h3>{cardLabel(daily,data.subjects)}</h3>
          <p>{[daily.release_year, crownsSubjectNumber(daily)].filter(Boolean).join(" · ")}</p>
          <span className="crowns-home-daily-hint">View artwork</span>
        </div>
      </div>
      <button type="button" className="crowns-home-daily-target" aria-label={"Open Card of the Day: "+cardLabel(daily,data.subjects)} onClick={openDaily}/>
    </section>}
    <section className="crowns-next-chapter" aria-label="The next chapter">
      <span className="crowns-eyebrow">THE NEXT CHAPTER</span>
      <h2>2027</h2>
      <p>Collection reveal coming soon.</p>
    </section>
  </div>;
}
