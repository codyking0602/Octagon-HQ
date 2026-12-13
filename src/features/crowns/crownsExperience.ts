/** Presentation only: never mutate the uploaded artwork or catalog metadata. */
const families = ["classic", "eclipse", "nova", "independent"] as const;
const inserts = ["showcase", "best-in-the-world", "immortalized", "lunar", "crown-jewel", "supersonic", "dreamscape", "focus", "four-nations", "the-one-the-only", "poster-collection"] as const;
type Theme = typeof families[number] | typeof inserts[number] | "neutral";
export type CrownsExperience = { theme: Theme; tier: "base" | "signature" | "premium" | "ultra" | "one-of-one" };
const normalize = (value?: string | null) => (value ?? "").toLowerCase().trim().replace(/[_\s]+/g, "-");
export function crownsExperience(input: { family?: string | null; series?: string | null; rarity?: string | null; serialLimit?: number | null; signatureOneOfOne?: boolean } = {}): CrownsExperience {
  const series = normalize(input.series), family = normalize(input.family), rarity = normalize(input.rarity);
  const theme = inserts.find(value => value === series) ?? families.find(value => value === family || series === value + "-base") ?? "neutral";
  const tier = input.signatureOneOfOne || input.serialLimit === 1 ? "one-of-one" :
    rarity === "ultra-rare" || rarity === "ultra" ? "ultra" :
    rarity === "premium" ? "premium" : rarity === "signature" ? "signature" : "base";
  return { theme, tier };
}
