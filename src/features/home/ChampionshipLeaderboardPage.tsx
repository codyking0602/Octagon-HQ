import { useUfcLeague } from "../picks/PicksProvider";
import { Lifetime, SeasonHighlights } from "../picks/UfcHonors";
import { SeasonReveal } from "../picks/SeasonReveal";
import { useId, useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ufcSeason } from "../picks/ufcSeason";
import { useIdentity } from "../identity/IdentityProvider";
import { MemberMiniAvatar } from "../members/MemberMiniAvatar";
import { loadMlbChampionship, type MlbChampionship } from "../mlb/mlbChampionship";
import {
  loadSportChampionship,
  type SportChampionship,
  type SportChampionshipEntry,
} from "../play/sportChampionshipRepository";
import "../../styles/championship-leaderboard.css";

import { cardDate } from "../picks/seasonStats";

function GoldCup() {
  const id = useId();
  return <svg className="ufc-cup" viewBox="0 0 48 48" aria-hidden="true">
    <defs><linearGradient id={id}><stop stopColor="#9d6529"/><stop offset=".31" stopColor="#fff4bb"/>
      <stop offset=".62" stopColor="#c2903c"/><stop offset=".87" stopColor="#ffde89"/><stop offset="1" stopColor="#80501e"/></linearGradient></defs>
    <path d="M13 10H5q0 15 14 15m16-15h8q0 15-14 15" stroke={`url(#${id})`} strokeWidth="3" fill="none"/>
    <path fill={`url(#${id})`} d="M11 5h26v3h-1q0 17-10 21v6l7 3v2H15v-2l7-3v-6Q12 25 12 8h-1zM13 41h22v3H13z"/>
    <path d="M24 11l2 4 4 .5-3 3 .8 4-3.8-2-3.8 2 .8-4-3-3 4-.5z" fill="#5b3a18"/>
  </svg>;
}

