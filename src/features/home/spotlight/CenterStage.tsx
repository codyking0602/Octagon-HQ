import { useLayoutEffect, useRef, type AnchorHTMLAttributes, type CSSProperties, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { spotlightInk, spotlightLines, type SpotlightSport, type SpotlightStat } from "./presentation";
import styles from "./centerStage.module.css";

type Profile = { href: string } | { to: string };
type Props = {
  sport: SpotlightSport;
  label: string;
  name: string;
  profile: Profile;
  portrait: ReactNode;
  portraitLabel: string;
  portraitEvents?: AnchorHTMLAttributes<HTMLAnchorElement>;
  team: string;
  colors?: [string, string];
  logo?: string | null;
  identity: string;
  context?: string;
  stats: readonly SpotlightStat[];
  video?: string | null;
  channel?: string;
  eventDay?: boolean;
};

function ProfileLink({ profile, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { profile: Profile }) {
  return "to" in profile ? <Link to={profile.to} {...props} />
    : <a href={profile.href} target="_blank" rel="noopener noreferrer" {...props} />;
}

// Measure the actual fonts after load and resize, including when Home was initially hidden.
function fitText(root: HTMLElement) {
  const fields = Array.from(root.querySelectorAll<HTMLElement>("[data-fit]"));
  for (const field of fields) field.style.removeProperty("font-size");
  for (let pass = 0; pass < 2; pass++) {
    const changes = fields.filter(f => f.clientWidth && f.scrollWidth > f.clientWidth + 1)
      .map(f => ({ field: f, size: parseFloat(getComputedStyle(f).fontSize) * (f.clientWidth - 1) / f.scrollWidth }));
    for (const { field, size } of changes) field.style.fontSize = size + "px";
  }
}

function useStage() {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const card = ref.current!;
    const enter = () => card.classList.add(styles.enter);
    const observer = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        enter();
        observer?.disconnect();
      }
    }, { threshold: .28 });
    if (observer) observer.observe(card);
    else enter();

    const fit = () => fitText(card);
    const resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(fit);
    resize?.observe(card);
    document.fonts?.addEventListener("loadingdone", fit);
    fit();
    return () => {
      resize?.disconnect();
      observer?.disconnect();
      document.fonts?.removeEventListener("loadingdone", fit);
    };
  }, []);
  // A corrected publication can arrive without a width or player change.
  useLayoutEffect(() => {
    const card = ref.current!;
    const changes = new MutationObserver(() => fitText(card));
    changes.observe(card, { childList: true, characterData: true, subtree: true });
    return () => changes.disconnect();
  }, []);
  return ref;
}

export function CenterStage(props: Props) {
  const { sport, name, team, colors, identity, profile, logo, context, video, channel } = props;
  const [first, ...rest] = name.trim().split(/\s+/);
  const { headline, supporting } = spotlightLines(sport, props.stats);
  const ink = spotlightInk(sport, team, colors?.[0], colors?.[1]);
  const card = useStage();
  const action = video?.trim() || channel?.trim();
  const mark = logo && <img key={logo} src={logo} alt="" loading="lazy"
    onError={event => { event.currentTarget.style.visibility = "hidden"; }} />;
  const moment = sport === "ufc";
  const channelOnly = !video?.trim();
  const columns = props.eventDay && supporting.length === 3
    ? "1.38fr 1fr .65fr" : `repeat(${supporting.length}, minmax(0, 1fr))`;

  return (
    <article className={styles.card} aria-label={props.label} data-spotlight={sport}
      ref={card} data-event={props.eventDay || undefined} style={{
        "--matte": ink.matte, "--accent": ink.accent, "--light": ink.light, "--on": ink.onAccent,
      } as CSSProperties}>
      <div className={styles.scene}>
        <div className={styles.watermark} aria-hidden="true">{mark}</div>
        <div className={styles.grain} />
        <ProfileLink className={styles.portrait} profile={profile} aria-label={props.portraitLabel} {...props.portraitEvents}>
          {props.portrait}
        </ProfileLink>
        <div className={styles.left}>
          <div className={styles.mark}>{mark}</div>
          <h3 className={styles.name}>
            <ProfileLink profile={profile} aria-label={name}>
              {rest.length > 0 && <span data-fit>{first}</span>}
              <strong data-fit>{rest.length ? rest.join(" ") : first}</strong>
            </ProfileLink>
          </h3>
          <span className={styles.team} data-fit>{identity}</span>
        </div>
        <div className={styles.right}>
          <div className={styles.kicker}><b>{sport}</b><i />Spotlight</div>
          <div className={styles.headline}>
            <strong className={styles.number} data-fit>{headline?.value ?? "—"}</strong>
            <span data-fit>{headline?.label ?? "Stats unavailable"}</span>
          </div>
        </div>
        {context && <span className={styles.context} data-fit>{context}</span>}
      </div>
      <div className={styles.score}>
        {supporting.length > 0 ? (
          <div className={styles.metrics} style={{ gridTemplateColumns: columns }}>
            {supporting.map(stat => <div className={styles.metric} key={stat.label}>
              <b data-fit>{stat.value}</b><small data-fit>{stat.label}</small>
            </div>)}
          </div>
        ) : !action && (
          <ProfileLink className={styles.watch} profile={profile}>View profile</ProfileLink>
        )}
        {action && <a className={styles.watch} href={action} target="_blank" rel="noopener noreferrer"
          aria-label={channelOnly ? "NBA Channel" : moment ? "WATCH MOMENT ↗" : "WATCH HIGHLIGHT ↗"}>
          <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M5 3.7q0-2 1.8-1L21 11q1.6 1 0 2L6.8 21.3Q5 22.4 5 20z" /></svg>
          {channelOnly ? "NBA Channel" : moment ? "Watch Moment" : "Highlights"}
        </a>}
      </div>
    </article>
  );
}
