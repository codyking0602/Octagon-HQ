import type { CrownsCard, CrownsData, CrownsVariant } from "./crownsData";

export type ArtworkSelection = "standard" | number | null;
export function artworkCards(data:CrownsData) {
  return data.cards.filter(c=>c.release_year!=null && c.subject_number!=null && c.series_slug!=null);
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
