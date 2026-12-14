import { useState } from "react";
import { CrownsAvatarCycle, CrownsContextHelp } from "./CrownsCollectorHelp";
import { Link } from "react-router-dom";
import { crownsGalleryUrl, crownsSeriesPreview, crownsSeriesLifecycle } from "./crownsCatalog";
import type { CrownsCard, CrownsData, CrownsSeries, CrownsVariant } from "./crownsData";
import { crownsRarityLabel, crownsCardFaces, cardLabel, updateCrownsRow } from "./crownsData";

export const CROWNS_FAMILIES: Record<string, { label: string; tagline: string; kicker: string }> = {
  classic: { label: "CROWNS Classic", tagline: "Traditional and timeless.", kicker: "THE FOUNDATION" },
  eclipse: { label: "CROWNS Eclipse", tagline: "Dark and cinematic.", kicker: "THE DARK SIDE" },
  nova: { label: "CROWNS Nova", tagline: "Bold and energetic.", kicker: "THE UNEXPECTED" },
  independent: { label: "Independent Collections", tagline: "Special standalone collections.", kicker: "BEYOND THE FAMILIES" },
};

export function CrownsSeriesVisual({
  series, cards, urls, variants = [], year = "all", compact = false,
}: {
  series: CrownsSeries; cards: CrownsCard[]; urls: Record<string, string>; variants?: CrownsVariant[]; year?: string; compact?: boolean;
}) {
  const card = crownsSeriesPreview(cards, series.slug, series.featured_card_ids, year, variants);
  const photo = card?.front_path ? urls[card.front_path] : null;
  return (
    <div className={`crowns-series-visual crowns-series-visual--${series.slug}${photo ? " crowns-series-visual--artwork" : " crowns-series-visual--pending"}${compact ? " crowns-series-visual--compact" : ""}`}
      aria-label={photo ? `${series.name} card artwork` : `${series.name} series artwork preview pending`}>
      {photo ? <img src={photo} alt={`Finished ${series.name} card example`} loading="lazy" /> : (
        <>
          <div className="crowns-series-visual__geometry" aria-hidden="true">
            <i /><i /><i />
          </div>
          <div className="crowns-series-visual__type">
            <small>{series.family === "independent" ? "CROWNS COLLECTION" : `CROWNS ${series.family.toUpperCase()}`}</small>
            <strong>{series.name.replace(" Base", "")}</strong>
            <span>{series.series_kind === "base" ? "BASE SERIES" : series.series_kind === "collection" ? "COLLECTION" : "SIGNATURE INSERT"}</span>
          </div>
          <span className="crowns-series-visual__pending">ARTWORK COMING SOON</span>
        </>
      )}
    </div>
  );
}

export function CrownsFamilyPortal({
  id, data, compact = false,
}: { id: string; data: CrownsData; compact?: boolean }) {
  const info = CROWNS_FAMILIES[id];
  if (!info) return null;
  const familySeries = data.series.filter(s => s.family === id && s.active);
  const heroSeries = familySeries[0];
  if (familySeries.length === 0) return null;
  return (
    <Link to={`/crowns/family/${id}`} className={`crowns-family-portal crowns-family-portal--${id}${compact ? " crowns-family-portal--compact" : ""}`}>
      <div className="crowns-family-portal__visual" aria-hidden="true">
        <span>{id === "independent" ? "CROWNS / COLLECTIONS" : "CROWNS / SERIES"}</span>
        <strong>{id === "independent" ? "INDEPENDENT" : id.toUpperCase()}</strong>
        <i />
      </div>
      <div className="crowns-family-portal__copy">
        <span className="crowns-eyebrow">{info.kicker}</span>
        <h3>{info.label}</h3>
        {!compact && <p>{info.tagline}</p>}
        <span className="crowns-family-portal__foot">
          {familySeries.length} DESIGNS{heroSeries ? ` · ${heroSeries.series_kind === "base" ? "BASE + INSERTS" : "COLLECTIONS"}` : ""}
          <b>EXPLORE ↗</b>
        </span>
      </div>
    </Link>
  );
}

