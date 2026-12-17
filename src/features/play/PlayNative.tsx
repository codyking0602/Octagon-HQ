import { useId, type ReactNode } from "react";
import { Link } from "react-router-dom";
import type { PlayGameId } from "./playRegistry";
import { isWeeklyChallengePeriod } from "./challengeCadencePresentation";
import mystery from "./artwork/mystery.webp";
import cup from "./artwork/cup.webp";
import buzzer from "./artwork/buzzer.webp";

const images = import.meta.glob<string>("./artwork/*.svg", { eager: true, import: "default", query: "?url" });

// Sort only the entries already authorized by the sport's registry.
const emblems = {
  "gm-nba": "nbagm", "gm-football": "nflgm", "wheel-football": "wheel", "wheel-ufc": "ufcwheel",
  auction: "auction", "draft-room": "draft", millionaire: "money", "who-am-i": "who",
  "find-leader": "leader", "sports-feud": "feud", "bar-trivia": "trivia", "average-fan": "fan",
  wavelength: "wave", "higher-lower": "high", "hit-the-number": "target", "blind-resume": "blind",
} satisfies Partial<Record<PlayGameId, string>>;
const order = Object.keys(emblems);

export function gameEmblem(game: string) {
  const mark = emblems[game.replaceAll("_", "-") as keyof typeof emblems];
  return mark ? images[`./artwork/${mark}.svg`] : undefined;
}

export interface CasualEntry {
  id: string;
  title: string;
  disabled?: boolean;
  open: () => void;
}

export function CasualGames({ games, label, children }: {
  games: CasualEntry[]; label: string; children?: ReactNode;
}) {
  const entries = games.map(game => ({ ...game, key: game.id.replaceAll("_", "-") }));
  entries.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
  return <section className="play-casual" aria-label={label}>
    <h2>{label}</h2>
    <div className="play-casual__grid">
      {entries.map(({ key, title, disabled, open }) => {
        const mark = gameEmblem(key);
        const name = key === "gm-football" ? "NFL GM" : key === "average-fan" ? "Are You Smarter Than an Average Fan?"
          : key === "blind-resume" ? "Blind Résumé" : title;
        return <button type="button" key={key} data-game={key} onClick={open} disabled={disabled}>
          {mark && <img width="43" height="43" alt="" src={mark} />}
          <span>{name}{key === "gm-football" && <small>Monthly &amp; solo</small>}</span>
        </button>;
      })}
    </div>
    {children}
  </section>;
}

function Trophy() {
  return <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round">
    <path d="M6 3h12v6a6 6 0 0 1-12 0V3ZM6 5H2v2a5 5 0 0 0 5 5m11-7h4v2a5 5 0 0 1-5 5m-5 3v4m-3 0h6l2 3H7l2-3Z" />
  </svg>;
}

export function PlayHeading({ record, member }: { record: boolean; member: boolean }) {
  return <header className="play-v2__heading">
    <h1>{record ? "My record" : "Play"}</h1>
    {member && <Link to={record ? "?" : "?record=1"}>{record ? "← Back to Play" : <><Trophy /> My record ›</>}</Link>}
  </header>;
}

// Only public game identity selects art. No subject, setup, reveal or score data.
const covers: Record<string, [string, string, string?]> = {
  who_am_i: [mystery, "Who", "Am I?"], average_fan: [buzzer, "Average", "Fan"],
  find_leader: [cup, "Find the", "Leader"], sports_feud: ["feud", "Sports", "Feud"],
  bar_trivia: ["trivia", "Bar", "Trivia"], millionaire: ["money", "Millionaire"],
  wavelength: ["wave", "Wavelength"], higher_lower: ["high", "Higher", "or Lower"],
  blind_resume: ["blind", "Blind", "Résumé"], hit_the_number: ["target", "Hit the", "Number"],
};

export function fullWeek(version?: string) {
  return /-weekly-v\d+$/.test(version ?? "");
}

export function weeklyPeriod(day?: string, version?: string) {
  return isWeeklyChallengePeriod(day, version) || fullWeek(version);
}

export function periodText(day: string, showRange: boolean) {
  const start = new Date(day + "T12:00:00Z");
  if (!Number.isFinite(start.getTime())) return "";
  const format = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric" });
  if (!showRange) return format.format(start);
  const end = new Date(start);
  end.setUTCDate(start.getUTCDate() + 6);
  return format.format(start) + "–" + (end.getUTCMonth() === start.getUTCMonth() ? end.getUTCDate() : format.format(end));
}

type FeatureProps = {
  game: string;
  title: string;
  action: string;
  onOpen: () => void;
  note: string;
  label?: string;
  score?: number | null;
  rank?: number;
};

export function WeeklyFeature({ game, title, action, onOpen, note, label, score, rank }: FeatureProps) {
  const info = useId();
  const [asset, top, bottom] = covers[game] ?? ["", title];
  const picture = images[`./artwork/cover-${asset}.svg`] ?? asset;
  return <button type="button" className="play-cover" onClick={onOpen} data-art={game}
    aria-describedby={info} aria-label={`${action} · ${title}`}>
    <span className="play-cover__print" aria-hidden="true" />
    {picture && <img className="play-cover__prop" src={picture} alt="" />}
    <span className="play-cover__kicker"><Trophy />{label ?? "Game of the Week"}</span>
    <span className="play-cover__title">{top}{bottom && <> <br />{bottom}</>}</span>
    <span id={info} className="play-cover__info">{score != null ?
      <><span className="play-v2__daily-score">{score}/100</span>{rank && <> · #{rank} so far</>}</> : note}</span>
    <span className="play-cover__cta">{action} <span aria-hidden="true">→</span></span>
  </button>;
}
