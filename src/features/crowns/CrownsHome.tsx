import { CrownsWordmark } from "./CrownsWordmark";
import { Link } from "react-router-dom";
import { crownsSeriesPreview } from "./crownsCatalog";
import { cardLabel, type CrownsData } from "./crownsData";

const families = [
  {id:"classic", label:"Classic", series:"classic-base"},
  {id:"eclipse", label:"Eclipse", series:"eclipse-base"},
  {id:"nova", label:"Nova", series:"nova-base"},
  {id:"independent", label:"Independent Collections", series:"poster-collection"},
] as const;

export function CrownsHome({data,urls,onExplore2026,onOpen}: {onOpen:(id:number)=>void;data:CrownsData;urls:Record<string,string>;onExplore2026:()=>void}) {
  return <div className="crowns-introduction">
    <section className="crowns-intro-hero" aria-label="CROWNS Card Company">
      <CrownsWordmark className="crowns-intro-wordmark" />
      <div className="crowns-intro-company">CARD COMPANY</div>
      <div className="crowns-eyebrow">ESTABLISHED 2022</div>
      <h1>More than a card.</h1>
      <p>Inspired by greatness. Built with passion. Collected with purpose.</p>
    </section>
    <section aria-labelledby="crowns-our-collections">
      <h2 id="crowns-our-collections" className="crowns-eyebrow crowns-intro-heading">OUR COLLECTIONS</h2>
      <div className="crowns-intro-families">
        {families.map(f=>{
          const series=data.series.find(s=>s.slug===f.series);
          const example=crownsSeriesPreview(data.cards,f.series,series?.featured_card_ids,"2026",data.variants);
          const artwork=example?.front_path ? urls[example.front_path] : undefined;
          return <div key={f.id} className={"crowns-intro-family crowns-intro-family--"+f.id}>
            {example && artwork && <button type="button" onClick={()=>onOpen(example.id)}
              aria-label={"Open Spotlight for "+cardLabel(example,data.subjects)}>
              <img src={artwork} alt="" loading="lazy" />
            </button>}
            <Link to={"/crowns/family/"+f.id} onClick={onExplore2026}>
              <strong>{f.label}</strong><span aria-hidden="true">↗</span>
            </Link>
          </div>;
        })}
      </div>
      <Link className="crowns-action crowns-intro-explore" to="/crowns/collections" onClick={onExplore2026}>Explore the 2026 Collection</Link>
    </section>
    <section className="crowns-next-chapter" aria-label="The next chapter">
      <span className="crowns-eyebrow">THE NEXT CHAPTER</span>
      <h2>2027</h2>
      <p>Collection reveal coming soon.</p>
    </section>
  </div>;
}