export function CrownsCollectionDirectory({ data }: { data: CrownsData }) {
  return (
    <>
      <section className="crowns-page-intro crowns-page-intro--compact crowns-directory-heading">
        <h1>Collections</h1>

      </section>
      <div className="crowns-family-directory">
        {Object.keys(CROWNS_FAMILIES).map(id => <CrownsFamilyPortal key={id} id={id} data={data} />)}
      </div>

    </>
  );
}

export function CrownsFamilyDetail({
  family, data, urls, year = "all", owner = true,
}: {
  family: string; data: CrownsData; urls: Record<string, string>; year?: string; owner?: boolean;
}) {
  const info = CROWNS_FAMILIES[family];
  if (!info) return <div className="crowns-empty">Family not found. <Link to="/crowns/collections">Back to collections ↗</Link></div>;
  const series = data.series.filter(s => s.family === family && s.active);
  const assigned = data.cards.filter(c => series.some(s => s.slug === c.series_slug)).length;
  return (
    <>
      <section className={`crowns-family-heading crowns-family-heading--${family}`}>
        <Link className="crowns-breadcrumb" to="/crowns/collections">‹ ALL COLLECTIONS</Link>
        <span className="crowns-eyebrow">{info.kicker}</span>
        <h1>{info.label}</h1>
        <p>{info.tagline}</p>
        <div className="crowns-family-heading__stats"><span><strong>{series.length}</strong> DESIGNS</span><span><strong>{assigned}</strong> {assigned === 1 ? "CARD" : "CARDS"} ASSIGNED</span></div>
      </section>
      <div className="crowns-section-head crowns-section-head--tight">
        <h2>{family === "independent" ? "The collections" : "Base & inserts"}</h2>
      </div>
      {series.length === 0 && <div className="crowns-compact-empty">No designs have been released in this family for the selected year.</div>}
      <div className="crowns-family-series-list">
        {series.map(s => {
          const count = data.cards.filter(c => c.series_slug === s.slug).length;
          return (
            <Link to={`/crowns/series/${s.slug}`} className={`crowns-family-series crowns-rarity--${s.rarity}`} key={s.slug}>
              <CrownsSeriesVisual series={s} cards={data.cards} urls={urls} variants={data.variants} year={year} />
              <div className="crowns-family-series__detail">
                <span className="crowns-eyebrow">{s.series_kind === "base" ? "BASE SERIES" : `${s.series_kind.toUpperCase()} · ${crownsRarityLabel(s.rarity).toUpperCase()}`}{(owner || crownsSeriesLifecycle(s.slug) === "Retired") && crownsSeriesLifecycle(s.slug) && <small className="crowns-lifecycle">{crownsSeriesLifecycle(s.slug)}</small>}</span>
                <h3>{s.name}</h3>
                <p>{s.description}</p>
                <span className="crowns-family-series__footer">
                  {count ? `${count} ${count === 1 ? "CARD" : "CARDS"} ASSIGNED` : "CHECKLIST OPEN FOR ASSIGNMENTS"} <b>VIEW DESIGN ↗</b>
                </span>
              </div>
            </Link>
          );
        })}
      </div>
      {family !== "independent" && <div className="crowns-detail-actions">
        <Link to={crownsGalleryUrl()} className="crowns-link-subtle">BROWSE COMPLETE CARD CHECKLIST ↗</Link>
      </div>}
    </>
  );
}