type Sport = "football" | "ufc" | "mlb";
type Lane = "picks";
function isSport(value: string | undefined): value is Sport {
  return value === "football" || value === "ufc" || value === "mlb";
}
function shortScore(value: number | null | undefined) {
  return value == null ? "—" : value.toFixed(1);
}
function getRank(player: SportChampionshipEntry, _lane: Lane) { return player.picks_rank; }
function getScore(player: SportChampionshipEntry, _lane: Lane) { return player.picks_rating; }
function PlayerBreakdown({ player, sport }: { player: SportChampionshipEntry; sport: "football" | "ufc" }) {
  return (
    <div className="champ-board__breakdown">
      <div className="champ-board__metrics">
        <span>Picks <b>{sport === "ufc" ? player.rating?.toFixed(player.wins == null ? 2 : 0) : shortScore(player.picks_rating)}</b></span>
        {sport === "ufc" && <>
          <span>Wins <b>{player.wins ?? player.event_results.filter(e=>e.played && e.rank===1).length}</b></span>
          <span>Podiums <b>{player.podiums ?? player.event_results.filter(e=>e.played && e.rank && e.rank<=3).length}</b></span>
        </>}
      </div>
      <p>
        {player.picks_played} Picks events
        {sport==="ufc" && player.wins != null && <> · {player.event_results.filter(r=>r.dropped).length} dropped · {player.accuracy==null ? "—" : (player.accuracy*100).toFixed(1)+"%"} accuracy</>}
      </p>
      {player.event_results.some(result => result.type === "picks") ? (
        <div className="champ-board__events">
          <h3>Picks event finishes</h3>
          {player.event_results.filter(result => result.type === "picks").map((result, index) => (
            <div key={result.type + ":" + result.date + ":" + index}>
              <span><strong>{sport==="ufc" && result.event_id
                ? <Link to={"/picks?event="+encodeURIComponent(result.event_id)+"&view=recap"}>{result.label} →</Link>
                : result.label}</strong><small>{sport==="ufc" ? cardDate(result.date) : result.date} · {result.played ? "Played" : result.rank == null ? "Missed" : "Missed · last-place points"}{result.dropped ? " · Dropped" : ""}</small></span>
              <b>{result.rank ? "#" + result.rank : "—"}</b><strong>{shortScore(result.points)}</strong>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
function SeasonBoard({
  sport, championship, selectedTab, selectedPlayer, onSelectPlayer,
}: {
  sport: "football" | "ufc";
  championship: SportChampionship;
  selectedTab: Lane;
  selectedPlayer: string | null;
  onSelectPlayer: (id: string | null) => void;
}) {
  const entries = useMemo(() =>
    [...championship.entries].sort((a, b) =>
      getRank(a, selectedTab) - getRank(b, selectedTab)
      || (getScore(b, selectedTab) ?? 0) - (getScore(a, selectedTab) ?? 0)
      || a.display_name.localeCompare(b.display_name)),
    [championship.entries, selectedTab]);
  return (
    <div className="champ-board__standings" role="tabpanel" aria-label={selectedTab + " Championship standings"}>
      <div className="champ-board__table-heading">
        <span>PLAYER</span><span>PICKS SCORE</span>
      </div>
      {entries.map((player) => {
        const expanded = selectedPlayer === player.profile_id;
        return (
          <div key={player.profile_id} className={`champ-board__member${player.is_current_user ? " is-you" : ""}`}>
            <button type="button" className="champ-board__member-row" aria-expanded={expanded}
              onClick={() => onSelectPlayer(expanded ? null : player.profile_id)}>
              <b className="champ-board__rank">{getRank(player, selectedTab) === 1 ? (sport==="ufc" ? <><GoldCup/><span className="sr-only">First place</span></> : "🏆") : "#" + getRank(player, selectedTab)}</b>
              <span className="champ-board__identity"><MemberMiniAvatar displayName={player.display_name} /><strong>{player.display_name}</strong>{player.is_current_user ? <small>YOU</small> : null}</span>
              <strong className="champ-board__value">{sport === "ufc" ? player.rating?.toFixed(championship.scoring ? 0 : 2) : shortScore(getScore(player, selectedTab))}</strong>
              <span className="champ-board__chevron" aria-hidden="true">{expanded ? "⌃" : "›"}</span>
            </button>
            {sport==="ufc" && player.behind!=null && <div className="ufc-race">
              <span>{player.movement==null ? "New" : player.movement===0 ? "—" : player.movement>0 ? "▲ "+player.movement : "▼ "+Math.abs(player.movement)}</span>
              <span>{player.picks_played}/{championship.event_counts.picks} entered</span>
              <span>{player.behind ? player.behind+" pts back" : player.rank===1 ? "Leader" : "Level on points"}</span>
            </div>}
            {expanded ? <PlayerBreakdown player={player} sport={sport} /> : null}
          </div>
        );
      })}
    </div>
  );
}

export default function ChampionshipLeaderboardPage() {
  const params = useParams();
  const sport: Sport = isSport(params.sport) ? params.sport : "football";
  const [search] = useSearchParams();
  const league = useUfcLeague();
  const lifetime = sport === "ufc" && search.get("season") === "all";
  const years = [...new Set([ufcSeason(), ...(league?.podiums.flatMap(p=>[p.season,p.season+1]) ?? [])])].sort((a,b)=>b-a);
  const requested = Number(search.get("season"));
  const year = sport !== "ufc" ? 2026 : Number.isInteger(requested) && requested > 0 && requested <= ufcSeason() + 1
    ? requested : ufcSeason();
  const tab: Lane = "picks";
  const [selectedPlayer, setSelectedPlayer] = useState<string | null>(search.get("player"));
  const identity = useIdentity();
  const [data, setData] = useState<SportChampionship | null>(null);
  const [mlb, setMlb] = useState<MlbChampionship | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setData(null); setMlb(null);
    setLoading(true); setError("");
    if (!identity.profile?.id || lifetime) {
      setLoading(false);
      return () => { active = false; };
    }
    const load = async () => {
      try {
        if (sport === "mlb") {
          const next = await loadMlbChampionship(2026);
          if (active) setMlb(next);
        } else {
          const next = await loadSportChampionship(sport, year);
          if (active) setData(next);
        }
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load Championship standings.");
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, [sport, year, lifetime, identity.profile?.id]);

  const championshipTitle = sport === "football" ? "Football Championship" : sport === "ufc" ? "UFC Championship" : "MLB Postseason Championship";
  return (
    <div className="page champ-board" data-sport={sport}>
      <header className="champ-board__top">
        <Link to="/" aria-label="Back to Your HQ">← Your HQ</Link>
        <span>{lifetime ? "ALL-TIME" : year + (data?.final ? " FINAL" : " SEASON")}</span>
      </header>
      <div className="champ-board__title">
        <span>{sport==="ufc" ? <GoldCup/> : "🏆"}</span>
        <div><h1>{championshipTitle}</h1><p>{sport === "mlb" ? "Postseason Series · Bracket · Play" : lifetime ? "All-Time · Honors and careers" : "Picks only · Season standings"}</p></div>
      </div>
      {sport === "ufc" && identity.profile?.id && <nav aria-label="UFC Championship seasons" className="ufc-years">
        {years.map(y=><Link key={y} to={"?season="+y} aria-current={!lifetime && y===year ? "page" : undefined}>{y}</Link>)}
        <Link to="?season=all" aria-current={lifetime ? "page" : undefined}>All-Time</Link>
      </nav>}
      {!identity.profile?.id ? (
        <div className="champ-board__notice">Sign in to view the Championship leaderboard.</div>
      ) : lifetime ? <Lifetime league={league}/> : loading ? (
        <div className="champ-board__notice" role="status">Loading standings…</div>
      ) : error || (sport !== "mlb" && !data) || (sport === "mlb" && !mlb) ? (
        <div className="champ-board__notice" role="alert">{error || "Standings unavailable."}</div>
      ) : sport === "mlb" && mlb ? (
        <section className="champ-board__standings" aria-label="MLB Postseason Championship standings">
          <div className="champ-board__table-heading"><span>PLAYER</span><span>POSTSEASON POINTS</span></div>
          {[...mlb.standings].sort((a, b) => a.overall_rank - b.overall_rank).map((entry) => (
            <div className={`champ-board__member${entry.is_current_user ? " is-you" : ""}`} key={entry.profile_id}>
              <div className="champ-board__member-row"><b className="champ-board__rank">#{entry.overall_rank}</b>
                <span className="champ-board__identity"><MemberMiniAvatar displayName={entry.display_name} /><strong>{entry.display_name}</strong></span>
                <strong className="champ-board__value">{shortScore(entry.total_points)}</strong></div>
              <div className="champ-board__metrics"><span>Series <b>{shortScore(entry.series_points)}</b></span>
                <span>Bracket <b>{shortScore(entry.bracket_points)}</b></span><span>Play <b>{shortScore(entry.play_points)}</b></span></div>
            </div>
          ))}
        </section>
      ) : data && sport !== "mlb" ? (
        <>
          {sport === "ufc" && <SeasonHighlights data={data} league={league}/>}
          {sport === "ufc" && data.final && <SeasonReveal key={year + identity.profile.id} year={year} viewer={identity.profile.id} owner={!!identity.profile.canControlPicks} />}
          {sport === "ufc" && !data.entries.length && <p className="champ-board__notice">Standings open after the first completed card.</p>}
          {!!data.entries.length && <SeasonBoard sport={sport} championship={data} selectedTab={tab} selectedPlayer={selectedPlayer}
            onSelectPlayer={setSelectedPlayer} />}
          {sport==="ufc" ? <details className="champ-board__explain ufc-rules">
            <summary>Scoring Rules</summary>
            {data.scoring ? <>
              <p>1st 100 · 2nd 90 · 3rd 82 · 4th 76 · 5th 71 · 6th 67. Then 64, 61, 59, 57 and one less per place down to 51. A miss earns 50.</p>
              <p>Enter a decided pick to join. Equal event points and correct counts share a place. Add all cards, dropping the lowest two while keeping at least one.</p>
              <p>Ties go to wins, podiums, then unrounded accuracy across all cards, including drops. Still tied? Share the title.</p>
            </> : <p>{data.final ? "The official window began September 7. Scores are the average across the Championship window. " : ""}Every completed event earns placement points: 1st 100 · 2nd 92 · 3rd 85 · 4th 79 · 5th 74 · 6th 70. Missing an event earns last-place points for the Championship field.</p>}
            <p>Season standings are based entirely on Picks. Casual and Weekly Challenge results do not count.</p>
          </details> : <div className="champ-board__explain">
            <strong>How the Season Score works</strong>
            <p>Every completed event earns placement points: 1st 100 · 2nd 92 · 3rd 85 · 4th 79 · 5th 74 · 6th 70. Missing an event earns last-place points for the Championship field.</p>
            <p>Season standings are based entirely on Picks. Casual and Weekly Challenge results do not count.</p>
          </div>}
        </>
      ) : null}
    </div>
  );
}
