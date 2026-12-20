import { useEffect, useState } from "react";
import { getSupabaseClient } from "../../lib/supabase";
import { isUniversalThumbnail } from "../rankings/fighterPhotoProcessing";
import { ShaneContenderBadge, shaneContenderForSlug } from "./ShaneContenderSpotlight";

const thumbnailModules = import.meta.glob<{ default: string }>(
  "/public/assets/fighters/*-thumb.{webp,png,jpg,jpeg}",
  { eager: true, query: "?url" },
);

const thumbnailBySlug = new Map(
  Object.entries(thumbnailModules).map(([path]) => {
    const filename = path.split("/").at(-1) ?? "";
    return [filename.replace(/-thumb\.(webp|png|jpe?g)$/i, ""), path.replace(/^\/public/, "")] as const;
  }),
);

const thumbnailSlugAliases = new Map([
  ["jan-b-achowicz", "jan-blachowicz"],
  ["jan-błachowicz", "jan-blachowicz"],
  ["alexandre-pantoja", "alex-pantoja"],
  ["bobby-green", "king-green"],
  ["abdulrakhman-yakhyaev", "abdul-rakhman-yakhyaev"],
  ["mairon-santos-alves", "mairon-santos"],
]);

const remotePhotoBySlug = new Map([
  ["timmy-cuamba", "https://a.espncdn.com/i/headshots/mma/players/full/5123311.png"],
  ["arman-tsarukyan", "https://a.espncdn.com/i/headshots/mma/players/full/4419372.png"],
  ["mauricio-ruffy", "https://a.espncdn.com/i/headshots/mma/players/full/5122238.png"],
  ["patricio-pitbull", "https://a.espncdn.com/i/headshots/mma/players/full/2532870.png"],
  ["dooho-choi", "https://a.espncdn.com/i/headshots/mma/players/full/3093026.png"],
  ["alonzo-menifield", "https://a.espncdn.com/i/headshots/mma/players/full/3948876.png"],
  ["iwo-baraniewski", "https://a.espncdn.com/i/headshots/mma/players/full/5307810.png"],
  ["sean-sharaf", "https://a.espncdn.com/i/headshots/mma/players/full/5240957.png"],
  ["charles-jourdain", "https://a.espncdn.com/i/headshots/mma/players/full/4421978.png"],
  ["robelis-despaigne", "https://a.espncdn.com/i/headshots/mma/players/full/5189560.png"],
  ["michael-aswell-jr", "https://a.espncdn.com/i/headshots/mma/players/full/5212738.png"],
  ["joosang-yoo", "https://a.espncdn.com/i/headshots/mma/players/full/5282139.png"],
  ["ryan-gandra", "https://a.espncdn.com/i/headshots/mma/players/full/5291085.png"],
  ["ozzy-diaz", "https://a.espncdn.com/i/headshots/mma/players/full/4944080.png"],
  ["dan-hooker", "https://a.espncdn.com/i/headshots/mma/players/full/3109135.png"],
  ["salahdine-parnasse", "https://a.espncdn.com/i/headshots/mma/players/full/4312859.png"],
  ["fares-ziam", "https://a.espncdn.com/i/headshots/mma/players/full/4083018.png"],
  ["michael-page", "https://a.espncdn.com/i/headshots/mma/players/full/3022067.png"],
  ["michael-venom-page", "https://a.espncdn.com/i/headshots/mma/players/full/3022067.png"],
  ["nursulton-ruziboev", "https://a.espncdn.com/i/headshots/mma/players/full/4422103.png"],
  ["punahele-soriano", "https://a.espncdn.com/i/headshots/mma/players/full/4423214.png"],
  ["kurtis-campbell", "https://a.espncdn.com/i/headshots/mma/players/full/5310075.png"],
  ["trevor-peek", "https://a.espncdn.com/i/headshots/mma/players/full/5048900.png"],
  ["morgan-charriere", "https://a.espncdn.com/i/headshots/mma/players/full/4324622.png"],
  ["felipe-lima", "https://a.espncdn.com/i/headshots/mma/players/full/5101694.png"],
  ["losene-keita", "https://a.espncdn.com/i/headshots/mma/players/full/5192314.png"],
  ["muhammad-naimov", "https://a.espncdn.com/i/headshots/mma/players/full/4690540.png"],
  ["jean-silva", "https://a.espncdn.com/i/headshots/mma/players/full/5145766.png"],
  ["jose-miguel-delgado", "https://a.espncdn.com/i/headshots/mma/players/full/5223435.png"],
  ["joseph-morales", "https://a.espncdn.com/i/headshots/mma/players/full/4238229.png"],
  ["marwan-rahiki", "https://a.espncdn.com/i/headshots/mma/players/full/5302274.png"],
  ["waldo-cortes-acosta", "https://a.espncdn.com/i/headshots/mma/players/full/4903365.png"],
  ["david-martinez", "https://a.espncdn.com/i/headshots/mma/players/full/4503229.png"],
]);

