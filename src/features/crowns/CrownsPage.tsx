import { useCallback, useEffect, useMemo, useState, useRef } from "react";
import { Link, Navigate, useLocation, useSearchParams } from "react-router-dom";
import { useCrownsAccess } from "./CrownsAccess";
import { CrownsHome } from "./CrownsHome";
import { crownsHomeDay, crownsHomeFeatures } from "./crownsHomeFeatures";
import { CrownsAdminMenu } from "./CrownsAdminMenu";
import { CrownsMyCards } from "./CrownsMyCards";
import { CrownsWishlistButton } from "./CrownsRequests";
import { CrownsWordmark } from "./CrownsWordmark";
import { CrownsShareButton } from "./CrownsShareButton";
import { CrownsChecklist } from "./CrownsChecklist";
import { ArtworkQueue } from "./CrownsVault";
import { CrownsViewer } from "./CrownsViewer";
import { spotlightArtwork, useSpotlightHistory } from "./crownsSpotlight";
import {
  CROWNS_FAMILIES, CrownsCollectionDirectory, CrownsFamilyDetail,
  CrownsSeriesDetail,
} from "./CrownsCollections";
import { crownsRoute, filterCrownsCatalog, crownsSeriesFilterLabel, crownsSeriesFilterOptions } from "./crownsCatalog";
import {
  type CrownsCard, type CrownsData, type CrownsSeries,
  cardLabel, cardOrientation, humanize, loadCrowns, signedCrownsImages, officialCrownsCatalog, crownsCardFaces, crownsRarityLabel, crownsReleaseYears, crownsReleaseCatalog, crownsStudioCatalog, crownsPlanningCards, crownsPotentialYear, crownsReleaseCounts, crownsOfficialName,
} from "./crownsData";
import { CrownsContextHelp } from "./CrownsCollectorHelp";
import { CrownsOwnerStudio } from "./CrownsOwnerStudio";
import { artworkDraftYear } from "./crownsArtwork";
import { resolveCrownsCardShare } from "./crownsCardShare";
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
  const route = crownsRoute(location.pathname);
  const page = route.page;
  const [params, setParams] = useSearchParams();
  const [allData, setData] = useState<CrownsData | null>(null);
  const [preferredYear,setPreferredYear] = useState(() => {
    try { return localStorage.getItem("crowns-release-year") || "2026"; } catch { return "2026"; }
  });
  const years = useMemo(() => {
    if(!allData) return [];
    const official=crownsReleaseYears(allData);
    if(!access.is_owner || crownsRoute(location.pathname).page!=="studio") return official;
    return [...new Set([...official,...crownsPlanningCards(allData,"all").map(c=>crownsPotentialYear(c)??artworkDraftYear(c)??"").filter(Boolean)])].sort();
  }, [allData,access.is_owner,location.pathname]);
  const sharedCardQuery = page === "gallery" && params.has("card") ? params.toString() : "";
  const year = sharedCardQuery ? "2026" : crownsRoute(location.pathname).page === "my-cards" ? "all" : !access.is_owner || crownsRoute(location.pathname).page === "home" ? "2026" : preferredYear === "all" || years.includes(preferredYear) ? preferredYear : years[0] ?? "all";
  const data = useMemo(() => allData ? crownsReleaseCatalog(allData,year) : null, [allData,year]);
  const counts = data ? crownsReleaseCounts(data) : null;
  const [homeDay, setHomeDay] = useState(crownsHomeDay);
  const homeSeen = useRef(new Set<string>());
  const rushmoreSeen = useRef(new Set<string>());
  const homePriority = useRef<string[]>([]);
  const homeFeatures = useMemo(() => data && page === "home" ? crownsHomeFeatures(data, homeDay) : null, [data, page, homeDay]);
  useEffect(() => {
    if (page !== "home") return;
    const refreshDay = () => setHomeDay(crownsHomeDay());
    refreshDay();
    const timer = window.setInterval(refreshDay, 60_000);
    window.addEventListener("focus", refreshDay);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", refreshDay); };
  }, [page]);
  useEffect(() => { homePriority.current = homeFeatures?.paths ?? []; }, [homeFeatures]);
  const [copyFeedback,setCopyFeedback] = useState("");
  const [signing, setSigning] = useState(true);
  const [artworkError, setArtworkError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [visible] = useState(() => new Set<string>());
  const priority = useRef<string[]>([]);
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
  const [ownedSerial, setOwnedSerial] = useState<number | null>(null);
  const artworkKey = selectedId + ":" + edition;
  const history = useSpotlightHistory(artworkKey);
  const [moreFilters,setMoreFilters] = useState(false);
  const [galleryMode, setGalleryMode] = useState<"checklist" | "artwork">("checklist");

  const refresh = useCallback(async () => {
    try {
      const next = await loadCrowns(access.is_owner);
      setData(next);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load the CROWNS catalog.");
    } finally {
      setLoading(false);
    }
  }, [access.is_owner]);

  useEffect(() => { if (!access.loading && access.can_view) void refresh(); }, [refresh, access.loading, access.can_view]);
  useEffect(() => {
    if (!allData || access.loading || !access.can_view) return;
    const controller = new AbortController();
    const catalog = access.is_owner ? crownsStudioCatalog(allData, officialCrownsCatalog(allData), "all") : crownsReleaseCatalog(allData,"2026");
    setSigning(true);
    setArtworkError(false);
    void signedCrownsImages(catalog, {
      signal: controller.signal,
      priority: () => [...priority.current, ...homePriority.current, ...visible],
      onBatch: (links, missing) => {
        if (missing.length) setArtworkError(true);
        setUrls(current => {
          const next = {...current, ...links};
          for (const path of missing) next[path] ??= "";
          return next;
        });
      },
    }).catch(() => {
      if (!controller.signal.aborted) setArtworkError(true);
    }).finally(() => {
      if (!controller.signal.aborted) setSigning(false);
    });
    const renew = () => setAttempt(value => value + 1);
    const timer = setTimeout(renew, 50 * 60 * 1000);
    window.addEventListener("online", renew);
    return () => {
      controller.abort();
      clearTimeout(timer);
      window.removeEventListener("online", renew);
    };
  }, [allData, access.is_owner, access.loading, access.can_view, attempt, visible]);

  const sharedCard = useMemo(()=>data && sharedCardQuery ? resolveCrownsCardShare(data,new URLSearchParams(sharedCardQuery)) : null,[data,sharedCardQuery]);
  useEffect(()=>{
    if (!data || !sharedCardQuery) return;
    setSelectedId(sharedCard?.card.id ?? null);
    setEdition(sharedCard?.variant?.id ?? null);
    setOwnedSerial(null);setFace("front");setCopyFeedback("");
  },[data,sharedCardQuery,sharedCard]);
  const closeCard = () => {
    setSelectedId(null);
    if (sharedCardQuery) setParams(current=>{
      const next = new URLSearchParams(current);next.delete("card");next.delete("edition");return next;
    },{replace:true});
  };
  const selectedCard = data?.cards.find(card => card.id === selectedId) ?? null;
  const selectedVariant = data?.variants.find(v=>v.card_id===selectedId && v.id===edition);
  const selectedArtwork = selectedVariant ?? selectedCard;
  useEffect(() => {
    priority.current = [selectedArtwork?.front_path, selectedArtwork?.back_path].filter((p): p is string => !!p);
  }, [selectedArtwork]);
  const preparing = signing && [selectedArtwork?.front_path, selectedArtwork?.back_path].some(path => path && urls[path] === undefined);
  const seriesOptions = crownsSeriesFilterOptions(data?.series ?? [], family);
  const requestedSeries = params.get("series") || "all";
  const activeSeries = seriesOptions.some(s=>s.slug===requestedSeries) ? requestedSeries : "all";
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
    setSelectedId(id); setOwnedSerial(null); setFace("front"); setCopyFeedback("");
    const card = data?.cards.find(c=>c.id===id);
    setEdition(card && !card.front_path && !card.back_path ? data?.variants.find(v=>v.card_id===id && (v.front_path||v.back_path))?.id ?? null : null);
  };

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [location.pathname]);

  return (
    <div className={"crowns-page"+(page === "home" ? " crowns-page--home" : page === "my-cards" ? " crowns-page--personal" : "")}>
      <header className="crowns-masthead">
        <Link to="/crowns" className="crowns-masthead__brand">
          <span><CrownsWordmark /><small>CARD COMPANY</small></span>
        </Link>
        <div className="crowns-masthead__aside">
          <CrownsShareButton />
          {page === "my-cards" ? <CrownsAdminMenu owner={access.is_owner} /> :
            access.is_owner && <Link className="crowns-back crowns-upload-link" to="/crowns/studio?view=dashboard">STUDIO</Link>}
          <Link to="/" className="crowns-back">THE HQ ↗</Link>
        </div>
      </header>

      {access.is_owner && page !== "home" && page !== "my-cards" && years.length > 0 && <div className="crowns-release-picker">
        <label htmlFor="crowns-release-year">RELEASE YEAR</label>
        <select id="crowns-release-year" aria-label="Release year" value={year} onChange={e=>{
          const next = e.target.value;
          setPreferredYear(next);
          try { localStorage.setItem("crowns-release-year",next); } catch { /* session state still works */ }
          setSelectedId(null); setEdition(null); setCopyFeedback("");
          setFamily("all"); setStatus("all"); setSpecial("all"); setRarity("all"); setSport("all"); setParams(page === "studio" && params.get("view") ? {view:params.get("view")!} : {});
        }}>
          {years.map(y=><option key={y} value={y}>{y}</option>)}
          <option value="all">All Years</option>
        </select>
      </div>}
      <nav className="crowns-nav" aria-label="CROWNS sections">
        {([
          ["home", "Home", "/crowns"],
          ["my-cards", "My Cards", "/crowns/my-cards"],
          ["collections", "Collections", "/crowns/collections"],
          ["gallery", "Checklist", "/crowns/gallery"],
        ] as string[][]).map(([key, name, path]) =>
          <Link key={key} className={page === key || ((page === "family" || page === "series") && key === "collections") ? "is-current" : ""} to={path!}>{name}</Link>)}
      </nav>

      {loading ? <div className="crowns-message">Loading the collection…</div> : error
        ? <div className="crowns-message" role="alert">{error} <button onClick={() => void refresh()}>Retry</button></div>
        : data && (
          <>
            {artworkError && <div className="crowns-message" role="status">Some artwork couldn’t load. <button type="button" onClick={() => setAttempt(n => n + 1)}>Retry artwork</button></div>}
            {page === "home" && homeFeatures && <CrownsHome onOpen={openCard} data={data} urls={urls} features={homeFeatures} seen={homeSeen.current} signing={signing} onExplore2026={()=>{setPreferredYear("2026"); try { localStorage.setItem("crowns-release-year","2026"); } catch { /* session selection */ }}} />}
            {page === "my-cards" && <ArtworkQueue.Provider value={{visible, signing}}><CrownsMyCards data={data} urls={urls} owner={access.is_owner} seen={rushmoreSeen.current} onOpen={(id,variant,serial)=>{setSelectedId(id);setEdition(variant);setOwnedSerial(serial ?? null);setFace("front");setCopyFeedback("");}} /></ArtworkQueue.Provider>}
            {page === "collections" && <CrownsCollectionDirectory data={data} />}
            {page === "family" && route.slug && (
              <CrownsFamilyDetail family={route.slug} data={data} urls={urls} year={year} owner={access.is_owner} />
            )}
            {page === "series" && route.slug && (
              <CrownsSeriesDetail onOpen={openCard} slug={route.slug} data={data} urls={urls} owner={access.is_owner} year={year} refresh={refresh} />
            )}

            {sharedCardQuery && !sharedCard && <div className="crowns-message" role="status">This card or edition is not available in the released checklist.</div>}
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
                    {seriesOptions.map(s=><option value={s.slug} key={s.slug}>{crownsSeriesFilterLabel(s)}</option>)}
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
                <CrownsContextHelp terms={["subject-number","subject-match","parallel","color-match","numbered-edition","legacy","rarity"]} label="Checklist terms" />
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
                {anyGalleryFilters && filtered.length > 0 && (
                  <div className="crowns-gallery-clear">
                    <button type="button" onClick={clearGalleryFilters}>CLEAR FILTERS</button>
                  </div>
                )}
              </>
            )}

            {page === "guide" && <Navigate to="/crowns/collections" replace />}

            {page === "studio" && (access.is_owner
              ? <CrownsOwnerStudio key={year} data={allData ?? data} release={data} year={year} refresh={refresh} urls={urls}
                view={params.get("view") || (params.has("card") ? "upload" : "dashboard")} cardId={Number(params.get("card") || 0)} />
              : <div className="crowns-message">Owner access required.</div>)}
          </>
        )}

      {selectedCard && data && (edition === null || selectedVariant) && (
        <CrownsViewer key={artworkKey} {...spotlightArtwork(selectedCard, selectedVariant, data, urls, ownedSerial)}
          history={history} signing={preparing} face={face} onFaceChange={setFace} onClose={closeCard}>
            <div className="crowns-modal__copy">
              <div className="crowns-official-name"><span className="crowns-eyebrow">OFFICIAL CARD NAME</span><strong>{crownsOfficialName(selectedCard,data,selectedVariant)}</strong><button type="button" className="crowns-action crowns-action--outline" onClick={async()=>{try { await navigator.clipboard.writeText(crownsOfficialName(selectedCard,data,selectedVariant)); setCopyFeedback("Copied"); } catch { setCopyFeedback("Copy unavailable — select the name above."); }}}>COPY CARD NAME</button><small role="status">{copyFeedback}</small></div>
              <p>{[selectedCard.classification,humanize(selectedVariant?.status ?? selectedCard.status)].filter(Boolean).join(" · ")}</p>
              {selectedCard.subject_match && <div className="crowns-special-pill">SUBJECT MATCH — permanent checklist number matches the jersey.</div>}
              <p>{data.series.find(s=>s.slug===selectedCard.series_slug)?.rarity ? crownsRarityLabel(data.series.find(s=>s.slug===selectedCard.series_slug)!.rarity) + " series" : ""}</p>
              {(selectedVariant?.legacy ?? selectedCard.legacy) && <div className="crowns-special-pill">LEGACY {!selectedVariant && selectedCard.legacy_reason ? `— ${selectedCard.legacy_reason}` : ""}</div>}
              <CrownsContextHelp label="Card details" terms={["subject-number","rarity",...(selectedCard.subject_match ? ["subject-match"] as const : []),...(selectedCard.legacy || data.variants.some(v=>v.card_id===selectedCard.id && v.legacy) ? ["legacy"] as const : []),...(data.variants.some(v=>v.card_id===selectedCard.id) ? ["parallel","color-match","numbered-edition"] as const : selectedCard.standard_serial_limit ? ["numbered-edition"] as const : [])]} />
              {access.is_owner && <Link className="crowns-action crowns-action--outline" to={`/crowns/studio?card=${selectedCard.id}`} onClick={()=>setSelectedId(null)}>UPLOAD ARTWORK</Link>}
              {data.variants.some(v=>v.card_id===selectedCard.id) && <h3>PARALLELS & EDITIONS</h3>}
              {data.variants.some(v=>v.card_id===selectedCard.id) && <button type="button" className="crowns-action crowns-action--outline" onClick={()=>{setEdition(null);setOwnedSerial(null);setFace("front");setCopyFeedback("");}}>VIEW STANDARD ARTWORK</button>}
              {data.variants.filter(v=>v.card_id===selectedCard.id).map(v=>(
                <div key={v.id}><button type="button" className="crowns-edition-row" aria-pressed={edition===v.id} onClick={()=>{setEdition(v.id);setOwnedSerial(null);setFace("front");setCopyFeedback("");}}><strong>{v.name}</strong>
                  <span>{v.signature_one_of_one?(v.status==="finished"||v.status==="printed"?"1/1":"Planned 1/1"):v.serial_limit?`/${v.serial_limit}`:humanize(v.variant_kind)}</span></button>{v.notes && <p>{v.notes}</p>}</div>
              ))}
              <CrownsWishlistButton key={selectedCard.id+":"+edition} card={selectedCard} variant={selectedVariant} onNavigate={()=>setSelectedId(null)}/>
              {selectedCard.notes && <><h3>COLLECTION NOTES</h3><p>{selectedCard.notes}</p></>}
            </div>
        </CrownsViewer>
      )}
    </div>
  );
}
