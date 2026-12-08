import type { CrownsCard, CrownsData, CrownsVariant } from "./crownsData";

export type ArtworkSelection = "standard" | number | null;
export function artworkDraftYear(c: CrownsCard): string | null {
  if (c.retired_at || c.release_year != null || c.subject_number != null || !c.series_slug || c.is_published) return null;
  return c.notes?.match(/^(20\d{2}) DESIGN DRAFT: /)?.[1] ?? null;
}
export function artworkCards(data:CrownsData) {
  return data.cards.filter(c=>(c.release_year!=null && !c.retired_at && c.subject_number!=null && c.series_slug!=null) || artworkDraftYear(c)!=null);
}
export function artworkTarget(data:CrownsData, subjectId:number|null, cardId:number|null, edition:ArtworkSelection):
  {kind:"cards";row:CrownsCard}|{kind:"variants";row:CrownsVariant}|null {
  if(subjectId===null || cardId===null || edition===null) return null;
  const card=artworkCards(data).find(c=>c.id===cardId && c.subject_id===subjectId);
  if(!card) return null;
  if(edition==="standard") return {kind:"cards",row:card};
  const variant=data.variants.find(v=>v.id===edition && v.card_id===card.id);
  return variant ? {kind:"variants",row:variant} : null;
}
export function artworkProgress(status:string, front:string|null, back:string|null) {
  return status==="printed" ? "printed" : front && back ? "finished" : front || back ? "designing" : "planned";
}

/** Use the picker-provided order, with a preview/swap step for pickers that reorder files. */
export function orderedArtworkPair<T>(files:readonly T[]):[T,T]|null {
  return files.length===2 ? [files[0]!,files[1]!] : null;
}
