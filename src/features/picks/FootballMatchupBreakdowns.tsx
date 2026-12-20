import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { footballWeeklySuperteamIdentity } from "../back-room/footballWeeklySuperteamVisualIdentity";
import FootballPushControl from "../picks-control/FootballPushControl";
import { createPickControlRepository } from "../picks-control/pickControlRepository";
import type { FootballMatchupBreakdown, FootballMatchupRichTextPart } from "./footballMatchupBreakdowns";
import { footballDateTimeLabel } from "./footballTime";
import { footballNflMatchupTeamLogoUrl } from "./footballNflMatchupTeamLogo";
import { usePicks } from "./PicksProvider";

function MatchupRichText({ parts }: { parts: FootballMatchupRichTextPart[] }) {
  return (
    <>
      {parts.map((part, index) => {
        const copy = part.emphasis ? <strong>{part.text}</strong> : part.text;
        return part.href ? (
          <a
            className="football-matchup-breakdown-inline-link"
            href={part.href}
            target="_blank"
            rel="noreferrer"
            key={`${part.text}-${index}`}
          >
            {copy}
          </a>
        ) : <span key={`${part.text}-${index}`}>{copy}</span>;
      })}
    </>
  );
}

function rgbChannels(hex: string) {
  const value = hex.replace("#", "");
  const number = Number.parseInt(value, 16);
  return `${(number >> 16) & 255}, ${(number >> 8) & 255}, ${number & 255}`;
}

function compactMatchupStyle(breakdown: FootballMatchupBreakdown) {
  const away = footballWeeklySuperteamIdentity(breakdown.teams[0].name);
  const home = footballWeeklySuperteamIdentity(breakdown.teams[1].name);
  const awayPrimary = breakdown.teams[0].themeColor ?? away.primary;
  const homePrimary = breakdown.teams[1].themeColor ?? home.primary;
  return {
    "--football-matchup-away": awayPrimary,
    "--football-matchup-away-rgb": rgbChannels(awayPrimary),
    "--football-matchup-home": homePrimary,
    "--football-matchup-home-rgb": rgbChannels(homePrimary),
  } as CSSProperties;
}

function CompactMatchupHeader({
  breakdown,
  onClose,
}: {
  breakdown: FootballMatchupBreakdown;
  onClose: () => void;
}) {
  const [away, home] = breakdown.teams;
  const awayIdentity = footballWeeklySuperteamIdentity(away.name);
  const homeIdentity = footballWeeklySuperteamIdentity(home.name);
  const leagueLabel = breakdown.compact?.leagueLabel ?? "CFB";
  const rankingSource = breakdown.compact?.rankingSource;
  const style = compactMatchupStyle(breakdown);

  function Team({
    team,
    identity,
    side,
  }: {
    team: FootballMatchupBreakdown["teams"][number];
    identity: ReturnType<typeof footballWeeklySuperteamIdentity>;
    side: "away" | "home";
  }) {
    const logoSrc = team.logoUrl ?? (leagueLabel === "NFL"
      ? footballNflMatchupTeamLogoUrl(team.name)
      : identity.logoSrc);
    const rankLabel = rankingSource && team.rank != null ? `${rankingSource} #${team.rank}` : null;

    const contents = (
      <>
        <span className="football-matchup-breakdown-feature-team__logo" aria-hidden="true">
          {logoSrc ? <img src={logoSrc} alt="" /> : <b>{identity.code}</b>}
        </span>
        <div>
          <strong>{team.name}</strong>
          {rankLabel || team.record ? (
            <span>
              {rankLabel ? <b>{rankLabel}</b> : null}
              {rankLabel && team.record ? " · " : null}
              {team.record}
            </span>
          ) : null}
        </div>
      </>
    );
    const teamClass = `football-matchup-breakdown-feature-team is-${side}`;
    // Make the entire club identity (logo, team, rank and record) tappable.
    return team.sportsReferenceUrl
      ? <a className={teamClass} href={team.sportsReferenceUrl} aria-label={team.name}
          target="_blank" rel="noopener noreferrer">{contents}</a>
      : <div className={teamClass}>{contents}</div>;
  }

  return (
    <header className="football-matchup-breakdown-sheet__header is-compact" style={style}>
      <div className="football-matchup-breakdown-feature">
        <p className="eyebrow">THE HQ’S {leagueLabel} GAME OF THE WEEK</p>
        <div className="football-matchup-breakdown-feature__teams">
          <Team team={away} identity={awayIdentity} side="away" />
          <b className="football-matchup-breakdown-feature__at">AT</b>
          <Team team={home} identity={homeIdentity} side="home" />
        </div>
        <p className="football-matchup-breakdown-feature__meta">
          {breakdown.kickoffAt ? footballDateTimeLabel(breakdown.kickoffAt) : null}
          {breakdown.kickoffAt && breakdown.venue ? " · " : null}
          {breakdown.venue}
        </p>
      </div>
      <button type="button" aria-label="Close matchup breakdown" onClick={onClose}>×</button>
    </header>
  );
}

