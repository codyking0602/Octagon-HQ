import { useEffect, useMemo } from "react";
import { useLocation } from "react-router-dom";
import { playGameDefinition, type PlayGameId, type PlaySport } from "../play/playRegistry";
import { usePlayChallenges } from "./ChallengeProvider";
import type { PlayChallenge } from "./challengeModel";

export const PLAY_ROUTE_BY_GAME: Partial<Record<PlayGameId, string>> = {
  "find-leader": "/play/find-leader",
  wavelength: "/play/wavelength",
  "blind-resume": "/play/blind-resume",
  "blind-rank": "/play/blind-rank",
  "keep-cut": "/play/keep-cut",
  auction: "/play/auction",
  "draft-room": "/football/draft-room",
  "gm-football": "/football/gm-mode",
  "gm-nba": "/nba/gm",
  "wheel-football": "/football/wheel",
  "higher-lower": "/football/higher-lower",
  "wheel-ufc": "/play/wheel",
  "hit-the-number": "/play/hit-the-number",
};

function challengeCodeFromSearch(search: string, gameId: PlayGameId) {
  const params = new URLSearchParams(search);
  const value = params.get("match")
    ?? (gameId === "find-leader" ? params.get("challenge") : null)
    ?? "";
  return /^[a-z0-9]{4,12}$/i.test(value) ? value.toUpperCase() : "";
}

export function challengeSport(challenge: PlayChallenge): PlaySport {
  if (challenge.gameVersion.startsWith("football-") || challenge.playUrl.includes("/back-room/football/")) {
    return "football";
  }
  try {
    const pathname = new URL(challenge.playUrl, "https://octagon.invalid").pathname;
    if (playGameDefinition(challenge.gameId, "football").route === pathname) return "football";
  } catch {
    // Missing or malformed stored URLs fall through to UFC unless the version already identifies Football.
  }
  return "ufc";
}

function canonicalChallengeRoute(challenge: PlayChallenge) {
  if (challenge.gameId === "gm-nba") return "/nba/gm";
  if (challenge.gameVersion.startsWith("nba-") && ["millionaire", "average-fan", "sports-feud", "bar-trivia", "wavelength"].includes(challenge.gameId)) return `/nba/${challenge.gameId}`;
  // NBA Who Am I shares the authored game and challenge engine, but its full
  // Basketball Games catalog does not go public until after the World Series.
  if (challenge.gameId === "who-am-i" && challenge.gameVersion.startsWith("nba-who-am-i-")) {
    return "/nba/who-am-i";
  }
  if (challenge.gameId === "find-leader" && challenge.gameVersion.startsWith("nba-find-leader-")) {
    return "/nba/find-the-leader";
  }
  if (challenge.gameId === "higher-lower" && challenge.gameVersion.startsWith("nba-higher-lower-")) {
    return "/nba/higher-lower";
  }
  if (challenge.gameId === "hit-the-number" && challenge.gameVersion.startsWith("nba-hit-the-number-")) {
    return "/nba/hit-the-number";
  }
  try {
    return playGameDefinition(challenge.gameId, challengeSport(challenge)).route;
  } catch {
    return PLAY_ROUTE_BY_GAME[challenge.gameId] ?? null;
  }
}

function exactShareParams(challenge: PlayChallenge) {
  try {
    return new URLSearchParams(new URL(challenge.playUrl, "https://octagon.invalid").search);
  } catch {
    return new URLSearchParams();
  }
}

export function challengePlayRoute(challenge: PlayChallenge) {
  const canonicalRoute = canonicalChallengeRoute(challenge);
  if (!canonicalRoute) return "/play";

  const params = exactShareParams(challenge);
  const codeParam = challenge.gameId === "find-leader" ? "challenge" : "match";
  params.set(codeParam, challenge.code);
  return `${canonicalRoute}?${params.toString()}`;
}

export function useProfileChallengeMatch(gameId: PlayGameId) {
  const location = useLocation();
  const {
    activeProfile,
    profiles,
    getChallenge,
    markOpened,
    submitResult,
  } = usePlayChallenges();
  const code = useMemo(() => challengeCodeFromSearch(location.search, gameId), [gameId, location.search]);
  const candidate = code ? getChallenge(code) : null;
  const challenge = candidate?.gameId === gameId ? candidate : null;
  const creator = challenge
    ? profiles.find((profile) => profile.id === challenge.creatorId) ?? null
    : null;
  const isRecipient = Boolean(challenge && activeProfile?.id === challenge.recipientId);

  useEffect(() => {
    if (
      challenge
      && isRecipient
      && !challenge.openedAt
      && !challenge.completedAt
      && !challenge.declinedAt
    ) {
      markOpened(challenge.code);
    }
  }, [challenge, isRecipient, markOpened]);

  return {
    code,
    challenge,
    creator,
    isRecipient,
    activeProfile,
    submitResult: (result: Parameters<typeof submitResult>[1]) => {
      if (challenge && isRecipient && challenge.responderResult === null) {
        submitResult(challenge.code, result);
      }
    },
  };
}
