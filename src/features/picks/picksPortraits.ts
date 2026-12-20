// Resolve only known bundled portraits. An ambiguous surname falls back to the event artwork.
const portraits = Object.keys(import.meta.glob("/public/assets/fighters/*-spotlight.webp", {eager: true, query: "?url"}))
  .map(path => path.replace(/^\/public/, ""));
export function portraitFor(name: string) {
  const slug = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "-");
  if (!slug) return null;
  const matches = portraits.filter(path => path.endsWith("/"+slug+"-spotlight.webp") ||
    (!slug.includes("-") && path.endsWith("-"+slug+"-spotlight.webp")));
  return matches.length === 1 ? matches[0] : null;
}
