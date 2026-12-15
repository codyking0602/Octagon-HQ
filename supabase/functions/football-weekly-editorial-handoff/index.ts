import { createClient } from "npm:@supabase/supabase-js@2.110.7";
import { createRemoteJWKSet, jwtVerify } from "npm:jose@6.1.0";
import { verifyEditorialStaging, verifyEditorialPreparation } from "./receipt.ts";

// No GitHub secret, personal token or Supabase service-role key leaves this function.
// OIDC credentials are issued to the exact reviewed workflow running on main.
const repo = "codyking0602/Octagon-HQ";
const workflowRef = repo + "/.github/workflows/football-weekly-editorial-handoff.yml@refs/heads/main";
const audience = "octagon-hq-football-editorial";
const ownerActorId = "284170760";
const jwks = createRemoteJWKSet(new URL("https://token.actions.githubusercontent.com/.well-known/jwks"));
type Payload = Record<string, unknown>;
const isObject = (value: unknown): value is Payload =>
  !!value && typeof value === "object" && !Array.isArray(value);
const respond = (body: Payload, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: {
    "content-type": "application/json", "cache-control": "no-store",
  } });
const validWeek = (week: unknown) => typeof week === "string" &&
  /^20\d{2}-\d{2}-\d{2}$/.test(week) &&
  !Number.isNaN(Date.parse(week + "T12:00:00Z")) &&
  new Date(week + "T12:00:00Z").getUTCDay() === 2;