export function CrownsSeriesDetail({
  slug, data, urls, owner, year = "all", refresh, onOpen,
}: { slug: string; data: CrownsData; urls: Record<string, string>; owner: boolean; year?: string; refresh?: () => Promise<void>; onOpen:(id:number)=>void }) {
  const series = data.series.find(s => s.slug === slug);
  if (!series) return <div className="crowns-empty">Design not available in this release. <Link to="/crowns/collections">Back to collections ↗</Link></div>;
  const assigned = data.cards.filter(c => c.series_slug === slug);
  const completed = assigned.map(c => crownsCardFaces(c,data.variants)).filter(c => c.front_path);
  return (
    <>
      <section className="crowns-series-heading">
        <Link className="crowns-breadcrumb" to={`/crowns/family/${series.family}`}>‹ {CROWNS_FAMILIES[series.family]?.label ?? "COLLECTIONS"}</Link>
        <span className="crowns-eyebrow">{series.series_kind === "base" ? "BASE SERIES" : `${series.series_kind.toUpperCase()} · ${crownsRarityLabel(series.rarity).toUpperCase()}`}{(owner || crownsSeriesLifecycle(series.slug) === "Retired") && crownsSeriesLifecycle(series.slug) && <small className="crowns-lifecycle">{crownsSeriesLifecycle(series.slug)}</small>}</span>
        <h1>{series.name}</h1>
        <p>{series.description || "An original CROWNS design series."}</p>
      </section>
      <div className={`crowns-design-profile crowns-rarity--${series.rarity}`}>
        <CrownsSeriesVisual series={series} cards={data.cards} urls={urls} variants={data.variants} year={year} />
        <div className="crowns-design-profile__copy">
          <span className="crowns-eyebrow">SERIES PROFILE</span>
          <h2>{series.name}</h2>
          
          <div className="crowns-design-facts">
            <span>TYPE <strong>{series.series_kind.toUpperCase()}</strong></span>
            <span>RARITY <strong>{crownsRarityLabel(series.rarity).toUpperCase()}</strong></span>
            <span>ASSIGNED <strong>{assigned.length}</strong></span>
          </div>
          <CrownsContextHelp label="Series terms" terms={[series.series_kind === "base" ? "base" : series.series_kind === "insert" ? "insert" : "collection","rarity"]} />
          <Link className="crowns-action crowns-action--outline" to={crownsGalleryUrl(slug)}>VIEW SERIES CHECKLIST ↗</Link>
          {owner && year !== "all" && completed.length > 0 && refresh && <FeaturedExamplePicker key={`${slug}:${year}`} series={series} year={year} cards={completed} data={data} refresh={refresh} />}
        </div>
      </div>
      {series.slug === "four-nations" && <CrownsAvatarCycle year={year} />}
      <section className="crowns-series-bottom">
        <div className="crowns-section-head crowns-section-head--tight"><h2>Series gallery</h2></div>
        {completed.length > 0 ? (
          <div className="crowns-series-thumbnails">
            {completed.map(c => c.front_path && urls[c.front_path] ? (
              <button type="button" key={c.id} onClick={()=>onOpen(c.id)} aria-label={"Open Spotlight for "+cardLabel(c,data.subjects)}>
                <img src={urls[c.front_path]} alt={data.subjects.find(s=>s.id===c.subject_id)?.name ?? "Finished CROWNS card"} loading="lazy" />
              </button>
            ) : null)}
          </div>
        ) : (
          <div className="crowns-compact-empty">
            <strong>Artwork coming soon.</strong>
            {owner && <Link to="/crowns/studio">UPLOAD ARTWORK ↗</Link>}
          </div>
        )}
      </section>
    </>
  );
}

function FeaturedExamplePicker({series,year,cards,data,refresh}: {series:CrownsSeries;year:string;cards:CrownsCard[];data:CrownsData;refresh:()=>Promise<void>}) {
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const value = cards.some(c=>c.id===series.featured_card_ids?.[year]) ? String(series.featured_card_ids?.[year]) : "";
  const change = async (id:string) => {
    if (busy || (id && !cards.some(c=>String(c.id)===id && String(c.release_year)===year && c.series_slug===series.slug))) return;
    setBusy(true); setError("");
    try {
      const next={...series.featured_card_ids};
      if(id) next[year]=Number(id); else delete next[year];
      await updateCrownsRow("crowns_series","slug",series.slug,{featured_card_ids:next});
      await refresh();
    } catch(e) { setError(e instanceof Error ? e.message : "Could not save featured example."); }
    finally { setBusy(false); }
  };
  return <div className="crowns-featured-picker">
    <label htmlFor="crowns-featured-example">Featured example · {year}</label>
    <select id="crowns-featured-example" value={value} disabled={busy} onChange={e=>void change(e.target.value)}>
      <option value="">Automatic</option>
      {cards.map(c=><option key={c.id} value={c.id}>{cardLabel(c,data.subjects)}</option>)}
    </select>
    {busy && <small>Saving…</small>}
    {error && <small role="alert">{error}</small>}
  </div>;
}
