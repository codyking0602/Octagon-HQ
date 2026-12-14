import { crownsOfficialName, type CrownsCard, type CrownsData, type CrownsVariant } from "./crownsData";

export type CrownsCardShare = {title:string; url:string};
const memberRelease = (card:CrownsCard) => card.release_year === 2026 && !card.retired_at;

/** Only the existing member release may be shared as a catalog link. No asset or collector identifiers. */
export function crownsCardShare(card:CrownsCard, data:CrownsData, variant?:CrownsVariant):CrownsCardShare|undefined {
  if (!memberRelease(card) || (variant && variant.card_id !== card.id)) return undefined;
  const query = new URLSearchParams({card:String(card.id),edition:variant?String(variant.id):"standard"});
  return {title:crownsOfficialName(card,data,variant),url:"/crowns/gallery?"+query};
}
function positiveId(value:string|null):number|null {
  if (!value || !/^[1-9]\d*$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id)?id:null;
}
/** Resolve only against the already authorized catalog; never substitute another edition. */
export function resolveCrownsCardShare(data:CrownsData, params:URLSearchParams) {
  const id = positiveId(params.get("card"));
  const edition = params.get("edition");
  const card = data.cards.find(c=>c.id===id && memberRelease(c));
  if (!card) return null;
  if (edition==="standard") return {card,variant:null};
  const variantId = positiveId(edition);
  const variant = data.variants.find(v=>v.id===variantId && v.card_id===card.id);
  return variant?{card,variant}:null;
}
