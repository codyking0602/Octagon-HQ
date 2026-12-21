import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useOptionalPlayChallenges } from "../challenges/ChallengeProvider";
import type { PlayGameId } from "./playRegistry";
import { asChallengeJson, footballChallengeUrl } from "../back-room/footballChallengeRuntime";

export type CasualChallengeScope = "ufc" | "football" | "nba" | "mlb";
export type CasualChallengeLeague = "ufc" | "nfl" | "cfb" | "nba" | "mlb";
export type CasualChallengeGame = Extract<PlayGameId, "millionaire" | "average-fan" | "sports-feud" | "bar-trivia" | "wavelength">;

export function casualChallengeRoute(scope: CasualChallengeScope, game: CasualChallengeGame) {
  return `/${scope === "ufc" ? "play" : scope}/${game}`;
}
export function casualChallengeVersion(scope: CasualChallengeScope, game: CasualChallengeGame) {
  return `${scope}-${game}-casual-profile-v1`;
}
export function casualChallengeLeagueMatches(scope: CasualChallengeScope, league: unknown): league is CasualChallengeLeague {
  return scope === "football" ? league === "nfl" || league === "cfb" : league === scope;
}
export function frozenRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

/** Profile challenges are independent of all official Weekly/Daily state and history. */
export function useCasualProfileChallenge(game: CasualChallengeGame, scope: CasualChallengeScope, enabled: boolean) {
  const provider = useOptionalPlayChallenges();
  const location = useLocation();
  const route = casualChallengeRoute(scope, game);
  const version = casualChallengeVersion(scope, game);
  const active = enabled && scope !== "mlb" && location.pathname === route;
  const rawCode = active ? new URLSearchParams(location.search).get("match")?.toUpperCase() ?? "" : "";
  const code = /^[A-Z0-9]{4,12}$/.test(rawCode) ? rawCode : "";
  const row = code ? provider?.getChallenge(code) : null;
  const challenge = row && row.gameId === game && row.gameVersion === version
    && row.recipientId === provider?.activeProfile?.id && !row.declinedAt
    && Date.parse(row.expiresAt) > Date.now()
    && !row.hiddenFor.includes(row.recipientId) ? row : null;
  const [status, setStatus] = useState("");
  const submittedCode = useRef("");
  useEffect(() => {
    if (challenge && !challenge.openedAt && !challenge.completedAt) void provider?.markOpened(challenge.code);
  }, [challenge?.code, challenge?.openedAt, challenge?.completedAt, provider?.markOpened]);
  function submit(result: unknown) {
    if (!challenge || challenge.responderResult !== null || submittedCode.current === challenge.code) return;
    submittedCode.current = challenge.code;
    void provider?.submitResult(challenge.code, asChallengeJson(result));
  }
  async function send(league: CasualChallengeLeague, gameTitle: string, setup: Record<string, unknown>, result: { score: number }) {
    if (!active || rawCode || !provider || !casualChallengeLeagueMatches(scope, league)) return;
    setStatus(await provider.beginChallenge({
      gameId: game, gameVersion: version, gameTitle: `${league.toUpperCase()} ${gameTitle}`,
      summary: `${league.toUpperCase()} · ${result.score}/100`,
      setup: asChallengeJson({ ...setup, league }), creatorResult: asChallengeJson(result),
      shareTitle: `${league.toUpperCase()} ${gameTitle} Challenge`,
      shareText: "Play the same game and beat my score.",
      shareUrl: footballChallengeUrl(route, {}), externalShare: false,
    }));
  }
  return { route, code: rawCode, challenge, setup: frozenRecord(challenge?.setup),
    loading: Boolean(provider?.loading), canSend: Boolean(active && !rawCode && provider), status, send, submit };
}
