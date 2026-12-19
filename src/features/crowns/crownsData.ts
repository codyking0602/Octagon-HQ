import {useDerivatives, derivativeKey, encodeCardFace} from "./crownsImagePresets";
import { getSupabaseClient } from "../../lib/supabase";
import { artworkProgress, artworkDraftYear } from "./crownsArtwork";

export type CardStatus = "planned" | "designing" | "finished" | "printed";
export interface CrownsSubject {
  id: number; name: string; subject_kind: string; sport: string | null; notes: string | null;
}
export interface CrownsSeries {
  slug: string; name: string; family: string; series_kind: string;
  rarity: string; orientation: "portrait" | "landscape"; description: string; sort_order: number; accent: string | null; active: boolean; featured_card_ids?: Record<string, number>;
}
export interface CrownsTemplate {
  id: number; name: string; series_slug: string | null; canva_reference: string | null; notes: string | null;
}
export interface CrownsCard {
  id: number; subject_id: number; series_slug: string | null; template_id: number | null;
  source_sheet: string | null; source_row: number | null; classification: string | null; requested_by: string | null;
  legacy_design_code: string | null; title: string | null; status: CardStatus;
  front_path: string | null; back_path: string | null; is_published: boolean;
  legacy: boolean; legacy_reason: string | null; intended_print_qty: number;
  notes: string | null; updated_at: string;
  orientation_override: "portrait" | "landscape" | null;
  release_year?: number | null;
  subject_number?: number | null;
  subject_match?: boolean;
  personal_release?: boolean;
  retired_at?: string | null;
  retirement_reason?: string | null;
  standard_serial_limit?: number | null;
}
export interface CrownsVariant {
  id: number; card_id: number; name: string; variant_kind: string;
  border_treatment: string | null; pattern_treatment: string | null;
  team_color_match: boolean; jersey_number_match: boolean; serial_limit: number | null;
  signature_one_of_one: boolean; legacy: boolean; front_path: string | null; back_path: string | null;
  status: CardStatus; notes: string | null;
}
export interface CrownsCopy {
  id: number; card_id: number; variant_id: number | null;
  serial_number: number | null; status: string; notes: string | null;
}
export interface CrownsData {
  subjects: CrownsSubject[]; series: CrownsSeries[]; templates: CrownsTemplate[];
  cards: CrownsCard[]; variants: CrownsVariant[]; copies: CrownsCopy[];
}

export function crownsClient() {
  const client = getSupabaseClient();
  if (!client) throw new Error("The CROWNS database isn't connected.");
  return client;
}

export async function loadCrowns(owner = true): Promise<CrownsData> {
  const client = crownsClient();
  if (!owner) {
    const [subjects, series, cards, variants] = await Promise.all([
      client.from("crowns_member_subjects").select("*").order("name"),
      client.from("crowns_member_series").select("*").order("sort_order"),
      client.from("crowns_member_cards").select("*").order("id"),
      client.from("crowns_member_variants").select("*").order("id"),
    ]);
    for (const response of [subjects, series, cards, variants]) {
      if (response.error) throw new Error(response.error.message);
    }
    return { subjects: (subjects.data ?? []) as CrownsSubject[], series: (series.data ?? []) as CrownsSeries[], cards: (cards.data ?? []) as CrownsCard[], variants: (variants.data ?? []) as CrownsVariant[], templates: [], copies: [] };
  }
  const [subjects, series, templates, cards, variants, copies] = await Promise.all([
    client.from("crowns_subjects").select("*").order("name"),
    client.from("crowns_series").select("*").order("sort_order"),
    client.from("crowns_templates").select("*").order("id"),
    client.from("crowns_cards").select("*").is("retired_at",null).order("id"),
    client.from("crowns_variants").select("*").order("id"),
    client.from("crowns_copies").select("*").order("id"),
  ]);
  for (const response of [subjects, series, templates, cards, variants, copies]) {
    if (response.error) throw new Error(response.error.message);
  }
  return {
    subjects: (subjects.data ?? []) as CrownsSubject[],
    series: (series.data ?? []) as CrownsSeries[],
    templates: (templates.data ?? []) as CrownsTemplate[],
    cards: ((cards.data ?? []) as CrownsCard[]).filter(c => c.release_year != null || artworkDraftYear(c) != null || crownsPotentialYear(c) != null),
    variants: (variants.data ?? []) as CrownsVariant[],
    copies: (copies.data ?? []) as CrownsCopy[],
  };
}

