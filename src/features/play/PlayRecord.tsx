import { useState } from "react";
import { MemberMiniAvatar } from "../members/MemberMiniAvatar";
import { fullWeek, periodText, weeklyPeriod } from "./PlayNative";
import { todayChallengeAdapter } from "./todaysChallengeAdapters";
import { usePlayV2History } from "./usePlayV2History";
import { useChallengeBoard } from "./useTodayChallengeOverview";
import type { TodayChallengeHistoryRow, TodayChallengeStandings } from "./todayChallengeRepository";
import medal from "./artwork/gold.webp";

type Sport = "football" | "ufc" | "nba";

function FinalBoard({ attempt, sport, profileId }: {
  attempt: TodayChallengeHistoryRow; sport: Sport; profileId: string;
}) {
  const board = useChallengeBoard(profileId, sport, attempt.day, attempt.scheduleVersion);
  if (board.isLoading) return <p role="status">Loading final standings…</p>;
  if (board.error) return <button type="button" onClick={() => void board.refetch()}>Retry standings</button>;
  if (!board.data?.unlocked || !board.data.entries.length) return <p>Standings unavailable.</p>;
  return <div className="play-v2__daily-leaders">
    <strong>Final standings</strong>
    {board.data.entries.map(row => <div className="play-v2__leader-row" key={row.profileId}>
      <span className="play-v2__leader-name"><b>#{row.rank}</b>
        <MemberMiniAvatar displayName={row.displayName} avatarPhotoData={row.avatarPhotoData} />
        <span>{row.isCurrentUser ? "You" : row.displayName}</span>
      </span>
      <strong>{row.normalizedScore}/100</strong>
    </div>)}
  </div>;
}

export function PlayRecord({ profileId, sport, standings, currentDay, loading }: {
  profileId: string; sport: Sport; standings: TodayChallengeStandings | null; currentDay?: string; loading: boolean;
}) {
  const history = usePlayV2History(sport, profileId);
  const [selected, setSelected] = useState("");
  const member = standings?.entries.find(row => row.isCurrentUser && row.profileId === profileId);
  // Titles are awarded independently of individual board ranks. The server also
  // owns ties, transition credits, and historical changes to sport eligibility.
  const titles = member?.weeklyTitles;
  const attempts = history.rows.filter(row => weeklyPeriod(row.day, row.scheduleVersion))
    .sort((a, b) => b.day.localeCompare(a.day));

  return <section className="play-record" aria-label="Weekly record">
    {titles == null ? <p role="status">{loading ? "Loading titles…" : "Title history unavailable."}</p> :
      <div className="play-record__award">
        {titles > 0 && <img src={medal} alt="" width="86" height="86" />}
        <div><small>{sport.toUpperCase()} · Official record</small>
          <h2>{titles} weekly {titles === 1 ? "title" : "titles"}</h2>
          {titles > 0 && <strong>Weekly champion</strong>}
        </div>
      </div>}
    <h2>Weekly results</h2>
    {history.loading ? <p role="status">Loading results…</p>
      : history.error ? <button type="button" onClick={() => void history.refresh()}>Retry results</button>
      : !attempts.length ? <p>No completed weekly games yet.</p>
      : attempts.map(row => {
        const key = row.day + row.scheduleVersion;
        const title = todayChallengeAdapter(row.gameType, sport)?.title ?? row.gameType.replaceAll("_", " ");
        // Only a later published board confirms rollover. Never use the device clock.
        const past = currentDay && row.day < currentDay;
        const result = <><span>{title}<small>{periodText(row.day, fullWeek(row.scheduleVersion))}, {row.day.slice(0, 4)}</small></span>
          <strong>{row.normalizedScore}/100 {past && (selected === key ? "−" : "+")}</strong></>;
        return <div key={key}>
          {past ? <button className="play-record__result" type="button" aria-expanded={selected === key}
            onClick={() => setSelected(selected === key ? "" : key)}>{result}</button>
            : <div className="play-record__result">{result}</div>}
          {past && selected === key && <FinalBoard profileId={profileId} sport={sport} attempt={row} />}
        </div>;
      })}
  </section>;
}
