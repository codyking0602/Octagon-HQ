import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import type { PlaySport } from "./playRegistry";
import { createTodayChallengeRepository } from "./todayChallengeRepository";
import { summarizePlayV2History } from "./playV2Stats";

export function usePlayV2History(sport: PlaySport | "nba", profileId: string, memberName?: string | null) {
  const repository = useMemo(() => createTodayChallengeRepository(undefined, sport), [sport]);
  const query = useQuery({
    queryKey: ["play-v2-official-history", sport, profileId, memberName ?? "me"],
    queryFn: () => memberName ? repository!.loadMemberHistory(memberName) : repository!.loadHistory(),
    enabled: Boolean(repository) && Boolean(profileId),
    staleTime: 0,
  });
  const performance = useMemo(
    () => query.data ? summarizePlayV2History(query.data) : null,
    [query.data],
  );
  return {
    rows: query.data ?? [],
    performance,
    loading: query.isLoading,
    error: query.error ?? null,
    refresh: () => query.refetch(),
  };
}