export async function createCrownsRow(table: string, payload: Record<string, unknown>) {
  const { error } = await crownsClient().from(table).insert(payload);
  if (error) throw new Error(error.message);
}
export async function updateCrownsRow(table: string, idColumn: string, id: number | string, payload: Record<string, unknown>) {
  const { error } = await crownsClient().from(table).update(payload).eq(idColumn, id);
  if (error) throw new Error(error.message);
}

export const CROWNS_ASSETS_BUCKET = "crowns-card-assets";
const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/avif"]);

export async function uploadCardFace(
  kind: "cards" | "variants", id: number, side: "front" | "back", file: File,
): Promise<string> {
  if (!allowedTypes.has(file.type)) throw new Error("Use a PNG, JPEG, WebP, or AVIF image.");
  if (file.size > 20 * 1024 * 1024) throw new Error("Card images must be 20 MB or less.");
  const ext = file.type === "image/png" ? "png" : file.type === "image/jpeg" ? "jpg" : file.type === "image/avif" ? "avif" : "webp";
  const path = `${kind}/${id}/${side}-${crypto.randomUUID()}.${ext}`;
  const client = crownsClient();
  const table = kind === "cards" ? "crowns_cards" : "crowns_variants";
  const { data: existing, error: lookupError } = await client.from(table)
    .select("id,front_path,back_path,status").eq("id",id).single();
  if (lookupError || !existing) throw new Error("The selected card or edition is unavailable.");
  if (useDerivatives) {
    const previews = await encodeCardFace(file);
    for (const {preset,blob} of previews) {
      const uploaded = await client.storage.from(CROWNS_ASSETS_BUCKET)
        .upload(derivativeKey(path,preset),blob,{contentType:"image/webp",upsert:false});
      if (uploaded.error) throw new Error(uploaded.error.message);
    }
  }
  const { error } = await client.storage.from(CROWNS_ASSETS_BUCKET)
    .upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw new Error(error.message);
  const { data: saved, error: saveError } = await client.from(table).update({
    [`${side}_path`]: path,
    status: artworkProgress(existing.status, side === "front" ? path : existing.front_path, side === "back" ? path : existing.back_path),
    ...(kind === "cards" ? { updated_at: new Date().toISOString() } : {}),
  }).eq("id",id).select("id").single();
  if (saveError || !saved) throw new Error(saveError?.message || "Artwork could not be linked to the selected card.");
  return path;
}

type ImageLoadOptions = {
  priority?: () => Iterable<string>;
  onBatch?: (urls: Record<string, string>, missing: string[]) => void;
  signal?: AbortSignal;
};

export async function signedCrownsImages(data: CrownsData, options: ImageLoadOptions = {}) {
  const artwork = [...data.cards, ...data.variants];
  const pending = new Set<string>();
  // Issue front links before unused backs. Only paths from this authorized
  // catalog can enter the queue, even when a higher-priority request arrives.
  for (const side of ["front_path", "back_path"] as const) {
    for (const item of artwork) if (item[side]) pending.add(item[side]);
  }
  const urls: Record<string, string> = {};
  if (!pending.size) return urls;
  const bucket = crownsClient().storage.from(CROWNS_ASSETS_BUCKET);
  async function worker() {
    while (pending.size && !options.signal?.aborted) {
      const batch = new Set<string>();
      for (const path of options.priority?.() ?? []) {
        if (pending.delete(path)) batch.add(path);
        if (batch.size === 48) break;
      }
      for (const path of pending) {
        if (batch.size === 48) break;
        pending.delete(path);
        batch.add(path);
      }
      for (let attempt = 0; batch.size && attempt < 2; attempt++) {
        let timeout: ReturnType<typeof setTimeout> | undefined;
        const result: Record<string,string> = {};
        try {
          const response = await Promise.race([
            bucket.createSignedUrls([...batch], 3600),
            new Promise<null>(resolve => { timeout = setTimeout(() => resolve(null), 6000); }),
          ]);
          for (const item of response?.data ?? []) {
            if (item.path && item.signedUrl && batch.delete(item.path)) {
              result[item.path] = item.signedUrl;
            }
          }
        } catch { /* Retry only unresolved links. Successful batches stay usable. */ }
        finally { clearTimeout(timeout); }
        if (options.signal?.aborted) return;
        Object.assign(urls, result);
        options.onBatch?.(result, attempt === 1 ? [...batch] : []);
        if (batch.size && attempt === 0) {
          await new Promise(resolve => setTimeout(resolve, 350));
          if (options.signal?.aborted) return;
        }
      }
    }
  }
  await Promise.all([worker(), worker()]);
  return urls;
}