const runtimePhotoBySlug = new Map<string, string>();
let runtimeMediaLoad: Promise<void> | null = null;

export function normalizeRuntimeFighterMediaMap(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {} as Record<string, string>;
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).filter(([slug, url]) => (
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
      && typeof url === "string"
      && /^https:\/\/a\.espncdn\.com\/i\/headshots\/mma\/players\/full\/[0-9]+\.png$/.test(url)
    )),
  ) as Record<string, string>;
}

async function loadRuntimeFighterMedia() {
  if (runtimeMediaLoad) return runtimeMediaLoad;
  runtimeMediaLoad = (async () => {
    const client = getSupabaseClient();
    if (!client) return;
    const { data, error } = await client.rpc("get_ufc_fighter_media_map");
    if (error) return;
    for (const [slug, url] of Object.entries(normalizeRuntimeFighterMediaMap(data))) {
      runtimePhotoBySlug.set(slug, url);
    }
  })();
  return runtimeMediaLoad;
}


export function fighterRemotePhotoPath(slug: string) {
  const canonicalSlug = thumbnailSlugAliases.get(slug) ?? slug;
  return remotePhotoBySlug.get(canonicalSlug) ?? null;
}

export function fighterThumbnailPath(slug: string) {
  const canonicalSlug = thumbnailSlugAliases.get(slug) ?? slug;
  return fighterRemotePhotoPath(canonicalSlug) ?? thumbnailBySlug.get(canonicalSlug) ?? null;
}

export function FighterThumbnail({ name, slug, officialHeadshot, fallbackPortrait, suppressContenderBadge = false }: {
  name: string;
  slug: string;
  /** undefined = normal resolver; null = deliberate empty for an unverified fighter. */
  officialHeadshot?: string | null;
  fallbackPortrait?: string | null;
  suppressContenderBadge?: boolean;
}) {
  const canonicalSlug = thumbnailSlugAliases.get(slug) ?? slug;
  const staticSource = fighterThumbnailPath(canonicalSlug);
  const [runtimeSource, setRuntimeSource] = useState(() => runtimePhotoBySlug.get(canonicalSlug) ?? null);
  const [failedSources, setFailedSources] = useState<Set<string>>(() => new Set());
  const shaneContender = shaneContenderForSlug(slug);
  // A curated official-only event must never silently fall back to old local
  // cutouts or unreviewed runtime URLs, even after a network image error.
  const officialOnly = officialHeadshot !== undefined;
  const source = officialOnly
    ? officialHeadshot && !failedSources.has(officialHeadshot) ? officialHeadshot : null
    : staticSource && !failedSources.has(staticSource)
      ? staticSource
      : runtimeSource && !failedSources.has(runtimeSource)
        ? runtimeSource
        : fallbackPortrait && !failedSources.has(fallbackPortrait) ? fallbackPortrait : null;

  useEffect(() => {
    if (source || officialOnly) return;
    let active = true;
    void loadRuntimeFighterMedia().then(() => {
      if (!active) return;
      setRuntimeSource(runtimePhotoBySlug.get(canonicalSlug) ?? null);
    });
    return () => {
      active = false;
    };
  }, [canonicalSlug, officialOnly, source]);

  const photo = !source ? (
    <i
      className="pick-fighter-thumbnail pick-fighter-thumbnail--fallback"
      aria-label={`${name} photo unavailable`}
      role="img"
    >
      {officialOnly ? null : (
        <svg viewBox="0 0 64 64" width="68%" height="68%" aria-hidden="true">
          <circle cx="32" cy="21" r="11" fill="currentColor" fillOpacity="0.56" />
          <path
            d="M12 57c1.4-13.2 8.1-20 20-20s18.6 6.8 20 20H12Z"
            fill="currentColor"
            fillOpacity="0.4"
          />
        </svg>
      )}
    </i>
  ) : (
    <span
      className="pick-fighter-photo-frame"
      data-universal={(!officialOnly && isUniversalThumbnail(source)) || undefined}
      aria-hidden="true"
    >
      <img
        className={`pick-fighter-thumbnail${officialHeadshot?.includes("/images/styles/event_results_athlete_headshot/") ? " pick-fighter-thumbnail--ufc-headshot" : ""}`}
        data-fighter-slug={canonicalSlug}
        src={source}
        alt=""
        loading="lazy"
        decoding="async"
        onError={() => setFailedSources((current) => new Set(current).add(source))}
      />
    </span>
  );

  if (!shaneContender || suppressContenderBadge) return photo;

  return (
    <span className="pick-fighter-thumbnail-wrap is-shane-contender">
      {photo}
      <ShaneContenderBadge fighters={[shaneContender]} />
    </span>
  );
}