export function FootballMatchupBreakdowns({
  breakdowns,
  splitEntries = false,
  requestedBreakdownId = null,
  allowOwnerControls = true,
}: {
  breakdowns: FootballMatchupBreakdown[];
  splitEntries?: boolean;
  requestedBreakdownId?: string | null;
  allowOwnerControls?: boolean;
}) {
  const picks = usePicks();
  const footballEvent = picks.event?.sport === "football" ? picks.event : null;
  const canControl = allowOwnerControls && footballEvent?.canControl === true;
  const controlRepository = useMemo(() => (
    canControl ? createPickControlRepository() : null
  ), [canControl]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [ownerToolsOpen, setOwnerToolsOpen] = useState(false);
  const handledRequestedId = useRef<string | null>(null);
  const deepLinkedBreakdownId = requestedBreakdownId
    ?? (typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("matchup"));
  const active = useMemo(
    () => breakdowns.find((breakdown) => breakdown.id === activeId) ?? null,
    [activeId, breakdowns],
  );

  useEffect(() => {
    if (!deepLinkedBreakdownId || handledRequestedId.current === deepLinkedBreakdownId) return;
    if (!breakdowns.some((breakdown) => breakdown.id === deepLinkedBreakdownId)) return;
    handledRequestedId.current = deepLinkedBreakdownId;
    setActiveId(deepLinkedBreakdownId);
  }, [breakdowns, deepLinkedBreakdownId]);

  useEffect(() => {
    if (!active) return undefined;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setActiveId(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [active]);

  useEffect(() => {
    if (!active) return undefined;
    const bodyOverflow = document.body.style.overflow;
    const documentOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = bodyOverflow;
      document.documentElement.style.overflow = documentOverflow;
    };
  }, [active]);

  // A body-level sheet avoids stacking/clipping behind sibling Picks cards on iOS.
  useEffect(() => {
    if (!ownerToolsOpen) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOwnerToolsOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [ownerToolsOpen]);

  if (!breakdowns.length && !canControl) return null;

  const modal = active ? createPortal(
    <div className="football-matchup-breakdown-backdrop" role="presentation" onMouseDown={() => setActiveId(null)}>
      <section
        className="football-matchup-breakdown-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={active.compact ? active.title : undefined}
        aria-labelledby={active.compact ? undefined : "football-matchup-breakdown-title"}
        onMouseDown={(event) => event.stopPropagation()}
      >
        {active.compact ? (
          <CompactMatchupHeader breakdown={active} onClose={() => setActiveId(null)} />
        ) : (
          <header className="football-matchup-breakdown-sheet__header">
            <div>
              <p className="eyebrow">THE HQ · MATCHUP BREAKDOWN</p>
              <h2 id="football-matchup-breakdown-title">{active.title}</h2>
              <p>{active.venue}</p>
            </div>
            <button type="button" aria-label="Close matchup breakdown" onClick={() => setActiveId(null)}>×</button>
          </header>
        )}

        {breakdowns.length > 1 ? (
          <nav className={`football-matchup-breakdown-tabs${active.compact ? " is-compact" : ""}`} aria-label="Featured matchup breakdowns">
            {breakdowns.map((breakdown) => (
              <button
                type="button"
                key={breakdown.id}
                aria-pressed={breakdown.id === active.id}
                onClick={() => setActiveId(breakdown.id)}
              >
                {breakdown.title}
              </button>
            ))}
          </nav>
        ) : null}

        {active.compact ? (
          <div
            className="football-matchup-breakdown-sheet__body football-matchup-breakdown-sheet__body--compact"
            style={compactMatchupStyle(active)}
          >
            <section className="football-matchup-breakdown-compact-section is-setup">
              <h3>THE SETUP</h3>
              <p><MatchupRichText parts={active.compact.setup} /></p>
            </section>

            <section className="football-matchup-breakdown-compact-section is-things">
              <h3>3 THINGS THAT MATTER</h3>
              <div className="football-matchup-breakdown-compact-things">
                {active.compact.things.map((thing, index) => (
                  <article key={thing.title}>
                    <span>{index + 1}</span>
                    <div>
                      <h4>{thing.title}</h4>
                      <p><MatchupRichText parts={thing.body} /></p>
                    </div>
                  </article>
                ))}
              </div>
            </section>

            <section className="football-matchup-breakdown-compact-section is-bottom-line">
              <h3>THE BOTTOM LINE</h3>
              <p><MatchupRichText parts={active.compact.bottomLine} /></p>
            </section>
          </div>
        ) : (
          <div className="football-matchup-breakdown-sheet__body">
            <section>
              <h3>THE SETUP</h3>
              {(active.setup ?? []).map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
            </section>

            <section>
              <h3>3 MATCHUPS THAT DECIDE IT</h3>
              <div className="football-matchup-breakdown-battles">
                {(active.keyMatchups ?? []).map((matchup, index) => (
                  <article key={matchup.title}>
                    <h4>{index + 1}. {matchup.title}</h4>
                    <p>{matchup.body}</p>
                    <strong>ADVANTAGE: {matchup.edge}</strong>
                  </article>
                ))}
              </div>
            </section>

            <section>
              <h3>HOW EACH TEAM WINS</h3>
              <div className="football-matchup-breakdown-grid">
                {(active.pathsToWin ?? []).map((path) => (
                  <article key={path.team}>
                    <h4>HOW {path.team.toUpperCase()} WINS</h4>
                    <p>{path.body}</p>
                  </article>
                ))}
              </div>
            </section>

            <section>
              <h3>PLAYERS TO WATCH</h3>
              <div className="football-matchup-breakdown-grid">
                {(active.playersToWatch ?? []).map((group) => (
                  <article key={group.team}>
                    <h4>{group.team.toUpperCase()}</h4>
                    <div className="football-matchup-breakdown-players">
                      {group.players.map((player) => (
                        <div key={player.name}>
                          <strong>{player.name} · {player.position}</strong>
                          <p>{player.body}</p>
                        </div>
                      ))}
                    </div>
                  </article>
                ))}
              </div>
            </section>

            <section>
              <h3>THE HQ EDGE</h3>
              <div className="football-matchup-breakdown-edges">
                {(active.unitEdges ?? []).map((unit) => (
                  <article key={unit.title}>
                    <h4>{unit.title}</h4>
                    <strong>EDGE: {unit.edge}</strong>
                    <p>{unit.body}</p>
                  </article>
                ))}
              </div>
            </section>

            {active.videos?.length ? (
              <section>
                <h3>WATCH</h3>
                <div className="football-matchup-breakdown-videos">
                  {active.videos.map((video) => (
                    <a key={video.url} href={video.url} target="_blank" rel="noreferrer">
                      <span>{video.title}</span><strong>YOUTUBE ↗</strong>
                    </a>
                  ))}
                </div>
              </section>
            ) : null}
          </div>
        )}

      </section>
    </div>,
    document.body,
  ) : null;

  return (
    <>
      {splitEntries && breakdowns.length ? (
        <div className="p2-breakdowns">
          {breakdowns.map(game => {
            const league = game.compact?.leagueLabel ?? (game.id.endsWith("-nfl") ? "NFL" : "CFB");
            return <button type="button" key={game.id} onClick={()=>setActiveId(game.id)} aria-label={league+" matchup breakdown · "+game.title}>
              <span>{game.teams.map(team=>{
                const logo = team.logoUrl ?? (league==="NFL" ? footballNflMatchupTeamLogoUrl(team.name) : footballWeeklySuperteamIdentity(team.name).logoSrc);
                return logo ? <img key={team.name} src={logo} alt="" /> : null;
              })}</span>
              <b>{league}<small>Breakdown ›</small></b>
            </button>;
          })}
        </div>
      ) : breakdowns.length ? (
        <button
          type="button"
          className="football-matchup-breakdown-entry"
          onClick={() => setActiveId(breakdowns[0].id)}
        >
          MATCHUP BREAKDOWN{breakdowns.length > 1 ? "S" : ""}
        </button>
      ) : null}
      {canControl && footballEvent ? (
        <>
          <button type="button" className="football-picks-owner-menu__trigger"
            aria-haspopup="dialog" aria-expanded={ownerToolsOpen}
            onClick={() => setOwnerToolsOpen(true)}>OWNER TOOLS ⚙</button>
          {ownerToolsOpen ? createPortal(
            <div className="football-picks-owner-backdrop" role="presentation"
              onMouseDown={() => setOwnerToolsOpen(false)}>
              <section className="football-picks-owner-sheet" role="dialog" aria-modal="true"
                aria-label="Football owner tools" onMouseDown={(event) => event.stopPropagation()}>
                <header>
                  <strong>OWNER TOOLS</strong>
                  <button type="button" aria-label="Close owner tools" onClick={() => setOwnerToolsOpen(false)}>×</button>
                </header>
                <div className="football-picks-owner-sheet__actions">
                  <FootballPushControl eventId={footballEvent.eventId} repository={controlRepository} />
                  <Link className="picks-control-entry"
                    to={`/picks/control?sport=football&event=${encodeURIComponent(footballEvent.eventId)}#header`}
                    onClick={() => setOwnerToolsOpen(false)}>MANAGE HEADERS →</Link>
                </div>
              </section>
            </div>, document.body,
          ) : null}
        </>
      ) : null}
      {modal}
    </>
  );
}
