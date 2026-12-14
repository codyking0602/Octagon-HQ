import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { CROWNS_FAMILIES } from "./CrownsCollections";
import { cardLabel, cardOrientation, crownsSubjectNumber, humanize, type CrownsData } from "./crownsData";

export type Owned = {
  copy_id: number; profile_id: string; card_id: number; variant_id: number | null;
  serial_number: number | null; confirmed_at: string;
};
type DisplayProps = { urls: Record<string, string>; onOpen: (id: number, variant: number | null, serial?: number | null) => void };

export function resolveOwned(copy: Owned, data: CrownsData) {
  const card = data.cards.find(c => c.id === copy.card_id);
  if (!card) return null;
  const variant = copy.variant_id === null ? undefined :
    data.variants.find(v => v.id === copy.variant_id && v.card_id === card.id);
  if (copy.variant_id !== null && !variant) return null;

  const series = data.series.find(s => s.slug === card.series_slug);
  const family = series?.family || "unassigned";
  const design = series?.name ?? "Unassigned";
  const year = String(card.release_year ?? "Undated");
  const edition = variant?.name ?? "Standard";
  const title = cardLabel(card, data.subjects);
  const limit = variant ? variant.serial_limit : card.standard_serial_limit;
  const serial = copy.serial_number == null ? "" : `#${copy.serial_number}${limit != null ? `/${limit}` : ""}`;
  const finish = variant?.signature_one_of_one || limit === 1 ? "unique" : variant?.variant_kind === "parallel" ? "parallel" : limit != null ? "numbered" : "standard";
  const label = [title, design, edition, serial, year].filter(Boolean).join(" · ");
  const familyLabel = CROWNS_FAMILIES[family]?.label ?? humanize(family);
  const subject = data.subjects.find(s => s.id === card.subject_id);
  return {
    copy, title, label, family, familyLabel, design, edition, year, serial, finish,
    order: series?.sort_order ?? Number.MAX_SAFE_INTEGER,
    front: variant ? variant.front_path : card.front_path,
    orientation: cardOrientation(card, data.series),
    special: !!variant || !!card.subject_match || limit === 1,
    search: [label, familyLabel, subject?.name, crownsSubjectNumber(card), variant?.variant_kind].join(" ").toLowerCase(),
  };
}
type Item = NonNullable<ReturnType<typeof resolveOwned>>;

export const ArtworkQueue = createContext<{visible:Set<string>; signing:boolean} | null>(null);

