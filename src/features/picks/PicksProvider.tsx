import { footballCalendar } from "./footballTime";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";
import { ufcSeason } from "./ufcSeason";
import { useIdentity } from "../identity/IdentityProvider";
import type { FootballFuturesPicks } from "./footballPicksScoring";
import {
  emptyPickHistory,
  emptyPickSummary,
  pickBoutLocked,
  type PickEvent,
  type PickHistory,
  type PickSport,
  type PickSummary,
  type UnderdogLock,
} from "./picksModel";
import type { PickEventMemberProgress } from "./groupProgressModel";
import { loadPickGroupProgress } from "./picksGroupProgressRepository";
import {
  createPicksRepository,
  type FootballFuturesSnapshot,
  type PicksRepository,
} from "./picksRepository";

interface PicksContextValue {
  configured: boolean;
  loading: boolean;
  groupProgressLoading: boolean;
  savingBoutId: string | null;
  savingLock: boolean;
  savingFootballFutures: boolean;
  error: string;
  groupProgressError: string;
  footballSummaryError: string;
  footballHomeError: string;
  event: PickEvent | null;
  footballEvent: PickEvent | null;
  selections: Record<string, string>;
  footballSelections: Record<string, string>;
  footballLocks: Record<string, boolean>;
  footballFutures: FootballFuturesSnapshot | null;
  groupProgress: PickEventMemberProgress[];
  underdogLock: UnderdogLock | null;
  summary: PickSummary;
  footballSummary: PickSummary;
  history: PickHistory;
  loadArchive: (year: number) => Promise<PickHistory>;
  footballHistory: PickHistory;
  refresh: () => Promise<void>;
  setPick: (boutId: string, fighterSlug: string) => Promise<void>;
  setFootballLock: (boutId: string, isLock: boolean) => Promise<void>;
  saveFootballFutures: (picks: FootballFuturesPicks) => Promise<void>;
  setUnderdogLock: (boutId: string, fighterSlug: string) => Promise<void>;
  clearUnderdogLock: () => Promise<void>;
}

const PicksContext = createContext<PicksContextValue | null>(null);

function readableError(error: unknown) {
  const message = error instanceof Error && error.message
    ? error.message
    : "Octagon HQ could not update Picks.";
  const normalized = message.toLowerCase();
  if (normalized.includes("football_lock_limit_reached")) {
    return "You’ve used all available Locks for this slate.";
  }
  if (normalized.includes("football_futures_locked")) {
    return "Football Futures are locked. Your saved picks are preserved.";
  }
  return message;
}

function isFightLockRejection(error: unknown) {
  const message = readableError(error).toLowerCase();
  return message.includes("locked for this fight") || message.includes("closed for this fight");
}

function selectionsFromRows(rows: Awaited<ReturnType<PicksRepository["loadMyPicks"]>>) {
  return Object.fromEntries(rows.map((row) => [row.boutId, row.fighterSlug]));
}

function footballLocksFromRows(rows: Awaited<ReturnType<PicksRepository["loadMyPicks"]>>) {
  return Object.fromEntries(rows.map((row) => [row.boutId, row.isLock === true]));
}

