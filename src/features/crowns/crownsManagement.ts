import type { CrownsCard, CrownsData, CrownsSeries } from "./crownsData";
import { crownsPotentialYear } from "./crownsData";
import { artworkDraftYear } from "./crownsArtwork";

const closed = new Set(["crown-jewel","the-one-the-only"]);
const resting = new Set(["showcase","supersonic"]);
export function studioYear(value:string): number {
  if (!/^20\d{2}$/.test(value) || Number(value)<2026) throw new Error("Choose a release year from 2026 through 2099.");
  return Number(value);
}
export function studioSeriesOptions(series:CrownsSeries[], year:string):CrownsSeries[] {
  return series.filter(s=>s.active && !closed.has(s.slug) && !(year==="2027"&&resting.has(s.slug)) && !(Number(year)<2027 && (s.slug==="four-nations" || s.slug==="focus")))
    .sort((a,b)=>a.sort_order-b.sort_order || a.name.localeCompare(b.name));
}
export function studioHasArtwork(data:CrownsData,card:CrownsCard) {
  return Boolean(card.front_path || card.back_path || data.variants.some(v=>v.card_id===card.id && (v.front_path||v.back_path)) || data.copies.some(c=>c.card_id===card.id) || card.status==="printed");
}
export function studioNextNumber(data:CrownsData,year:string,slug:string):number {
  return 1+Math.max(0,...data.cards.filter(c=>String(c.release_year)===year && c.series_slug===slug).map(c=>c.subject_number??0));
}
export function studioPlanPatch(data:CrownsData,card:CrownsCard,year:string,slug:string,number:string,subjectMatch:boolean,finalize:boolean):Record<string,unknown> {
  const parsedYear=studioYear(year);
  const oldYear=crownsPotentialYear(card) ?? artworkDraftYear(card);
  if(!oldYear || card.release_year!=null || card.subject_number!=null || card.is_published || card.retired_at) throw new Error("Numbered releases are permanent. Only private planning records can be reassigned.");
  if(slug && !studioSeriesOptions(data.series,year).some(s=>s.slug===slug)) throw new Error("This design is not open for this release year.");
  if(studioHasArtwork(data,card) && (year!==oldYear || slug!==card.series_slug)) throw new Error("This draft has artwork or physical copies. Keep its year and design to preserve that artwork.");
  const detail=(card.notes??"").replace(/^20\d{2} (?:POTENTIAL SUBJECT|DESIGN DRAFT): /,"");
  if(finalize) {
    if(!slug || !/^[1-9]\d{0,5}$/.test(number)) throw new Error("Choose a design and enter a positive permanent subject number.");
    const n=Number(number);
    if(data.cards.some(c=>c.id!==card.id && c.release_year===parsedYear && c.series_slug===slug && c.subject_number===n)) throw new Error("That subject number is already reserved.");
    if(slug==="four-nations" && (n>5 || data.cards.some(c=>c.id!==card.id && c.release_year===parsedYear && c.series_slug===slug && c.subject_id===card.subject_id))) throw new Error("The Four Nations has five distinct annual subjects, numbered 1 through 5.");
    return {release_year:parsedYear,series_slug:slug,subject_number:n,subject_match:subjectMatch,notes:detail||null,updated_at:new Date().toISOString()};
  }
  return {series_slug:slug||null,notes:year+(slug?" DESIGN DRAFT: ":" POTENTIAL SUBJECT: ")+(detail||"Design and subject number TBD."),updated_at:new Date().toISOString()};
}
export function studioProduction(data:CrownsData,year:string) {
  const cards=data.cards.filter(c=>c.release_year!=null && !c.retired_at && (year==="all" || String(c.release_year)===year));
  return cards.map(card=>{
    const editions=[{id:card.id,kind:"cards" as const,name:"Standard",front:card.front_path,back:card.back_path,status:card.status},
      ...data.variants.filter(v=>v.card_id===card.id).map(v=>({id:v.id,kind:"variants" as const,name:v.name,front:v.front_path,back:v.back_path,status:v.status}))];
    const complete=editions.some(e=>e.front&&e.back);
    const printed=editions.some(e=>e.status==="printed");
    return {card,editions,complete,printed};
  });
}
