import { crownsSeriesPreview } from "./crownsCatalog";
import { crownsCardFaces, type CrownsData } from "./crownsData";

export const homeFamilies = [
  { id: "classic", label: "Classic", series: "classic-base" },
  { id: "eclipse", label: "Eclipse", series: "eclipse-base" },
  { id: "nova", label: "Nova", series: "nova-base" },
  { id: "independent", label: "Independent Collections", series: "poster-collection" },
] as const;

const centralDate = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Chicago", year: "numeric", month: "numeric", day: "numeric",
});
export function crownsHomeDay(now = new Date()) {
  const parts = Object.fromEntries(centralDate.formatToParts(now).map(({type,value}) => [type,value]));
  return Math.floor(Date.UTC(Number(parts.year), Number(parts.month)-1, Number(parts.day)) / 86400000);
}

export function crownsHomeFeatures(data: CrownsData, day: number) {
  // The homepage is the released 2026 catalog for owners and collectors alike.
  // Do not rotate in unreleased studio drafts or borrow artwork from another edition.
  const released = data.cards.filter(card => card.release_year === 2026 && !card.retired_at);
  const preview = (slug: string) => crownsSeriesPreview(released, slug,
    data.series.find(s => s.slug === slug)?.featured_card_ids, "2026", data.variants);
  const families = homeFamilies.map(family => ({
    ...family,
    card: preview(family.series) ?? data.series.filter(s => s.family === family.id)
      .sort((a,b) => a.sort_order - b.sort_order || a.slug.localeCompare(b.slug))
      .map(s => preview(s.slug)).find(Boolean) ?? null,
  }));
  const ready = released.filter(card => {
    const artwork = crownsCardFaces(card, data.variants);
    const edition = card.front_path || card.back_path ? card :
      data.variants.find(v => v.card_id === card.id && (v.front_path || v.back_path));
    return Boolean(card.series_slug && data.series.some(s => s.slug === card.series_slug)
      && edition && (edition.status === "finished" || edition.status === "printed")
      && artwork.front_path && artwork.back_path);
  }).sort((a,b) => a.id - b.id);
  const daily = ready.length ? crownsCardFaces(ready[((day % ready.length) + ready.length) % ready.length]!, data.variants) : null;
  const paths = [...new Set([...families.map(f => f.card?.front_path), daily?.front_path, daily?.back_path]
    .filter((path): path is string => Boolean(path)))];
  return { families, daily, paths };
}
