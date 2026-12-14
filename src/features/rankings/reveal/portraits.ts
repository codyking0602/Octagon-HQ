import { UFC_HOME_PORTRAIT_SLUGS } from "../../home/ufcHomePortraitSlugs";
import { getFighter } from "../rankingModel";
import type { Movement } from "./history";

const cutouts = new Set(["kayla-harrison", "ciryl-gane", "alex-pereira", "charles-oliveira"]);

export const fighterName = (slug: string) => getFighter(slug)?.name ?? slug.replaceAll("-", " ");

export async function portraits(moves: Movement[]) {
  const decoded = new Map<string, HTMLImageElement>();
  await Promise.all(moves.map(async ({ slug }) => {
    const url = cutouts.has(slug) ? `/assets/fighters/${slug}-spotlight.webp`
      : UFC_HOME_PORTRAIT_SLUGS.some(id => id === slug)
      ? `/assets/fighters/${slug}.home.webp` : getFighter(slug)?.thumbUrl;
    if (!url) return;
    const image = new Image();
    image.alt = "";
    image.src = url;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([image.decode(), new Promise((_, reject) => {
        timer = setTimeout(reject, 4500);
      })]);
      if (image.naturalWidth) decoded.set(slug, image);
    } catch { /* Keep the typographic treatment for this entire sequence. */ }
    finally { clearTimeout(timer); }
  }));
  return decoded;
}
