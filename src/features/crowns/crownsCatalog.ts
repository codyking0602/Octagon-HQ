import type { CrownsCard, CrownsSeries, CrownsSubject, CrownsVariant } from "./crownsData";
import { crownsCardFaces } from "./crownsData";

export type CrownsPageKey = "home" | "my-cards" | "collections" | "family" | "series" | "gallery" | "guide" | "studio";

export function crownsRoute(pathname: string): { page: CrownsPageKey; slug: string | null } {
  const segments = pathname.split("/").filter(Boolean);
  if (segments[0] !== "crowns") return { page: "home", slug: null };
  const key = segments[1];
  if ((key === "family" || key === "series") && segments.length === 3) {
    return { page: key, slug: segments[2] ?? null };
  }
  if (key === "my-cards" || key === "collections" || key === "gallery" || key === "guide" || key === "studio") {
    return { page: key, slug: null };
  }
  return { page: "home", slug: null };
}

export interface CrownsGalleryFilters {
  search: string;
  family: string;
  series: string;
  status: string;
  sport?: string;
  rarity?: string;
  special?: string;
}
export function filterCrownsCatalog(
  cards: CrownsCard[],
  subjects: CrownsSubject[],
  series: CrownsSeries[],
  filters: CrownsGalleryFilters,
  variants: CrownsVariant[] = [],
): CrownsCard[] {
  const term = filters.search.trim().toLocaleLowerCase();
  const subjectsById = new Map(subjects.map(subject => [subject.id, subject]));
  const seriesBySlug = new Map(series.map(item => [item.slug, item]));
  const result = cards.filter(card => {
    const subject = subjectsById.get(card.subject_id);
    const design = card.series_slug ? seriesBySlug.get(card.series_slug) : null;
    const matchesTerm = !term || [
      subject?.name, card.title, card.classification, design?.name, card.subject_number == null ? null : String(card.subject_number).padStart(3,"0"),
    ].some(value => value?.toLocaleLowerCase().includes(term));
    const matchesFamily = filters.family === "all" || design?.family === filters.family;
    const matchesSeries = filters.series === "all"
      || (filters.series === "unassigned" ? card.series_slug === null : card.series_slug === filters.series);
    const editions = variants.filter(v => v.card_id === card.id);
    const special = filters.special || "all";
    const matchesSpecial = special === "all" ||
      (special === "subject-match" && card.subject_match === true) ||
      (special === "parallel" && editions.some(v => v.variant_kind === "parallel")) ||
      (special === "one-of-one" && editions.some(v => v.signature_one_of_one)) ||
      (special === "color-match" && editions.some(v => v.team_color_match)) ||
      (special === "legacy" && (card.legacy || editions.some(v => v.legacy)));
    return matchesTerm && matchesFamily && matchesSeries && matchesSpecial
      && (!filters.sport || filters.sport === "all" || (subject?.sport || card.classification) === filters.sport)
      && (!filters.rarity || filters.rarity === "all" || design?.rarity === filters.rarity)
      && (filters.status === "all" || card.status === filters.status);
  });
  return result.sort((a,b) => (seriesBySlug.get(a.series_slug || "")?.sort_order ?? 999) -
    (seriesBySlug.get(b.series_slug || "")?.sort_order ?? 999) ||
    (a.subject_number ?? a.source_row ?? a.id) - (b.subject_number ?? b.source_row ?? b.id));
}

export function crownsGalleryUrl(seriesSlug?: string | null) {
  return seriesSlug && seriesSlug !== "all"
    ? `/crowns/gallery?series=${encodeURIComponent(seriesSlug)}`
    : "/crowns/gallery";
}

export function crownsSeriesPreview(cards: CrownsCard[], slug: string, featured: Record<string, number> = {}, year = "all", variants: CrownsVariant[] = []): CrownsCard | null {
  const eligible = cards.filter(c => c.series_slug === slug && !c.retired_at && (year === "all" || String(c.release_year) === year))
    .map(c => crownsCardFaces(c, variants)).filter(c => Boolean(c.front_path));
  const explicit = year === "all"
    ? Object.keys(featured).sort((a,b) => b.localeCompare(a)).map(y => eligible.find(c => c.id === featured[y] && String(c.release_year) === y)).find(Boolean)
    : eligible.find(c => c.id === featured[year] && String(c.release_year) === year);
  return explicit ?? eligible[0] ?? null;
}
export function crownsSeriesLifecycle(slug: string): string | null {
  if (slug === "crown-jewel" || slug === "the-one-the-only") return "Retired";
  if (slug === "showcase" || slug === "supersonic") return "2027 hiatus";
  return null;
}

/** Display-only title case: never change the canonical series name or slug. */
export function crownsSeriesFilterLabel(series: CrownsSeries): string {
  const name = series.name.toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
  return name.replace(/\b(?:In|Of|And|The|To)\b/g, (word, offset) => offset === 0 ? word : word.toLowerCase());
}
export function crownsSeriesFilterOptions(series: CrownsSeries[], family: string): CrownsSeries[] {
  return series.filter(s => s.active !== false && (family === "all" || s.family === family))
    .sort((a,b) => crownsSeriesFilterLabel(a).localeCompare(crownsSeriesFilterLabel(b), "en"));
}