export function cardLabel(card: CrownsCard, subjects: CrownsSubject[]) {
  const subject = subjects.find(s => s.id === card.subject_id);
  return card.title?.trim() || subject?.name || "Untitled card";
}
export function cardOrientation(card: CrownsCard, series: CrownsSeries[]): "portrait" | "landscape" {
  return card.orientation_override || series.find(s => s.slug === card.series_slug)?.orientation || "portrait";
}
export function humanize(label: string) {
  return label.replace(/-/g, " ").replace(/\b\w/g, match => match.toUpperCase());
}

/** A permanent subject ordinal is not a physical copy serial number. */
export function crownsSubjectNumber(card: CrownsCard) {
  if (card.subject_number == null) return null;
  return card.series_slug === "the-one-the-only"
    ? `SUBJECT ${String(card.subject_number).padStart(2,"0")} OF 02`
    : `SUBJECT ${String(card.subject_number).padStart(3,"0")}`;
}

export function officialCrownsCatalog(data: CrownsData): CrownsData {
  const cards = data.cards.filter(c => c.release_year != null && !c.retired_at);
  const ids = new Set(cards.map(c => c.id));
  return { ...data, cards, variants: data.variants.filter(v => ids.has(v.card_id)),
    copies: data.copies.filter(c => ids.has(c.card_id)) };
}

export function crownsCardFaces(card: CrownsCard, variants: CrownsVariant[]) {
  // A parallel is a separate artwork treatment. Never mix the two faces of different editions.
  if (card.front_path || card.back_path) return card;
  const artwork = variants.find(v => v.card_id === card.id && (v.front_path || v.back_path));
  return artwork ? { ...card, front_path: artwork.front_path, back_path: artwork.back_path } : card;
}

/** Preserve the stable database value while presenting the approved collector-facing tier. */
export function crownsRarityLabel(rarity:string):string {
  return rarity === "standard" ? "Base" : humanize(rarity);
}

/** Annual release selection is independent of the subject ordinal and artwork status. */
export function crownsReleaseYears(data: CrownsData): string[] {
  return [...new Set(officialCrownsCatalog(data).cards.map(c => String(c.release_year)))].sort();
}
export function crownsReleaseCatalog(data: CrownsData, year: string): CrownsData {
  const official = officialCrownsCatalog(data);
  const cards = official.cards.filter(c => year === "all" || String(c.release_year) === year);
  const ids = new Set(cards.map(c => c.id));
  const designs = new Set(cards.map(c => c.series_slug));
  const lineup2027 = new Set(["classic-base","best-in-the-world","immortalized","eclipse-base","lunar","four-nations","nova-base","dreamscape","focus","poster-collection","guest-edition"]);
  const visibleSeries = official.series.flatMap(s => year === "2027"
    ? lineup2027.has(s.slug) ? [s] : designs.has(s.slug) ? [{...s, active:false, name: `${s.name} (on hiatus)`}] : []
    : designs.has(s.slug) || (year === "all" && lineup2027.has(s.slug)) ? [s] : []);
  return { ...official, cards, series: visibleSeries,
    variants: official.variants.filter(v => ids.has(v.card_id)), copies: official.copies.filter(c => ids.has(c.card_id)) };
}
export function crownsPotentialYear(c: CrownsCard): string | null {
  if (c.retired_at || c.release_year != null || c.subject_number != null || c.series_slug || c.is_published) return null;
  return c.notes?.match(/^(20\d{2}) POTENTIAL SUBJECT: /)?.[1] ?? null;
}
export function crownsPlanningCards(data: CrownsData, year: string): CrownsCard[] {
  return data.cards.filter(c => {
    const planned = crownsPotentialYear(c) ?? artworkDraftYear(c);
    return planned != null && (year === "all" || planned === year);
  }).sort((a,b) => cardLabel(a,data.subjects).localeCompare(cardLabel(b,data.subjects)));
}
/** Private artwork development is separate from the official numbered checklist. */
export function crownsStudioCatalog(all: CrownsData, release: CrownsData, year: string): CrownsData {
  const drafts = all.cards.filter(c => artworkDraftYear(c) != null && (year === "all" || artworkDraftYear(c) === year));
  const cards = [...release.cards, ...drafts];
  const ids = new Set(cards.map(c => c.id));
  return { ...release, cards, series: all.series, variants: all.variants.filter(v => ids.has(v.card_id)), copies: all.copies.filter(c => ids.has(c.card_id)) };
}
export function crownsReleaseCounts(data: CrownsData) {
  return { cards: data.cards.length, designs: data.series.filter(s=>s.active !== false).length,
    subjects: new Set(data.cards.map(c=>c.subject_id)).size };
}
/** Collector-facing name. Never treat a subject ordinal or an unconfirmed print quantity as a serial. */
export function crownsOfficialName(card: CrownsCard, data: CrownsData, variant?: CrownsVariant): string {
  const design = data.series.find(s=>s.slug===card.series_slug);
  const family = design && design.family !== "independent" ? humanize(design.family) : "";
  const series = design?.series_kind === "base" ? "Base" : design?.name;
  const limit = variant ? (variant.signature_one_of_one ? 1 : variant.serial_limit) : card.standard_serial_limit;
  const serial = limit === 1 ? "1/1" : limit && limit > 1 ? `/${limit}` : "";
  const legacy = card.legacy || variant?.legacy ? ["Legacy",card.legacy_reason].filter(Boolean).join(" ") : "";
  return [card.release_year,"CROWNS",family,series,cardLabel(card,data.subjects),variant?.name,legacy,serial].filter(Boolean).join(" ");
}

