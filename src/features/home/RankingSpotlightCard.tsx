import { CenterStage } from "./spotlight/CenterStage";
import ufcMark from "./spotlight/ufc.svg";
import { Link } from "react-router-dom";
import { FighterPhoto } from "../rankings/FighterPhoto";
import { UfcHomeFighterPortrait } from "./UfcHomeFighterPortrait";
import type { RankingFighter } from "../rankings/rankingModel";
import { resolveWatchMomentAction } from "../rankings/rankingPresentation";

export function RankingSpotlightCard({ fighter, compact = false, eventName, eventOpponent, eventWeightClass }: {
  fighter: RankingFighter;
  compact?: boolean;
  eventName?: string;
  eventOpponent?: string;
  eventWeightClass?: string;
}) {
  const watchAction = resolveWatchMomentAction(fighter.slug);
  if (compact) {
    const number = eventName?.match(/^UFC \d+\b/i)?.[0];
    const context = eventOpponent ? [number, `VS ${eventOpponent}`].filter(Boolean).join(" · ") : fighter.resumeTag;
    return (
      <CenterStage
        key={fighter.slug}
        sport="ufc"
        label="UFC Fighter Spotlight"
        name={fighter.displayName}
        profile={{ to: `/fighters/${fighter.slug}` }}
        portraitLabel={`View ${fighter.displayName} profile photo`}
        portrait={<UfcHomeFighterPortrait fighter={fighter} />}
        team="UFC"
        logo={ufcMark}
        identity={eventWeightClass || fighter.division}
        context={eventOpponent || context?.length <= 32 ? context : undefined}
        eventDay={!!eventOpponent}
        stats={[
          { label: "ALL-TIME", value: fighter.rank > 0 ? `#${fighter.rank}` : null },
          { label: "UFC RECORD", value: fighter.visibleStats.ufcRecord },
          { label: "TITLE WINS", value: fighter.visibleStats.titleFightWins },
          { label: "OVR", value: fighter.ovr },
        ]}
        video={watchAction?.url}
      />
    );
  }

  return (
    <section className="surface-card ranking-spotlight" aria-labelledby="ranking-spotlight-title">
      <div className="ranking-spotlight__fighter">
        <FighterPhoto
          className="ranking-spotlight__photo"
          name={fighter.displayName}
          src={fighter.thumbUrl}
        />
        <div className="ranking-spotlight__copy">
          <p className="eyebrow">RANKING SPOTLIGHT</p>
          <h2 id="ranking-spotlight-title">{fighter.displayName}</h2>
          <p>
            <b>#{fighter.rank} ALL-TIME</b>
            <span aria-hidden="true"> · </span>
            {fighter.division}
            <span aria-hidden="true"> · </span>
            {fighter.visibleStats.ufcRecord}
            <span aria-hidden="true"> · </span>
            {fighter.ovr} OVR
          </p>
        </div>
      </div>

      <div className="ranking-spotlight__actions">
        {watchAction ? (
          <a
            className="secondary-action ranking-spotlight__watch"
            href={watchAction.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            WATCH MOMENT ↗
          </a>
        ) : null}
        <Link
          className="secondary-action"
          to={`/fighters/${fighter.slug}`}
        >
          VIEW PROFILE →
        </Link>
      </div>
    </section>
  );
}