export function PicksProvider({
  children,
  repository: suppliedRepository,
  sport = "mma",
  includeFootballSummary = false,
}: PropsWithChildren<{
  repository?: PicksRepository | null;
  sport?: PickSport;
  includeFootballSummary?: boolean;
}>) {
  const identity = useIdentity();
  const profileId = identity.profile?.id ?? null;
  const profileIdRef = useRef(profileId);
  profileIdRef.current = profileId;
  const revisionRef = useRef(0);
  const lastFullRefreshAtRef = useRef(0);
  const [repository] = useState<PicksRepository | null>(() => (
    suppliedRepository === undefined ? createPicksRepository() : suppliedRepository
  ));
  const [event, setEvent] = useState<PickEvent | null>(null);
  const [footballEvent, setFootballEvent] = useState<PickEvent | null>(null);
  const [selections, setSelections] = useState<Record<string, string>>({});
  const [footballSelections, setFootballSelections] = useState<Record<string, string>>({});
  const [footballLocks, setFootballLocks] = useState<Record<string, boolean>>({});
  const [footballFutures, setFootballFutures] = useState<FootballFuturesSnapshot | null>(null);
  const [groupProgress, setGroupProgress] = useState<PickEventMemberProgress[]>([]);
  const [underdogLock, setUnderdogLockState] = useState<UnderdogLock | null>(null);
  const [summary, setSummary] = useState<PickSummary>(emptyPickSummary);
  const [footballSummary, setFootballSummary] = useState<PickSummary>(emptyPickSummary);
  const [history, setHistory] = useState<PickHistory>(emptyPickHistory);
  const [footballHistory, setFootballHistory] = useState<PickHistory>(emptyPickHistory);
  const [loading, setLoading] = useState(false);
  const [groupProgressLoading, setGroupProgressLoading] = useState(false);
  const [savingBoutId, setSavingBoutId] = useState<string | null>(null);
  const [savingLock, setSavingLock] = useState(false);
  const [savingFootballFutures, setSavingFootballFutures] = useState(false);
  const [error, setError] = useState("");
  const [groupProgressError, setGroupProgressError] = useState("");
  const [footballSummaryError, setFootballSummaryError] = useState("");
  const [footballHomeError, setFootballHomeError] = useState("");

  useEffect(() => {
    profileIdRef.current = profileId;
    return () => {
      ++revisionRef.current;
      profileIdRef.current = null;
    };
  }, [profileId]);

  const refresh = useCallback(async () => {
    const expectedProfileId = profileId;
    const revision = ++revisionRef.current;
    lastFullRefreshAtRef.current = Date.now();

    if (!repository) {
      setEvent(null);
      setFootballEvent(null);
      setSelections({});
      setFootballSelections({});
      setFootballLocks({});
      setFootballFutures(null);
      setGroupProgress([]);
      setUnderdogLockState(null);
      setSummary(emptyPickSummary);
      setFootballSummary(emptyPickSummary);
      setHistory(emptyPickHistory);
      setFootballHistory(emptyPickHistory);
      setLoading(false);
      setGroupProgressLoading(false);
      setError("Picks are not connected on this build.");
      setGroupProgressError("");
      setFootballSummaryError("");
      setFootballHomeError("");
      return;
    }

    setLoading(true);
    try {
      const nextEvent = await repository.loadCurrentEvent(sport);
      if (revision !== revisionRef.current) return;
      setEvent(nextEvent);

      const footballEventResult: { value: PickEvent | null; error: string } = sport === "football"
        ? { value: nextEvent, error: "" }
        : includeFootballSummary
          ? await repository.loadCurrentEvent("football")
              .then((value) => ({ value, error: "" }))
              .catch((footballError: unknown) => ({ value: null, error: readableError(footballError) }))
          : { value: null, error: "" };
      if (revision !== revisionRef.current) return;
      setFootballEvent(footballEventResult.value);
      setFootballHomeError(footballEventResult.error);

      if (!expectedProfileId) {
        setSelections({});
        setFootballSelections({});
        setFootballLocks({});
        setFootballFutures(null);
        setGroupProgress([]);
        setUnderdogLockState(null);
        setSummary(emptyPickSummary);
        setFootballSummary(emptyPickSummary);
        setHistory(emptyPickHistory);
        setFootballHistory(emptyPickHistory);
        setError("");
        setGroupProgressError("");
        setFootballSummaryError("");
        return;
      }

      const season = nextEvent?.season ?? (sport === "mma" ? ufcSeason() : new Date().getFullYear());
      const footballSeason = footballEventResult.value?.season ?? nextEvent?.season ?? new Date().getFullYear();
      setGroupProgressLoading(Boolean(nextEvent));
      const futuresRequest = sport === "football" && repository.loadFootballFutures
        ? repository.loadFootballFutures(season)
        : Promise.resolve(null);
      const footballSummaryRequest: Promise<{ value: PickSummary | null; error: string }> =
        includeFootballSummary && sport !== "football"
          ? repository.loadMySummary(footballSeason, "football")
              .then((value) => ({ value, error: "" }))
              .catch((summaryError: unknown) => ({ value: null, error: readableError(summaryError) }))
          : Promise.resolve({ value: null, error: "" });
      const footballRowsRequest = includeFootballSummary && sport !== "football" && footballEventResult.value
        ? repository.loadMyPicks(footballEventResult.value.eventId)
            .then((value) => ({ value, error: "" }))
            .catch((rowsError: unknown) => ({ value: [], error: readableError(rowsError) }))
        : Promise.resolve({ value: [], error: "" });
      const footballHistoryRequest = includeFootballSummary && sport !== "football"
        ? repository.loadMyHistory(footballSeason, "football")
            .then((value) => ({ value: value, error: "" }))
            .catch((historyError: unknown) => ({ value: emptyPickHistory, error: readableError(historyError) }))
        : Promise.resolve({ value: emptyPickHistory, error: "" });
      const [
        rows,
        nextLock,
        nextSummary,
        nextHistory,
        nextFutures,
        progressResult,
        footballSummaryResult,
        footballRowsResult,
        footballHistoryResult,
      ] = await Promise.all([
        nextEvent ? repository.loadMyPicks(nextEvent.eventId) : Promise.resolve([]),
        nextEvent ? repository.loadMyUnderdogLock(nextEvent.eventId) : Promise.resolve(null),
        repository.loadMySummary(season, sport),
        repository.loadMyHistory(sport === "football" && !nextEvent ? footballCalendar().season : season, sport),
        futuresRequest,
        nextEvent
          ? loadPickGroupProgress(nextEvent.eventId)
              .then((value) => ({ value, error: "" }))
              .catch((progressError: unknown) => ({ value: [], error: readableError(progressError) }))
          : Promise.resolve({ value: [], error: "" }),
        footballSummaryRequest,
        footballRowsRequest,
        footballHistoryRequest,
      ]);
      if (revision !== revisionRef.current || profileIdRef.current !== expectedProfileId) return;
      const nextSelections = selectionsFromRows(rows);
      setSelections(nextSelections);
      setFootballSelections(sport === "football" ? nextSelections : selectionsFromRows(footballRowsResult.value));
      setFootballLocks(footballLocksFromRows(rows));
      setFootballFutures(nextFutures);
      setGroupProgress(progressResult.value);
      setGroupProgressError(progressResult.error);
      setUnderdogLockState(nextLock);
      setSummary(nextSummary);
      setFootballSummary(
        sport === "football"
          ? nextSummary
          : footballSummaryResult.value ?? emptyPickSummary,
      );
      setFootballSummaryError(sport === "football" ? "" : footballSummaryResult.error);
      setHistory(nextHistory);
      setFootballHistory(sport === "football" ? nextHistory : footballHistoryResult.value);
      setFootballHomeError(
        footballEventResult.error || footballRowsResult.error || footballHistoryResult.error,
      );
      setError("");
    } catch (nextError) {
      if (revision !== revisionRef.current) return;
      lastFullRefreshAtRef.current = 0;
      setError(readableError(nextError));
    } finally {
      if (revision === revisionRef.current) {
        setLoading(false);
        setGroupProgressLoading(false);
      }
    }
  }, [includeFootballSummary, profileId, repository, sport]);

  useEffect(() => {
    lastFullRefreshAtRef.current = 0;
    setSavingBoutId(null);
    setSavingLock(false);
    setSavingFootballFutures(false);
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!repository) return undefined;
    // Safari fires both focus and visibilitychange on the same foreground.
    // Keep manual refresh and game actions immediate, but avoid two expensive
    // Picks history/event fan-outs for a single quick app switch.
    const refreshIfStale = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - lastFullRefreshAtRef.current < 60_000) return;
      void refresh();
    };
    window.addEventListener("focus", refreshIfStale);
    document.addEventListener("visibilitychange", refreshIfStale);
    return () => {
      window.removeEventListener("focus", refreshIfStale);
      document.removeEventListener("visibilitychange", refreshIfStale);
    };
  }, [refresh, repository]);

  const setPick = useCallback(async (boutId: string, fighterSlug: string) => {
    const expectedProfileId = profileId;
    if (!expectedProfileId) {
      identity.openDialog();
      return;
    }
    if (!repository || !event) {
      setError("Picks are not connected on this build.");
      return;
    }
    const bout = event.bouts.find((item) => item.boutId === boutId);
    if (!bout) {
      setError("That fight is no longer on the current Picks card.");
      return;
    }
    if (pickBoutLocked(event, bout)) {
      setError("This fight is locked. Your saved pick is preserved.");
      return;
    }

    setSavingBoutId(boutId);
    try {
      const saved = event.sport === "football"
        ? await repository.savePick(event.eventId, boutId, fighterSlug, footballLocks[boutId] === true)
        : await repository.savePick(event.eventId, boutId, fighterSlug);
      const [nextLock, nextSummary, nextProgress] = await Promise.all([
        repository.loadMyUnderdogLock(event.eventId),
        repository.loadMySummary(event.season, sport),
        loadPickGroupProgress(event.eventId).catch(() => groupProgress),
      ]);
      if (profileIdRef.current !== expectedProfileId) return;
      setSelections((current) => ({ ...current, [saved.boutId]: saved.fighterSlug }));
      if (event.sport === "football") {
        setFootballSelections((current) => ({ ...current, [saved.boutId]: saved.fighterSlug }));
        setFootballLocks((current) => ({ ...current, [saved.boutId]: saved.isLock === true }));
        setFootballSummary(nextSummary);
        setFootballSummaryError("");
      }
      setGroupProgress(nextProgress);
      setGroupProgressError("");
      setUnderdogLockState(nextLock);
      setSummary(nextSummary);
      setError("");
    } catch (nextError) {
      if (profileIdRef.current !== expectedProfileId) return;
      if (isFightLockRejection(nextError)) {
        await refresh();
        if (profileIdRef.current === expectedProfileId) setError("This fight just locked. Your saved pick was refreshed.");
      } else {
        setError(readableError(nextError));
      }
    } finally {
      if (profileIdRef.current === expectedProfileId) setSavingBoutId(null);
    }
  }, [event, footballLocks, groupProgress, identity.openDialog, profileId, refresh, repository, sport]);

  const setFootballLock = useCallback(async (boutId: string, isLock: boolean) => {
    const expectedProfileId = profileId;
    if (!expectedProfileId) {
      identity.openDialog();
      return;
    }
    if (!repository || !event || event.sport !== "football") {
      setError("Football Locks are not available on this Picks card.");
      return;
    }
    const bout = event.bouts.find((item) => item.boutId === boutId);
    if (!bout) {
      setError("That game is no longer on the current Picks slate.");
      return;
    }
    if (pickBoutLocked(event, bout)) {
      setError("This game is locked. Your saved Lock is preserved.");
      return;
    }
    const fighterSlug = selections[boutId];
    if (!fighterSlug) {
      setError("Pick a team before making it a Lock.");
      return;
    }
    if ((footballLocks[boutId] === true) === isLock) return;

    setSavingBoutId(boutId);
    try {
      const saved = await repository.savePick(event.eventId, boutId, fighterSlug, isLock);
      if (profileIdRef.current !== expectedProfileId) return;
      setSelections((current) => ({ ...current, [saved.boutId]: saved.fighterSlug }));
      setFootballSelections((current) => ({ ...current, [saved.boutId]: saved.fighterSlug }));
      setFootballLocks((current) => ({ ...current, [saved.boutId]: saved.isLock === true }));
      setError("");
    } catch (nextError) {
      if (profileIdRef.current !== expectedProfileId) return;
      if (isFightLockRejection(nextError)) {
        await refresh();
        if (profileIdRef.current === expectedProfileId) setError("This game just locked. Your saved Lock was refreshed.");
      } else {
        setError(readableError(nextError));
      }
    } finally {
      if (profileIdRef.current === expectedProfileId) setSavingBoutId(null);
    }
  }, [event, footballLocks, identity.openDialog, profileId, refresh, repository, selections]);

  const saveFootballFutures = useCallback(async (nextPicks: FootballFuturesPicks) => {
    const expectedProfileId = profileId;
    if (!expectedProfileId) return identity.openDialog();
    if (!repository || sport !== "football") {
      setError("Football Futures are not available on this Picks card.");
      return;
    }
    const saveFutures = repository.saveFootballFutures;
    const loadFutures = repository.loadFootballFutures;
    if (!saveFutures || !loadFutures) {
      setError("Football Futures are not connected on this build.");
      return;
    }
    if (footballFutures?.locked) {
      setError("Football Futures are locked. Your saved picks are preserved.");
      return;
    }
    const futuresSeason = footballFutures?.season ?? event?.season ?? new Date().getFullYear();
    setSavingFootballFutures(true);
    try {
      const saved = await saveFutures(futuresSeason, nextPicks);
      if (profileIdRef.current !== expectedProfileId) return;
      setFootballFutures(saved);
      setError("");
    } catch (nextError) {
      if (profileIdRef.current !== expectedProfileId) return;
      setError(readableError(nextError));
      try {
        const latest = await loadFutures(futuresSeason);
        if (profileIdRef.current === expectedProfileId) setFootballFutures(latest);
      } catch { /* preserve the save error */ }
    } finally {
      if (profileIdRef.current === expectedProfileId) setSavingFootballFutures(false);
    }
  }, [event?.season, footballFutures?.locked, footballFutures?.season, identity.openDialog, profileId, repository, sport]);

  const setUnderdogLock = useCallback(async (boutId: string, fighterSlug: string) => {
    const expectedProfileId = profileId;
    if (!expectedProfileId) return identity.openDialog();
    if (!repository || !event) {
      setError("Underdog Lock is not connected on this build.");
      return;
    }
    const bout = event.bouts.find((item) => item.boutId === boutId);
    if (!bout || pickBoutLocked(event, bout)) {
      setError("Underdog Lock is closed for this fight.");
      return;
    }
    setSavingLock(true);
    try {
      const saved = await repository.setUnderdogLock(event.eventId, boutId, fighterSlug);
      const nextProgress = await loadPickGroupProgress(event.eventId).catch(() => groupProgress);
      if (profileIdRef.current === expectedProfileId) {
        setUnderdogLockState(saved);
        setGroupProgress(nextProgress);
        setGroupProgressError("");
        setError("");
      }
    } catch (nextError) {
      if (profileIdRef.current !== expectedProfileId) return;
      if (isFightLockRejection(nextError)) {
        await refresh();
        if (profileIdRef.current === expectedProfileId) setError("This fight just locked. Your Underdog Lock was refreshed.");
      } else {
        setError(readableError(nextError));
      }
    } finally {
      if (profileIdRef.current === expectedProfileId) setSavingLock(false);
    }
  }, [event, groupProgress, identity.openDialog, profileId, refresh, repository]);

  const clearUnderdogLock = useCallback(async () => {
    const expectedProfileId = profileId;
    if (!expectedProfileId || !repository || !event || !underdogLock) return;
    const bout = event.bouts.find((item) => item.boutId === underdogLock.boutId);
    if (!bout || pickBoutLocked(event, bout)) {
      setError("Underdog Lock is closed for this fight.");
      return;
    }
    setSavingLock(true);
    try {
      await repository.clearUnderdogLock(event.eventId);
      const nextProgress = await loadPickGroupProgress(event.eventId).catch(() => groupProgress);
      if (profileIdRef.current === expectedProfileId) {
        setUnderdogLockState(null);
        setGroupProgress(nextProgress);
        setGroupProgressError("");
        setError("");
      }
    } catch (nextError) {
      if (profileIdRef.current !== expectedProfileId) return;
      if (isFightLockRejection(nextError)) {
        await refresh();
        if (profileIdRef.current === expectedProfileId) setError("This fight just locked. Your Underdog Lock was refreshed.");
      } else {
        setError(readableError(nextError));
      }
    } finally {
      if (profileIdRef.current === expectedProfileId) setSavingLock(false);
    }
  }, [event, groupProgress, profileId, refresh, repository, underdogLock]);

  const loadArchive = useCallback(async (year: number) => {
    if (!repository || !profileId) throw new Error("Sign in to open the archive.");
    return repository.loadMyHistory(year, sport);
  }, [profileId, repository, sport]);

  return (
    <PicksContext.Provider value={{
      configured: Boolean(repository),
      loading,
      groupProgressLoading,
      savingBoutId,
      savingLock,
      savingFootballFutures,
      error,
      groupProgressError,
      footballSummaryError,
      footballHomeError,
      event,
      footballEvent,
      selections,
      footballSelections,
      footballLocks,
      footballFutures,
      groupProgress,
      underdogLock,
      summary,
      footballSummary,
      history,
      loadArchive,
      footballHistory,
      refresh,
      setPick,
      setFootballLock,
      saveFootballFutures,
      setUnderdogLock,
      clearUnderdogLock,
    }}>
      {children}
    </PicksContext.Provider>
  );
}

export function useUfcLeague() {
  return useContext(PicksContext)?.history.league;
}

export function usePicks() {
  const value = useContext(PicksContext);
  if (!value) throw new Error("usePicks must be used inside PicksProvider");
  return value;
}