export async function handleFootballHandoff(req: Request) {
  if (req.method !== "POST") return respond({ error: "POST required" }, 405);
  const match = /^Bearer (\S+)$/.exec(req.headers.get("authorization") ?? "");
  if (!match) return respond({ error: "GitHub workflow OIDC authentication required" }, 401);
  let claims: Payload;
  try {
    const verified = await jwtVerify(match[1], jwks, {
      issuer: "https://token.actions.githubusercontent.com",
      audience,
      algorithms: ["RS256"],
      clockTolerance: "30s",
    });
    claims = verified.payload;
  } catch {
    return respond({ error: "Untrusted GitHub OIDC token" }, 401);
  }
  if (claims.repository !== repo || String(claims.repository_id) !== "1309429296" ||
      claims.repository_owner !== "codyking0602" ||
      claims.ref !== "refs/heads/main" || claims.workflow_ref !== workflowRef ||
      !["push","workflow_dispatch"].includes(String(claims.event_name)) ||
      !/^[0-9a-f]{40}$/.test(String(claims.sha))) {
    return respond({ error: "GitHub workflow/repository/ref not authorized" }, 403);
  }
  let data: Payload;
  try { data = await req.json(); } catch { return respond({ error: "Valid JSON required" }, 400); }
  if (!isObject(data) || Object.keys(data).some((key) =>
      !["week_of","sport","candidates","selection","preparation"].includes(key)) ||
      !validWeek(data.week_of) || !["cfb","nfl"].includes(String(data.sport)) ||
      !isObject(data.candidates) ||
      Object.keys(data.candidates).sort().join(",") !== "games,players" ||
      !Array.isArray(data.candidates.players) || data.candidates.players.length !== 5 ||
      !Array.isArray(data.candidates.games) || (data.candidates.games.length !== 5 &&
        !(data.sport === "cfb" && String(data.week_of) >= "2026-12-08" && data.candidates.games.length === 0))) {
    return respond({ error: "Invalid five-plus-five Football manifest" }, 400);
  }
  const spotlightOnly = data.sport === "cfb" && String(data.week_of) >= "2026-12-08" && data.candidates.games.length === 0;
  const selection = data.selection;
  if (selection !== undefined && (!isObject(selection) ||
      Object.keys(selection).sort().join(",") !== "game_id,player_id" ||
      typeof selection.player_id !== "string" || (spotlightOnly ? selection.game_id !== null : typeof selection.game_id !== "string"))) {
    return respond({ error: "Selection must have exact staged IDs" }, 400);
  }
  if ((selection || data.preparation) && (String(claims.actor_id) !== ownerActorId ||
      !["push","workflow_dispatch"].includes(String(claims.event_name)))) {
    return respond({ error: "Owner-authenticated GitHub execution required for selections" }, 403);
  }
  const preparation = data.preparation;
  if (preparation !== undefined && (!selection ||
      !isObject(preparation) ||
      Object.keys(preparation).sort().join(",") !== "editorial,game,spotlight" ||
      !isObject(preparation.spotlight) || (spotlightOnly ? preparation.game !== null : !isObject(preparation.game)) ||
      !isObject(preparation.editorial))) {
    return respond({ error: "Preparation requires explicit owner selection and full editorial" }, 400);
  }
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return respond({ error: "Backend secrets unavailable" }, 503);
  const admin = createClient(url, key, { auth: {
    autoRefreshToken: false, persistSession: false,
  } });
  const args = {
    p_week_of: data.week_of,
    p_sport: data.sport,
    p_candidates: data.candidates,
    p_player_id: isObject(selection) ? selection.player_id : null,
    p_game_id: isObject(selection) ? selection.game_id : null,
    p_actor_id: String(claims.actor_id),
    p_source_sha: String(claims.sha),
  };
  // An explicit correction is a separate atomic owner-only transition. Never
  // silently interpret an ordinary changed selection as authorization to unlock it.
  if (isObject(preparation) && isObject(preparation.editorial) &&
      Object.prototype.hasOwnProperty.call(preparation.editorial, "gotw_correction")) {
    const correction = preparation.editorial.gotw_correction;
    if (data.sport !== "nfl" || !isObject(selection) || !isObject(correction) ||
        Object.keys(correction).sort().join(",") !== "previous_game_id,reason" ||
        typeof correction.previous_game_id !== "string" ||
        typeof correction.reason !== "string" || correction.reason.trim().length < 20 ||
        String(claims.actor_id) !== ownerActorId) {
      return respond({ error: "Explicit owner-signed NFL GOTW correction required" }, 400);
    }
    const corrected = await admin.rpc("correct_armed_nfl_gotw", {
      p_week_of: args.p_week_of, p_candidates: args.p_candidates,
      p_player_id: args.p_player_id, p_game_id: args.p_game_id,
      p_spotlight: preparation.spotlight, p_game: preparation.game,
      p_editorial: preparation.editorial, p_actor_id: args.p_actor_id,
      p_source_sha: args.p_source_sha,
    });
    if (corrected.error || !isObject(corrected.data)) {
      return respond({ error: corrected.error?.message ?? "Correction readback failed" }, 409);
    }
    try {
      const staging = verifyEditorialStaging(data, corrected.data);
      const prepared = verifyEditorialPreparation(data, corrected.data);
      const prod = isObject(corrected.data.production) ? corrected.data.production.nfl : null;
      if (!isObject(prod) || typeof prod.ready_at !== "string") throw new Error("NFL correction not armed");
      return respond({ status: "verified", week_of: data.week_of, sport: data.sport,
        ...staging, preparation_recorded: prepared, source_sha: String(claims.sha) });
    } catch {
      return respond({ error: "Corrected NFL package differs from signed manifest" }, 503);
    }
  }
  const { data: saved, error } = await admin.rpc("ingest_football_weekly_editorial_handoff", args);
  if (error || !isObject(saved)) {
    console.error("Football weekly editorial handoff rejected", {
      week: data.week_of, sport: data.sport, error: error?.message ?? "no receipt",
    });
    return respond({ error: error?.message ?? "Canonical readback failed" }, 409);
  }
  let staging: ReturnType<typeof verifyEditorialStaging>;
  try { staging = verifyEditorialStaging(data, saved); }
  catch { return respond({ error: "Post-write canonical shortlist or selection verification failed" }, 503); }
  let prepared = false;
  if (preparation && isObject(preparation)) {
    const preparedResult = await admin.rpc("ingest_football_weekly_editorial_preparation", {
      p_week_of: data.week_of, p_sport: data.sport,
      p_spotlight: preparation.spotlight, p_game: preparation.game,
      p_editorial: preparation.editorial, p_actor_id: String(claims.actor_id),
      p_source_sha: String(claims.sha),
    });
    if (preparedResult.error || !isObject(preparedResult.data)) {
      console.error("Canonical Football preparation rejected", { week: data.week_of, sport: data.sport, error: preparedResult.error?.message ?? "no receipt" });
      return respond({ error: preparedResult.error?.message ?? "Canonical preparation readback failed" }, 409);
    }
    try { prepared = verifyEditorialPreparation(data, preparedResult.data); }
    catch { return respond({ error: "Canonical preparation differs from signed manifest" }, 503); }
  }
  return respond({
    status: "verified", week_of: data.week_of, sport: data.sport,
    ...staging,
    preparation_recorded: prepared,
    source_sha: String(claims.sha),
  });
}
Deno.serve(handleFootballHandoff);
