const fighterPhotoModules = import.meta.glob<{ default: string }>(
  "/public/assets/fighters/*-spotlight.{webp,png,jpg,jpeg}",
  { eager: true, query: "?url" },
);

const spotlightPhotoSlugAliases = new Map([
  ["ian-garry", "ian-machado-garry"],
  ["alex-pantoja", "alexandre-pantoja"],
  ["abdul-rakhman-yakhyaev", "abdulrakhman-yakhyaev"],
]);

const spotlightPhotoBySlug = new Map(
  Object.entries(fighterPhotoModules)
    .filter(([path]) => /-spotlight\.(webp|png|jpe?g)$/i.test(path))
    .map(([path]) => {
      const filename = path.split("/").at(-1) ?? "";
      const assetSlug = filename
        .replace(/\.(webp|png|jpe?g)$/i, "")
        .replace(/-spotlight$/i, "");
      const slug = spotlightPhotoSlugAliases.get(assetSlug) ?? assetSlug;
      return [slug, path.replace(/^\/public/, "")] as const;
    }),
);

// Previously verified official full-body sources only. Local reviewed cutouts take precedence.
const remoteSpotlightPhotoBySlug = new Map([
  ["joshua-van", "https://www.ufc.com/images/styles/athlete_bio_full_body/s3/2026-05/VAN_JOSHUA_L_BELT_05-09.png?itok=emXQEdHo"],
  ["arman-tsarukyan", "https://dmxg5wxfqgb4u.cloudfront.net/styles/athlete_bio_full_body/s3/2024-01/TSARUKYAN_ARMAN_L_12-02.png?itok=0le9exxO"],
  ["mauricio-ruffy", "https://www.ufc.com/images/styles/athlete_bio_full_body/s3/2026-02/RUFFY_MAURICIO_L_01-31.png?itok=HFHVC1L-"],
]);

function canonicalSpotlightSlug(slug: string) {
  return spotlightPhotoSlugAliases.get(slug) ?? slug;
}

/** Local, reviewed cutouts only for the Rankings Reveal. No cross-role fallback. */
export function localFighterSpotlightPath(slug: string): string | undefined {
  return spotlightPhotoBySlug.get(canonicalSpotlightSlug(slug));
}

/** Fight previews may also use the existing official full-body source references. */
export function fighterSpotlightPath(slug: string): string | undefined {
  return localFighterSpotlightPath(slug)
    ?? remoteSpotlightPhotoBySlug.get(canonicalSpotlightSlug(slug));
}