export function OwnedArtwork({ item, urls, onOpen, hero = false, slot, seen }: DisplayProps & { item: Item; hero?: boolean; slot?: number; seen?: Set<string> }) {
  const { copy, title, front, orientation, edition, serial, design, special, finish, family } = item;
  const src = front && urls[front];
  const queue = useContext(ArtworkQueue);
  const visible = queue?.visible;
  const well = useRef<HTMLSpanElement>(null);
  const lid = useRef<HTMLSpanElement>(null);
  const opening = useRef<Animation | null>(null);
  const openingTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (openingTimeout.current !== null) clearTimeout(openingTimeout.current);
    opening.current?.cancel();opening.current = null;
  }, []);
  const [entrance, setEntrance] = useState(false);
  const entryKey = `${slot}:${copy.copy_id}:${front}`;
  const [failed, setFailed] = useState("");
  const [retried, setRetried] = useState("");
  const waiting = front && queue?.signing && urls[front] === undefined;
  useEffect(() => {
    if (!front || !visible || !well.current || !waiting) return;
    if (hero || typeof IntersectionObserver === "undefined") {
      visible.add(front);
      return () => { visible.delete(front); };
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) visible.add(front);
      else visible.delete(front);
    }, {rootMargin:"200px"});
    observer.observe(well.current);
    return () => { observer.disconnect(); visible.delete(front); };
  }, [front, hero, visible, waiting]);
  useEffect(() => {
    if (!src || failed !== src || retried === src) return;
    const timer = setTimeout(() => { setRetried(src); setFailed(""); }, 600);
    return () => clearTimeout(timer);
  }, [src, failed, retried]);
  const open = () => {
    if (opening.current) return;
    const select = () => onOpen(copy.card_id, copy.variant_id, copy.serial_number);
    const panel = lid.current;
    if (!src || failed === src || !panel?.animate || window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) {
      select();return;
    }
    // The removable acrylic lid lifts from its bottom tabs; only the lid moves.
    const animation = panel.animate([
      {transform:"perspective(460px) rotateX(0deg)",opacity:1},
      {transform:"perspective(460px) translateY(-12%) rotateX(-38deg)",opacity:.86,offset:.48},
      {transform:"perspective(460px) translateY(-38%) rotateX(-82deg)",opacity:0},
    ],{duration:360,easing:"cubic-bezier(.22,.68,.32,1)",fill:"forwards"});
    opening.current = animation;
    const finish = () => {
      if (opening.current !== animation) return;
      if (openingTimeout.current !== null) clearTimeout(openingTimeout.current);
      openingTimeout.current = null;
      opening.current = null;
      select();
      animation.cancel();
    };
    animation.onfinish = finish;
    openingTimeout.current = setTimeout(finish, 420);
  };
  return <button type="button" className={hero ? "crowns-focus-card" : "crowns-case"}
    data-special={special} data-finish={finish} data-family={family} aria-label={"View " + item.label}
    onClick={open}>
    <span ref={well} className="crowns-well crowns-magnetic-case" data-orientation={orientation}>
      <span className="crowns-magnetic-case__recess" aria-hidden="true"/>
      {src && failed !== src
        ? <img src={src} alt={title} fetchPriority={hero ? "high" : "auto"} loading={hero ? "eager" : "lazy"} decoding="async" className={entrance ? "crowns-rushmore-arrival" : undefined}
          style={hero ? {animationDelay: `${((slot ?? 1)-1)*100}ms`} : undefined}
          onLoad={() => { if (hero && seen && !seen.has(entryKey)) { seen.add(entryKey); setEntrance(true); } }}
          onError={() => setFailed(src)} />
        : <span className="crowns-magnetic-case__placeholder">{waiting || (src && retried !== src) ? "Loading…" : "Artwork unavailable"}</span>}
      <span ref={lid} className="crowns-magnetic-case__lid" aria-hidden="true"><span className="crowns-magnetic-case__magnet"/></span>
    </span>
    {!hero && <span className="crowns-plate">
      <strong>{title}</strong>
      <small>{design}</small>
      {(copy.variant_id !== null || serial) && <small>{[copy.variant_id !== null && edition, serial].filter(Boolean).join(" · ")}</small>}
      {finish === "unique" && <span className="crowns-case-finish">ONE OF ONE</span>}
    </span>}
  </button>;
}

const facets = { year: "Year", familyLabel: "Family", design: "Design", edition: "Edition" };
type Facet = keyof typeof facets;
const keys = Object.keys(facets) as Facet[];
const compare = new Intl.Collator("en", { numeric: true, sensitivity: "base" }).compare;
const families = Object.keys(CROWNS_FAMILIES);
function familyOrder(key: string) {
  const index = families.indexOf(key);
  return index < 0 ? families.length : index;
}
function byDesign(a: Item, b: Item) {
  return familyOrder(a.family) - familyOrder(b.family) || compare(a.family, b.family)
    || a.order - b.order || compare(a.design, b.design);
}
const sorts = {
  "Family & design": byDesign,
  "Newest owned": (a: Item, b: Item) => Date.parse(b.copy.confirmed_at) - Date.parse(a.copy.confirmed_at),
  "Name A–Z": (a: Item, b: Item) => compare(a.title, b.title),
  "Year": (a: Item, b: Item) => (Number(b.year) || 0) - (Number(a.year) || 0),
  "Design": (a: Item, b: Item) => compare(a.design, b.design),
  "Edition": (a: Item, b: Item) => compare(a.edition, b.edition),
};

