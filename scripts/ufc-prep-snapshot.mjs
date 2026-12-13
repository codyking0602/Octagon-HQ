// Read-only adapter for the existing daily task. No credentials or write path.
import { readFileSync } from "node:fs";
import { announcedUfcFights, parseUfcEventPage } from "../supabase/functions/sync-next-ufc-event/ufcEventParser.ts";
import { selectAndSequenceImportedBouts } from "../supabase/functions/sync-next-ufc-event/importPolicy.ts";
import { normalizeText } from "../supabase/functions/sync-next-ufc-event/normalization.ts";

const [, , url, input] = process.argv;
if (!/^https:\/\/www\.ufc\.com\/event\/[a-z0-9-]+$/.test(url ?? "")) {
  throw Error("Provide the exact official event URL and optional local HTML file");
}
async function officialPage() {
  const res = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw Error("UFC event unavailable: " + res.status);
  return res.text();
}
const html = input ? readFileSync(input,"utf8") : await officialPage();
const evidence = announcedUfcFights(html,url);
const result = { ...evidence, sections_confirmed: false, bouts: [] };
if (evidence.announced.every(b => b.section !== null)) {
  const { metadata, card } = parseUfcEventPage(html,url);
  const full = metadata.eventType === "numbered";
  const selected = selectAndSequenceImportedBouts(card.bouts, full ? "full" : "main");
  if (Date.parse(evidence.startsAt) !== Date.parse(metadata.starts_at)) throw Error("Start time conflict");
  result.metadata = metadata;
  result.sections_confirmed = selected.filter(b => b.section !== "prelim").length >= 4
    && (!full || selected.some(b => b.section === "prelim"));
  result.bouts = selected.map((b,index) => {
    const slug = name => normalizeText(name).replace(/ /g,"-");
    const red = b.red_fighter_source_id || slug(b.red_fighter_name);
    const blue = b.blue_fighter_source_id || slug(b.blue_fighter_name);
    return {
      bout_id: [b.section,red,blue].join("-"), position:index+1, section:b.section,
      weight_class:b.weight_class, red_fighter_slug:red, blue_fighter_slug:blue,
      red_fighter_name:b.red_fighter_name, blue_fighter_name:b.blue_fighter_name,
    };
  });
}
console.log(JSON.stringify(result,null,2));
