import { FighterPhoto } from "../rankings/FighterPhoto";
import type { RankingFighter } from "../rankings/rankingModel";
import { UFC_HOME_PORTRAIT_SLUGS } from "./ufcHomePortraitSlugs";

/** Source provenance for the approved Home migration; not a separate image library. */
export const UFC_HOME_PORTRAIT_PROOFS: ReadonlySet<string> = new Set(UFC_HOME_PORTRAIT_SLUGS);

export function UfcHomeFighterPortrait({ fighter }: { fighter: RankingFighter }) {
  return (
    <FighterPhoto
      key={fighter.slug}
      className="ufc-fighter-spotlight__photo"
      name={fighter.displayName}
      src={fighter.thumbUrl}
    />
  );
}