export function CrownsVault({ items, total, urls, onOpen, shared = false }: DisplayProps & { items: Item[]; total: number; shared?: boolean }) {
  const [large, setLarge] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<keyof typeof sorts>("Family & design");
  const [filters, setFilters] = useState<Partial<Record<Facet, string>>>({});
  const active = keys.filter(key => filters[key]);
  const terms = query.trim().toLowerCase().split(/\s+/);
  const filtered = active.length > 0 || !!query.trim();
  const options = useMemo(() => keys.map(key => {
    const values = [...new Set(items.map(item => item[key]))].sort(compare);
    return { key, values: key === "year" ? values.reverse() : values };
  }), [items]);
  const results = items.filter(item => active.every(key => filters[key] === item[key])
    && terms.every(word => item.search.includes(word)));
  results.sort((a,b) => sorts[sort](a,b) || compare(a.title,b.title)
    || Number(a.copy.variant_id !== null) - Number(b.copy.variant_id !== null)
    || compare(a.edition,b.edition) || compare(a.serial,b.serial));
  const groups = new Map<string, Item[]>();
  for (const item of results) {
    const key = sort === "Family & design" ? item.familyLabel : "";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(item);
  }
  return <section className="crowns-vault" data-large={large} aria-label="The CROWNS Vault">
    <div className="crowns-personal-heading">
      <h2>The CROWNS Vault</h2>
      <span role="status">{filtered ? results.length + " of " : ""}{total} {total === 1 ? "card" : "cards"} owned</span>
    </div>
    {items.length > 0 && <>
      <div className="crowns-vault-tools">
        <label>
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
          <input type="search" aria-label="Search collection" placeholder="Search" value={query} onChange={e => setQuery(e.target.value)} />
        </label>
        <button type="button" aria-expanded={expanded} aria-controls="vault-options" onClick={() => setExpanded(!expanded)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 7h5m4 0h11M2 17h11m4 0h5"/><circle cx="9" cy="7" r="2"/><circle cx="15" cy="17" r="2"/></svg>
          Sort & filter{active.length ? ` (${active.length})` : ""}
        </button>
        <button type="button" aria-label="Enlarge cards" title="Enlarge cards" aria-pressed={large} onClick={() => setLarge(!large)}>
          <svg viewBox="0 0 24 24" aria-hidden="true">{large
            ? <path d="M3 3h18v18H3zM9 3v18m6-18v18M3 9h18M3 15h18"/>
            : <path d="M3 3h18v18H3zM12 3v18M3 12h18"/>}</svg>
        </button>
      </div>
      <div id="vault-options" hidden={!expanded}>
        <label>Sort by<select value={sort} onChange={e => setSort(e.target.value as keyof typeof sorts)}>
          {Object.keys(sorts).filter(name => !shared || name !== "Newest owned").map(name => <option key={name}>{name}</option>)}
        </select></label>
        {options.map(({key, values}) => <label key={key}>{facets[key]}
          <select aria-label={facets[key]} value={filters[key] ?? ""} onChange={e => setFilters({...filters, [key]: e.target.value})}>
            <option value="">All</option>
            {values.map(value => <option key={value}>{value}</option>)}
          </select>
        </label>)}
      </div>
      {filtered && <div className="crowns-vault-summary">
        {active.map(key => <span key={key}>{filters[key]}</span>)}
        <button type="button" onClick={() => { setFilters({}); setQuery(""); }}>Clear filters</button>
      </div>}
      {!results.length && <p>No cards match your search and filters.</p>}
      {[...groups].map(([family, cards]) => <div key={family}>
        {family && <h3>{family}</h3>}
        <div className="crowns-vault-grid">
          {cards.map(item => <OwnedArtwork key={item.copy.copy_id} item={item} urls={urls} onOpen={onOpen} />)}
        </div>
      </div>)}
    </>}
  </section>;
}
