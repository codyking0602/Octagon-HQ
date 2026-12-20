import { CrownsPreview } from "./CrownsDisplay";
import { Link } from "react-router-dom";
import type { CrownsCard, CrownsData } from "./crownsData";
import { cardLabel, humanize, crownsSubjectNumber, crownsCardFaces } from "./crownsData";

export function CrownsChecklist({
  cards, data, urls, onOpen, owner,
}: {
  cards: CrownsCard[];
  data: CrownsData;
  urls: Record<string, string>;
  onOpen: (cardId: number) => void;
  owner: boolean;
}) {
  const subjectById = new Map(data.subjects.map(subject => [subject.id, subject]));
  const seriesBySlug = new Map(data.series.map(series => [series.slug, series]));
  return (
    <div className="crowns-checklist" aria-label="CROWNS card checklist">
      {cards.map(card => {
        const subject = subjectById.get(card.subject_id);
        const series = card.series_slug ? seriesBySlug.get(card.series_slug) : null;
        const face = crownsCardFaces(card,data.variants);
        const image = face.front_path ? urls[face.front_path] : null;
        const number = crownsSubjectNumber(card);
        const variants = data.variants.filter(v => v.card_id === card.id);
        return (
          <article data-crowns-thumb={face.front_path} className="crowns-checklist-row" key={card.id}>
            <button type="button" className="crowns-checklist-row__main" onClick={() => onOpen(card.id)}
              aria-label={`View ${cardLabel(card,data.subjects)}, ${series?.name ?? "unassigned"}`}>
              {image
                ? <span className="crowns-checklist-row__art"><CrownsPreview sourcePath={face.front_path} src={image} alt="" loading="lazy" /></span>
                : <span className="crowns-checklist-row__number">{card.subject_number == null ? "—" : String(card.subject_number).padStart(3,"0")}</span>}
              <span className="crowns-checklist-row__content">
                <strong>{cardLabel(card,data.subjects)}</strong>
                <small>{[number, card.release_year?.toString(), subject?.sport || card.classification, series?.name || "Design unassigned"]
                  .filter(Boolean).join(" · ")}</small>
                <small>{[card.subject_match && "SUBJECT MATCH", card.legacy && "LEGACY",
                  variants.some(v=>v.signature_one_of_one) && "PLANNED 1/1",
                  variants.some(v=>v.variant_kind==="parallel") && "PARALLEL"].filter(Boolean).join(" · ")}</small>
              </span>
              {owner && <span className={`crowns-status crowns-status--${card.status}`}>{humanize(card.status)}</span>}
              <span className="crowns-checklist-row__chevron" aria-hidden="true">›</span>
            </button>
            {owner && <Link className="crowns-checklist-row__edit" to={`/crowns/studio?card=${card.id}`} aria-label={`Upload artwork for ${cardLabel(card,data.subjects)}`}>UPLOAD</Link>}
          </article>
        );
      })}
    </div>
  );
}
