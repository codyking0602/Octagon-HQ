import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { cardLabel, cardOrientation, crownsSubjectNumber, humanize, type CrownsCard, type CrownsData, type CrownsVariant } from "./crownsData";
import { crownsExperience } from "./crownsExperience";
import { crownsCardShare } from "./crownsCardShare";

export function spotlightArtwork(card: CrownsCard, variant: CrownsVariant | undefined, data: CrownsData, urls: Record<string,string>, serial?: number | null) {
  const series = data.series.find(s => s.slug === card.series_slug);
  const limit = variant ? variant.serial_limit : card.standard_serial_limit;
  const experience = crownsExperience({
    family: series?.family, series: card.series_slug, rarity: series?.rarity,
    serialLimit: limit, signatureOneOfOne: variant?.signature_one_of_one,
  });
  const artwork = variant ?? card;
  const title = cardLabel(card, data.subjects);
  const subject = data.subjects.find(s => s.id === card.subject_id)?.name;
  const number = serial != null ? `#${serial}${limit != null ? `/${limit}` : ""}` :
    experience.tier === "one-of-one" ? "1/1" : limit ? `/${limit}` : null;
  return {
    title, shareCard: crownsCardShare(card,data,variant), experience, orientation: cardOrientation(card, data.series),
    frontPath: artwork.front_path ?? undefined, backPath: artwork.back_path ?? undefined,
    frontSrc: artwork.front_path ? urls[artwork.front_path] : undefined,
    backSrc: artwork.back_path ? urls[artwork.back_path] : undefined,
    parallel: variant?.variant_kind === "parallel",
    collection: [card.release_year, series?.family && humanize(series.family), series?.name].filter(Boolean).join(" · "),
    detail: [subject !== title && subject, crownsSubjectNumber(card), variant?.name, number].filter(Boolean).join(" · "),
  };
}

// Only suppress an immediate return to the same artwork on this page.
export function useSpotlightHistory(key: string) {
  const last = useRef<{ key: string; at: number } | null>(null);
  return {
    reveal: last.current?.key !== key || performance.now() - last.current.at > 4500,
    dismissed: () => { last.current = { key, at: performance.now() }; },
  };
}

export function useReducedMotion() {
  const [media] = useState(() => window.matchMedia?.("(prefers-reduced-motion: reduce)"));
  const [reduced, setReduced] = useState(!!media?.matches);
  useEffect(() => {
    const change = () => setReduced(media.matches);
    media?.addEventListener("change", change);
    return () => media?.removeEventListener("change", change);
  }, [media]);
  return reduced;
}

type Face = "front" | "back";
type Ready = Record<Face, boolean>;

// Decode the actual mounted faces. Only the selected edition can complete a load.
export function useArtworkReady(front?: string, back?: string, signing = false) {
  const frontRef = useRef<HTMLImageElement>(null);
  const backRef = useRef<HTMLImageElement>(null);
  const [ready, setReady] = useState<Ready | null>(null);
  useLayoutEffect(() => {
    setReady(null);
    let live = true;
    const result = { front: false, back: false };
    const finish = () => {
      if (!live) return;
      clearTimeout(timeout);
      setReady({ ...result });
    };
    // Offer a decoded side after the wait limit, but accept a late face too.
    const timeout = setTimeout(finish, 8000);
    const images = { front: frontRef.current, back: backRef.current };
    const load = async (side: Face) => {
      const image = images[side];
      if (!image) return;
      try {
        if (image.decode) await image.decode();
        else if (!image.complete) await new Promise<void>(resolve => {
          image.onload = image.onerror = () => resolve();
        });
      } catch { /* A broken face must not block the other side. */ }
      if (live) result[side] = image.complete && image.naturalWidth > 0;
    };
    void Promise.all([load("front"), load("back")]).then(() => { if (!signing) finish(); });
    return () => {
      live = false;
      clearTimeout(timeout);
      for (const image of Object.values(images)) if (image) image.onload = image.onerror = null;
    };
  }, [front, back, signing]);
  return { ready, frontRef, backRef };
}