/** Owner-only writes use the existing server-enforced RLS policies, and require a returned row. */
export async function studioCreatePotential(name:string,kind:string,sport:string,year:number) {
  const client=crownsClient();
  const trimmed=name.trim();
  if(!trimmed || trimmed.length>160 || !Number.isInteger(year) || year<2026 || year>2099) throw new Error("Enter a subject name and a valid planning year.");
  // Reuse an existing subject identity rather than create a duplicate for another release.
  const {data:subjects,error:lookup}=await client.from("crowns_subjects").select("id,name,sport").order("id");
  if(lookup) throw new Error(lookup.message);
  let subject=(subjects??[]).find(s=>s.name.trim().toLocaleLowerCase()===trimmed.toLocaleLowerCase());
  if(!subject) {
    const {data:created,error}=await client.from("crowns_subjects").insert({name:trimmed,subject_kind:kind,sport:sport.trim()||null}).select("id,name,sport").single();
    if(error||!created) throw new Error(error?.message||"Subject could not be saved.");
    subject=created;
  }
  const {data:existing,error:readError}=await client.from("crowns_cards").select("id,notes,series_slug,release_year,subject_number").eq("subject_id",subject.id).is("retired_at",null);
  if(readError) throw new Error(readError.message);
  if((existing??[]).some(c=>c.release_year===year || (c.release_year==null && c.notes?.startsWith(year+" POTENTIAL SUBJECT: ")) || (c.release_year==null&&c.notes?.startsWith(year+" DESIGN DRAFT: ")))) throw new Error("This subject already has a card or planning record for that year. Use the existing record.");
  const {data:saved,error}=await client.from("crowns_cards").insert({subject_id:subject.id,title:subject.name,classification:subject.sport,notes:year+" POTENTIAL SUBJECT: Design and subject number TBD."}).select("id").single();
  if(error||!saved) throw new Error(error?.message||"Planning record could not be saved. Retry to reuse the saved subject.");
  return saved.id as number;
}
export async function studioUpdatePlan(card:CrownsCard,patch:Record<string,unknown>) {
  let query=crownsClient().from("crowns_cards").update(patch).eq("id",card.id).is("release_year",null).is("subject_number",null).is("retired_at",null).eq("is_published",false).eq("updated_at",card.updated_at);
  query=card.series_slug==null?query.is("series_slug",null):query.eq("series_slug",card.series_slug);
  const {data,error}=await query.select("id").single();
  if(error||!data) throw new Error(error?.message||"The planning record changed. Refresh before trying again.");
}
export async function studioUpdateConfirmed(table:"crowns_series"|"crowns_cards"|"crowns_variants",key:"slug"|"id",id:string|number,patch:Record<string,unknown>) {
  const {data,error}=await crownsClient().from(table).update(patch).eq(key,id).select(key).single();
  if(error||!data) throw new Error(error?.message||"Change was not saved.");
}

/** Includes retired but reserved subject numbers; never offer one already reserved. */
export async function studioSuggestedNumber(year:number,slug:string):Promise<number> {
  const {data,error}=await crownsClient().from("crowns_cards").select("subject_number").eq("release_year",year).eq("series_slug",slug).eq("number_released",false).not("subject_number","is",null).order("subject_number",{ascending:false}).limit(1);
  if(error)throw new Error(error.message);
  return 1+(data?.[0]?.subject_number??0);
}
