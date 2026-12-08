import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { useCrownsAccess } from "./CrownsAccess";
import CrownsStudio from "./CrownsStudio";
import { CrownsChecklist } from "./CrownsChecklist";
import { CrownsViewer } from "./CrownsViewer";
import {
  CROWNS_FAMILIES, CrownsCollectionDirectory, CrownsFamilyDetail,
  CrownsSeriesDetail,
} from "./CrownsCollections";
import { crownsRoute, filterCrownsCatalog } from "./crownsCatalog";
import {
  type CrownsCard, type CrownsData, type CrownsSeries,
  cardLabel, cardOrientation, humanize, loadCrowns, signedCrownsImages, crownsSubjectNumber, officialCrownsCatalog, crownsCardFaces, crownsRarityLabel, crownsReleaseYears, crownsReleaseCatalog, crownsStudioCatalog, crownsPlanningCards, crownsPotentialYear, crownsReleaseCounts, crownsOfficialName,
} from "./crownsData";
import "../../styles/crowns.css";

function CrownSymbol({ size = 24 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="25 42 652 469" fill="currentColor" aria-hidden="true">
    <path d="M161,468 170,495 175,502 350,464 526,502 532,495 540,472 540,467 533,463 354,423 340,424 165,464Z" />
    <path d="M40,173 36,182 36,196 42,210 54,219 76,222 79,226 149,435 156,447 344,411 364,412 547,447 624,224 627,221 641,221 654,216 662,207 666,194 664,177 655,164 642,158 620,160 608,170 604,178 602,190 606,207 461,309 367,112 382,94 383,78 380,68 371,57 357,51 341,52 333,56 321,70 320,93 335,114 241,309 99,210 96,204 100,184 96,173 88,164 76,158 60,158 50,162Z" />
  </svg>;
}

function CardArtwork({
  card, series, urls, face = "front",
}: {
  card: CrownsCard; series: CrownsSeries[]; urls: Record<string, string>; face?: "front" | "back";
}) {
  const path = face === "front" ? card.front_path : card.back_path;
  const src = path ? urls[path] : null;
  return (
    <div className={`crowns-artwork crowns-artwork--${cardOrientation(card, series)}`}>
      {src ? <img src={src} alt={`${face} of ${card.title || "CROWNS card"}`} loading="lazy" /> : (
        <div className="crowns-placeholder">
          <CrownSymbol size={49} />
          <span>{face === "back" ? "BACK NOT UPLOADED" : "DESIGN IN PROGRESS"}</span>
        </div>
      )}
    </div>
  );
}

function CardTile({
  card, data, urls, onOpen,
}: {
  card: CrownsCard; data: CrownsData; urls: Record<string, string>; onOpen: (cardId: number) => void;
}) {
  const series = data.series.find(s => s.slug === card.series_slug);
  return (
    <button type="button" className="crowns-tile" onClick={() => onOpen(card.id)}>
      <CardArtwork card={crownsCardFaces(card,data.variants)} series={data.series} urls={urls} />
      <span className="crowns-tile__info">
        <strong>{cardLabel(card, data.subjects)}</strong>
        <span>{series?.name ?? "Series not assigned"}</span>
        <small className={`crowns-status crowns-status--${card.status}`}>{humanize(card.status)}{card.legacy ? " · LEGACY" : ""}{card.subject_match ? " · SUBJECT MATCH" : ""}</small>
      </span>
    </button>
  );
}

export default function CrownsPage() {
  const access = useCrownsAccess();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const [allData, setData] = useState<CrownsData | null>(null);
  const [preferredYear,setPreferredYear] = useState(() => {
    try { return localStorage.getItem("crowns-release-year") || "2026"; } catch { return "2026"; }
  });
  const years = useMemo(() => allData ? crownsReleaseYears(allData) : [], [allData]);
  const year = preferredYear === "all" || years.includes(preferredYear) ? preferredYear : years[0] ?? "all";
  const data = useMemo(() => allData ? crownsReleaseCatalog(allData,year) : null, [allData,year]);
  const counts = data ? crownsReleaseCounts(data) : null;
  const planning = allData && access.is_owner ? crownsPlanningCards(allData,year) : [];
  const [copyFeedback,setCopyFeedback] = useState("");
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [face, setFace] = useState<"front" | "back">("front");
  const [search, setSearch] = useState("");
  const [family, setFamily] = useState("all");
  const [status, setStatus] = useState("all");
  const [special, setSpecial] = useState("all");
  const [rarity, setRarity] = useState("all");
  const [sport, setSport] = useState("all");
  const [edition, setEdition] = useState<number | null>(null);
  const [moreFilters,setMoreFilters] = useState(false);
  const [galleryMode, setGalleryMode] = useState<"checklist" | "artwork">("checklist");

  const refresh = useCallback(async () => {
    try {
      const next = await loadCrowns();
      setData(next);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load the CROWNS catalog.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    if (!allData || !access.is_owner) return;
    let live = true;
    void signedCrownsImages(crownsStudioCatalog(allData, officialCrownsCatalog(allData), "all")).then(next => {
      if (live) setUrls(next);
    }).catch(() => { if (live) setUrls({}); });
    return () => { live = false; };
  }, [allData, access.is_owner]);

  const route = crownsRoute(location.pathname);
  const page = route.page;
  const selectedCard = data?.cards.find(card => card.id === selectedId) ?? null;
  const selectedVariant = data?.variants.find(v=>v.card_id===selectedId && v.id===edition);
  const selectedFaces = selectedCard && data ? selectedVariant
    ? { ...selectedCard, front_path:selectedVariant.front_path, back_path:selectedVariant.back_path }
    : selectedCard : null;
  const selectedPath = selectedFaces ? (face === "front" ? selectedFaces.front_path : selectedFaces.back_path) : null;
  const activeSeries = params.get("series") || "all";
  const sports = [...new Set(data?.cards.map(c=>data.subjects.find(s=>s.id===c.subject_id)?.sport || c.classification).filter((s):s is string=>Boolean(s)) ?? [])].sort();
  const filtered = useMemo(
    () => data ? filterCrownsCatalog(data.cards, data.subjects, data.series, {
      search, family, status, series: activeSeries, special, rarity, sport,
    }, data.variants) : [],
    [data, search, family, status, activeSeries, special, rarity, sport],
  );
  const filteredArtwork = filtered.filter(card => data && crownsCardFaces(card,data.variants).front_path);
  const anyGalleryFilters = Boolean(search.trim()) || family !== "all" || status !== "all" || activeSeries !== "all" || special !== "all" || rarity !== "all" || sport !== "all";
  const clearGalleryFilters = () => {
    setSearch(""); setFamily("all"); setStatus("all"); setSpecial("all"); setRarity("all"); setSport("all"); setParams({});
  };
  const openCard = (id: number) => {
    setSelectedId(id); setFace("front"); setCopyFeedback("");
    const card = data?.cards.find(c=>c.id===id);
    setEdition(card && !card.front_path && !card.back_path ? data?.variants.find(v=>v.card_id===id && (v.front_path||v.back_path))?.id ?? null : null);
  };
  const seriesName = (slug: string | null) => data?.series.find(s => s.slug === slug)?.name ?? "Unassigned";
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [location.pathname]);

  return (
    <div className="crowns-page">
      <header className="crowns-masthead">
        <Link to="/crowns" className="crowns-masthead__brand">
          <CrownSymbol size={44} />
          <span><strong>CROWNS</strong><small>CARD COMPANY</small></span>
        </Link>
        <div className="crowns-masthead__aside">
          {access.is_owner && <Link className="crowns-back crowns-upload-link" to="/crowns/studio">+ UPLOAD</Link>}
          <Link to="/" className="crowns-back">THE HQ ↗</Link>
        </div>
      </header>

      {years.length > 0 && <div className="crowns-release-picker">
        <label htmlFor="crowns-release-year">RELEASE YEAR</label>
        <select id="crowns-release-year" aria-label="Release year" value={year} onChange={e=>{
          const next = e.target.value;
          setPreferredYear(next);
          try { localStorage.setItem("crowns-release-year",next); } catch { /* session state still works */ }
          setSelectedId(null); setEdition(null); setCopyFeedback("");
          setFamily("all"); setStatus("all"); setSpecial("all"); setRarity("all"); setSport("all"); setParams({});
        }}>
          {years.map(y=><option key={y} value={y}>{y}</option>)}
          <option value="all">All Years</option>
        </select>
      </div>}
      <nav className="crowns-nav" aria-label="CROWNS sections">
        {([
          ["collections", "Collections", "/crowns/collections"],
          ["gallery", "Checklist", "/crowns/gallery"], ["guide", "Guide", "/crowns/guide"],
        ] as string[][]).map(([key, name, path]) =>
          <Link key={key} className={page === key || ((page === "home" || page === "family" || page === "series") && key === "collections") ? "is-current" : ""} to={path!}>{name}</Link>)}
      </nav>

      {loading ? <div className="crowns-message">Loading the collection…</div> : error
        ? <div className="crowns-message" role="alert">{error} <button onClick={() => void refresh()}>Retry</button></div>
        : data && (
          <>
            {(page === "home" || page === "collections") && <CrownsCollectionDirectory data={data} />}
            {page === "family" && route.slug && (
              <CrownsFamilyDetail family={route.slug} data={data} urls={urls} year={year} />
            )}
            {page === "series" && route.slug && (
              <CrownsSeriesDetail slug={route.slug} data={data} urls={urls} owner={access.is_owner} year={year} refresh={refresh} />
            )}

            {page === "gallery" && (
              <>
                <section className="crowns-page-intro crowns-page-intro--compact">
                  <h1>{year === "all" ? "All Years" : year} Checklist</h1>
                </section>
                <div className="crowns-gallery-summary">
                  <div><strong>{counts?.cards ?? 0}</strong><span>CARDS</span></div>
                  <div><strong>{counts?.designs ?? 0}</strong><span>DESIGNS</span></div>
                  <div><strong>{counts?.subjects ?? 0}</strong><span>SUBJECTS</span></div>
                </div>
                <div className="crowns-filters">
                  <input aria-label="Search cards" type="search" placeholder="Search subjects, sports, designs…" value={search} onChange={e => setSearch(e.target.value)} />
                  <select aria-label="Filter family" value={family} onChange={e => { setFamily(e.target.value); setParams({}); }}>
                    <option value="all">All families</option>{Object.entries(CROWNS_FAMILIES).map(([k,v])=><option key={k} value={k}>{v.label}</option>)}
                  </select>
                  <select aria-label="Filter series" value={activeSeries} onChange={e => setParams(current => {
                    const next = new URLSearchParams(current);
                    if (e.target.value === "all") next.delete("series"); else next.set("series", e.target.value);
                    return next;
                  })}>
                    <option value="all">All series</option>
                    {data.series.filter(s => family === "all" || s.family === family)
                      .map(s=><option value={s.slug} key={s.slug}>{s.name}</option>)}
                  </select>
                  <select aria-label="Filter special distinctions" value={special} onChange={e=>setSpecial(e.target.value)}>
                    <option value="all">All distinctions</option><option value="subject-match">Subject Match</option>
                    <option value="parallel">Parallel</option><option value="one-of-one">Planned 1/1</option>
                    <option value="color-match">Color Match</option><option value="legacy">Legacy</option>
                  </select>
                  <button type="button" className="crowns-more-filters" aria-expanded={moreFilters} onClick={()=>setMoreFilters(!moreFilters)}>{moreFilters?"Fewer filters":"More filters"}</button>
                  {moreFilters && <>
                  <select aria-label="Filter status" value={status} onChange={e => setStatus(e.target.value)}>
                    <option value="all">All statuses</option>{["planned","designing","finished","printed"].map(s=><option key={s} value={s}>{humanize(s)}</option>)}
                  </select>
                  <select aria-label="Filter sport" value={sport} onChange={e=>setSport(e.target.value)}>
                    <option value="all">All sports / categories</option>{sports.map(s=><option key={s} value={s}>{s}</option>)}
                  </select>
                  <select aria-label="Filter rarity" value={rarity} onChange={e=>setRarity(e.target.value)}>
                    <option value="all">All rarity tiers</option>{["standard","signature","premium","ultra-rare"].map(s=><option key={s} value={s}>{crownsRarityLabel(s)}</option>)}
                  </select>

                  </>}
                </div>
                <div className="crowns-gallery-toolbar">
                  <span><strong>{filtered.length}</strong> MATCHING CARDS</span>
                  <div className="crowns-gallery-modes" aria-label="Gallery display mode">
                    <button type="button" className={galleryMode==="checklist"?"is-current":""}
                      aria-pressed={galleryMode==="checklist"} onClick={()=>setGalleryMode("checklist")}>CHECKLIST</button>
                    <button type="button" className={galleryMode==="artwork"?"is-current":""}
                      aria-pressed={galleryMode==="artwork"} onClick={()=>setGalleryMode("artwork")}>ARTWORK ({filteredArtwork.length})</button>
                  </div>
                </div>
                {galleryMode === "checklist" && filtered.length > 0 &&
                  <CrownsChecklist cards={filtered} data={data} urls={urls} owner={access.is_owner} onOpen={openCard} />}
                {galleryMode === "artwork" && filteredArtwork.length > 0 &&
                  <div className="crowns-gallery-grid">{filteredArtwork.map(card =>
                    <CardTile card={card} data={data} urls={urls} onOpen={openCard} key={card.id}/>)}</div>}
                {(galleryMode === "artwork" ? filteredArtwork.length === 0 : filtered.length === 0) && (
                  <div className="crowns-compact-empty">
                    <strong>{galleryMode === "artwork" ? "No artwork uploaded for this selection yet." :
                      activeSeries !== "all" && activeSeries !== "unassigned" ? "No cards assigned to this series yet." :
                      "No cards match those filters."}</strong>
                    <button type="button" onClick={()=>{clearGalleryFilters();setGalleryMode("checklist");}}>SHOW ALL CARDS</button>
                  </div>
                )}
                {planning.length > 0 && <details className="crowns-guide-item">
                  <summary><strong>Planning pool ({planning.length})</strong><b aria-hidden="true">+</b></summary>
                  <p>Private potential subjects and unnumbered design drafts. These are not part of the official numbered checklist.</p>
                  <ul>{planning.map(c=><li key={c.id}>
                    <strong>{cardLabel(c,data.subjects)}</strong> · {crownsPotentialYear(c) ? "Design TBD" : "Design development"}
                    {c.series_slug && <> · <Link to={`/crowns/studio?card=${c.id}`}>Upload artwork</Link></>}
                  </li>)}</ul>
                </details>}
                {anyGalleryFilters && filtered.length > 0 && (
                  <div className="crowns-gallery-clear">
                    <button type="button" onClick={clearGalleryFilters}>CLEAR FILTERS</button>
                  </div>
                )}
              </>
            )}

            {page === "guide" && (
              <>
                <section className="crowns-page-intro crowns-page-intro--compact">
                  <h1>Collector’s Guide</h1>
                </section>
                <div className="crowns-guide-accordion">
                  {[
                    ["01","BASE CARDS","The core designs of Classic, Eclipse and Nova."],
                    ["02","INSERTS","Special designs with their own subject checklists."],
                    ["03","SUBJECT NUMBERS","Permanent numbers within each release year and series. Reprints retain their original year and number."],
                    ["04","SUBJECT MATCH","The subject number matches the jersey shown. Example: Earl Thomas, LUNAR 012."],
                    ["05","PARALLELS","Alternate color, border or pattern treatments of a card."],
                    ["06","COLOR MATCH","A parallel whose colors match the subject’s team."],
                    ["07","NUMBERED EDITIONS","Limited physical copies. A 1/1 represents one unique edition."],
                    ["08","RARITY","Base, Signature, Premium and Ultra Rare describe series selectivity. Numbered editions describe physical scarcity."],
                    ["09","LEGACY","Recognizes historic achievements and career-defining moments."],
                    ["10","THE FOUR NATIONS","The Avatar Cycle honors five distinct athletes for the preceding calendar year: Water (Change), Earth (Substance), Fire (Power), Air (Freedom), and Avatar (Balance and Athlete of the Year). Final selections follow the end of the year."],
                  ].map(([num,title,desc], index) =>
                    <details className="crowns-guide-item" key={num} open={index===0 ? true : undefined}>
                      <summary><span>{num}</span><strong>{title}</strong><b aria-hidden="true">+</b></summary>
                      <p>{desc}</p>
                    </details>)}
                </div>
                
              </>
            )}

            {page === "studio" && (access.is_owner
              ? <CrownsStudio key={year + ":" + (params.get("card") || "upload")} data={allData ? crownsStudioCatalog(allData,data,year) : data} refresh={refresh} urls={urls} initialCardId={Number(params.get("card") || 0)} />
              : <div className="crowns-message">Owner access required.</div>)}
          </>
        )}

      {selectedCard && data && (
        <CrownsViewer key={selectedCard.id} title={cardLabel(selectedCard,data.subjects)} face={face}
          src={selectedPath ? urls[selectedPath] : undefined}
          preview={<CardArtwork card={selectedFaces ?? selectedCard} series={data.series} urls={urls} face={face}/>}
          onFaceChange={setFace} onClose={()=>setSelectedId(null)}>
            <div className="crowns-modal__copy">
              <span className="crowns-eyebrow">{seriesName(selectedCard.series_slug)}</span>
              <h2>{cardLabel(selectedCard,data.subjects)}</h2>
              <div className="crowns-official-name"><span className="crowns-eyebrow">OFFICIAL CARD NAME</span><strong>{crownsOfficialName(selectedCard,data,selectedVariant)}</strong><button type="button" className="crowns-action crowns-action--outline" onClick={async()=>{try { await navigator.clipboard.writeText(crownsOfficialName(selectedCard,data,selectedVariant)); setCopyFeedback("Copied"); } catch { setCopyFeedback("Copy unavailable — select the name above."); }}}>COPY CARD NAME</button><small role="status">{copyFeedback}</small></div>
              <p>{[crownsSubjectNumber(selectedCard),selectedCard.release_year,selectedCard.classification,humanize(selectedVariant?.status ?? selectedCard.status)].filter(Boolean).join(" · ")}</p>
              {selectedCard.subject_match && <div className="crowns-special-pill">SUBJECT MATCH — permanent checklist number matches the jersey.</div>}
              <p>{data.series.find(s=>s.slug===selectedCard.series_slug)?.rarity ? crownsRarityLabel(data.series.find(s=>s.slug===selectedCard.series_slug)!.rarity) + " series" : ""}</p>
              {selectedCard.legacy && <div className="crowns-special-pill">LEGACY {selectedCard.legacy_reason ? `— ${selectedCard.legacy_reason}` : ""}</div>}
              {access.is_owner && <Link className="crowns-action crowns-action--outline" to={`/crowns/studio?card=${selectedCard.id}`} onClick={()=>setSelectedId(null)}>UPLOAD ARTWORK</Link>}
              {data.variants.some(v=>v.card_id===selectedCard.id) && <h3>PARALLELS & EDITIONS</h3>}
              {data.variants.some(v=>v.card_id===selectedCard.id) && <button type="button" className="crowns-action crowns-action--outline" onClick={()=>{setEdition(null);setFace("front");setCopyFeedback("");}}>VIEW STANDARD ARTWORK</button>}
              {data.variants.filter(v=>v.card_id===selectedCard.id).map(v=>(
                <div key={v.id}><button type="button" className="crowns-edition-row" aria-pressed={edition===v.id} onClick={()=>{setEdition(v.id);setFace("front");setCopyFeedback("");}}><strong>{v.name}</strong>
                  <span>{v.signature_one_of_one?"Planned 1/1":v.serial_limit?`/${v.serial_limit}`:humanize(v.variant_kind)}</span></button>{v.notes && <p>{v.notes}</p>}</div>
              ))}
              {selectedCard.notes && <><h3>COLLECTION NOTES</h3><p>{selectedCard.notes}</p></>}
            </div>
        </CrownsViewer>
      )}
    </div>
  );
}
