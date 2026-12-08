import { z } from "zod";
import { getSupabaseClient } from "../../lib/supabase";
import { isYouTubeVideoUrl } from "../../lib/youtubeVideoUrl";

// A Football editorial week begins Tuesday; public content releases at 6 AM Central.
// SQL derives the UTC release instant, automatically accounting for CST/CDT.
export const footballEditorialTuesdaySchema = z.iso.date().refine(
  (value) => new Date(value + "T12:00:00Z").getUTCDay() === 2,
  "Football editorial week must begin on Tuesday",
);

const stat = z.strictObject({
  value: z.string().trim().min(1),
  label: z.string().trim().min(1),
});

export const footballWeeklySpotlightSchema = z.strictObject({
  name: z.string().trim().min(1),
  team: z.string().trim().min(1),
  position: z.string().trim().min(1),
  stats: z.array(stat).length(4),
  result: z.string().trim().min(1),
  measurements: z.string().trim().min(1),
  team_color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  highlight_url: z.url().refine(isYouTubeVideoUrl, "A direct YouTube video or Short URL is required"),
  photo_source: z.url().optional(),
  photo_asset_path: z.string().trim().min(1).optional(),
  photo_kind: z.enum(["action", "portrait", "manual"]).optional(),
});

export const footballWeeklyGameSchema = z.strictObject({
  home_team: z.string().trim().min(1),
  away_team: z.string().trim().min(1),
  kickoff_at: z.iso.datetime({ offset: true }),
  event_id: z.string().trim().min(1).optional(),
  breakdown_id: z.string().trim().min(1).optional(),
  header_storage_path: z.string().trim().min(1).optional(),
  header_asset_path: z.string().trim().min(1).optional(),
  header_photo_sources: z.array(z.url()).max(4).optional(),
  // Sourced pregame snapshot for compact featured headers. Nullable rankings
  // mean genuinely unranked, not #0. Never infer records from a Picks spread.
  ranking_source: z.enum(["AP", "CFP"]).optional(),
  home_rank: z.number().int().min(1).max(25).nullable().optional(),
  away_rank: z.number().int().min(1).max(25).nullable().optional(),
  home_record: z.string().regex(/^\d{1,2}-\d{1,2}(?:-\d{1,2})?$/).optional(),
  away_record: z.string().regex(/^\d{1,2}-\d{1,2}(?:-\d{1,2})?$/).optional(),
}).refine((game) => game.home_team !== game.away_team, "Featured opponents must differ");

export const footballWeeklyDraftPatchSchema = z.strictObject({
  cfb_spotlight: footballWeeklySpotlightSchema.nullable().optional(),
  nfl_spotlight: footballWeeklySpotlightSchema.nullable().optional(),
  cfb_game_of_week: footballWeeklyGameSchema.nullable().optional(),
  nfl_game_of_week: footballWeeklyGameSchema.nullable().optional(),
}).refine((patch) => Object.keys(patch).length > 0, "Draft patch cannot be empty");

// Weekly recommendations are lightweight; the owner chooses IDs before full art/editorial prep.
const candidateId = z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/);
export const footballWeeklyPlayerCandidateSchema = z.strictObject({
  id: candidateId,
  name: z.string().trim().min(1),
  team: z.string().trim().min(1),
  position: z.string().trim().min(1),
  summary: z.string().trim().min(1),
});
export const footballWeeklyGameCandidateSchema = z.strictObject({
  id: candidateId,
  home_team: z.string().trim().min(1),
  away_team: z.string().trim().min(1),
  kickoff_at: z.iso.datetime({ offset: true }),
  summary: z.string().trim().min(1),
}).refine((game) => game.home_team !== game.away_team, "Featured opponents must differ");

export const footballWeeklyCandidateSetSchema = z.strictObject({
  players: z.array(footballWeeklyPlayerCandidateSchema).length(5).refine(
    (items) => new Set(items.map((item) => item.id)).size === 5, "Each player ID must be unique",
  ),
  games: z.array(footballWeeklyGameCandidateSchema).refine(
    (items) => (items.length === 0 || items.length === 5) && new Set(items.map((item) => item.id)).size === items.length, "Each game ID must be unique",
  ),
});

const candidateLists = z.strictObject({
  cfb: footballWeeklyCandidateSetSchema.optional(),
  nfl: footballWeeklyCandidateSetSchema.refine((item) => item.games.length === 5, "NFL requires five games").optional(),
}).default({});
const choice = z.strictObject({
  player: footballWeeklyPlayerCandidateSchema,
  game: footballWeeklyGameCandidateSchema.nullable(),
  selected_at: z.iso.datetime({ offset: true }),
  // The existing Supabase-owner panel records selected_by (auth.uid()).
  // The GitHub owner OIDC handoff records a verified GitHub actor instead;
  // never fabricate an auth user UUID for this identity.
  selected_by: z.uuid().optional(),
  selected_by_github_id: z.string().regex(/^[0-9]{1,20}$/).optional(),
  selected_via: z.literal("github-oidc-owner").optional(),
  source_sha: z.string().regex(/^[a-f0-9]{40}$/).optional(),
}).superRefine((item, context) => {
  const signedGithubChoice = item.selected_via === "github-oidc-owner";
  if (signedGithubChoice
    ? Boolean(item.selected_by || !item.selected_by_github_id || !item.source_sha)
    : Boolean(!item.selected_by || item.selected_by_github_id || item.source_sha)) {
    context.addIssue({ code: "custom", message: "Owner selection must have exactly one verifiable identity source" });
  }
});
const choiceLists = z.strictObject({ cfb: choice.optional(), nfl: choice.refine((item) => item.game !== null, "NFL requires a game selection").optional() }).default({});

// The upcoming content week is always the NEXT local Tuesday, even on Tuesday.
export function nextFootballEditorialTuesday(now = new Date()): string {
  const pieces = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(now);
  const part = (name: string) => Number(pieces.find((piece) => piece.type === name)?.value);
  const localNoonUtc = new Date(Date.UTC(part("year"), part("month") - 1, part("day"), 12));
  const delta = (2 - localNoonUtc.getUTCDay() + 7) % 7 || 7;
  localNoonUtc.setUTCDate(localNoonUtc.getUTCDate() + delta);
  return localNoonUtc.toISOString().slice(0, 10);
}


/** Keep the active Tuesday visible until Monday night, when the next menu opens. */
export function activeFootballEditorialTuesday(now = new Date()): string {
  const pieces = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", hourCycle: "h23", weekday: "short",
  }).formatToParts(now);
  const get = (name: string) => pieces.find((p) => p.type === name)?.value ?? "";
  const day = new Date(Date.UTC(Number(get("year")),Number(get("month")) - 1,Number(get("day")),12));
  const weekday = day.getUTCDay();
  const shift = weekday === 0 || weekday === 1
    ? 2 - weekday : -((weekday - 2 + 7) % 7);
  day.setUTCDate(day.getUTCDate() + shift);
  return day.toISOString().slice(0,10);
}


const editorialText = z.string().trim().min(35);
const editorialBattle = z.strictObject({
  title: z.string().trim().min(1), body: editorialText, edge: z.string().trim().min(1),
});
const editorialTeamPath = z.strictObject({ team: z.string().trim().min(1), body: editorialText });
const editorialPlayer = z.strictObject({
  name: z.string().trim().min(1), position: z.string().trim().min(1),
  body: z.string().trim().min(1),
});
const editorialPlayerTeam = z.strictObject({
  team: z.string().trim().min(1), players: z.array(editorialPlayer).length(3),
});

const legacyMatchupProof = z.strictObject({
  setup: z.array(z.string().trim().min(40)).length(2),
  things: z.array(editorialBattle).length(3),
  paths_to_win: z.array(editorialTeamPath).length(2),
  players_to_watch: z.array(editorialPlayerTeam).length(2),
  unit_edges: z.array(editorialBattle).length(2),
});
const lockedGOTWProof = z.strictObject({
  setup: z.array(z.string().trim().min(40)).length(1),
  things: z.array(z.strictObject({ title: z.string().trim().min(1), body: editorialText })).length(3),
  bottom_line: z.string().trim().min(40),
});
export const footballWeeklyEditorialProofSchema = z.strictObject({
  source_urls: z.array(z.url().refine((url) => url.startsWith("https://"))).min(2),
  breakdown: z.union([lockedGOTWProof, legacyMatchupProof]),
});
const preparedEditorial = footballWeeklyEditorialProofSchema.extend({
  breakdown: footballWeeklyEditorialProofSchema.shape.breakdown.nullable(),
  prepared_at: z.iso.datetime({ offset: true }),
  player_id: candidateId,
  game_id: candidateId.nullable(),
  ready_at: z.iso.datetime({ offset: true }).optional(),
  published_at: z.iso.datetime({ offset: true }).optional(),
  armed_by: z.uuid().nullable().optional(),
  media_verification: z.strictObject({
    spotlight_url: z.url(),
    header_url: z.url().optional(),
    deployed_sha: z.string().regex(/^[0-9a-f]{40}$/),
  }).optional(),
});
const editorialProductions = z.strictObject({
  cfb: preparedEditorial.optional(),
  nfl: preparedEditorial.refine((item) => item.game_id !== null && item.breakdown !== null, "NFL requires a full matchup").optional(),
}).default({});

export const footballWeeklyPreparedSpotlightSchema = footballWeeklySpotlightSchema.safeExtend({
  photo_source: z.url().refine((url) => url.startsWith("https://")),
  photo_asset_path: z.string().regex(/^\/assets\/football\/weekly\/\d{4}-\d{2}-\d{2}\/(cfb|nfl)\/spotlight[.]webp$/),
  photo_kind: z.enum(["action", "portrait", "manual"]),
  highlight_url: z.url().refine(isYouTubeVideoUrl, "A direct YouTube video or Short URL is required"),
}).refine((item) => new Set(item.stats.map((stat) => stat.label.trim().toUpperCase())).size === 4,
  "Spotlight stats must use four distinct labels");

// One original SeatGeek matchup image contains both teams. Never accept a
// two-player montage or arbitrary third-party image as new weekly artwork.
export const footballWeeklyPreparedGameSchema = footballWeeklyGameSchema.safeExtend({
  header_asset_path: z.string().regex(/^\/assets\/football\/weekly\/\d{4}-\d{2}-\d{2}\/(cfb|nfl)\/game-header[.]webp$/).optional(),
  header_photo_sources: z.array(z.url().refine((url) =>
    /^https:\/\/(www\.)?seatgeekimages\.com\/matchup\/[^?#]+\.(jpg|jpeg|png|webp)(\?[^#]*)?$/.test(url),
    "A real SeatGeek matchup graphic URL is required",
  )).length(1).optional(),
});

export const footballWeeklyContentPackageSchema = z.object({
  week_of: footballEditorialTuesdaySchema,
  release_at: z.iso.datetime({ offset: true }),
  status: z.enum(["draft", "approved", "ready", "published"]),
  cfb_spotlight: footballWeeklySpotlightSchema.nullable(),
  nfl_spotlight: footballWeeklySpotlightSchema.nullable(),
  cfb_game_of_week: footballWeeklyGameSchema.nullable(),
  nfl_game_of_week: footballWeeklyGameSchema.nullable(),
  proposals: candidateLists,
  choices: choiceLists,
  production: editorialProductions,
  approved_at: z.string().nullable(),
  ready_at: z.string().nullable(),
  published_at: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
});

export const footballWeeklyMediaVerificationSchema = z.strictObject({
  spotlight_url: z.url(),
  header_url: z.url().optional(),
  deployed_sha: z.string().regex(/^[0-9a-f]{40}$/),
});

export type FootballWeeklyDraftPatch = z.infer<typeof footballWeeklyDraftPatchSchema>;
export type FootballWeeklyContentPackage = z.infer<typeof footballWeeklyContentPackageSchema>;

export interface FootballWeeklyContentRepository {
  load: (weekOf: string) => Promise<FootballWeeklyContentPackage | null>;
  saveDraft: (weekOf: string, patch: FootballWeeklyDraftPatch) => Promise<FootballWeeklyContentPackage>;
  stageCandidates: (weekOf: string, sport: "cfb" | "nfl", candidates: z.infer<typeof footballWeeklyCandidateSetSchema>) => Promise<FootballWeeklyContentPackage>;
  selectChoices: (weekOf: string, sport: "cfb" | "nfl", playerId: string, gameId: string | null) => Promise<FootballWeeklyContentPackage>;
  prepareEditorial: (weekOf: string, sport: "cfb" | "nfl", spotlight: z.infer<typeof footballWeeklyPreparedSpotlightSchema>, game: z.infer<typeof footballWeeklyPreparedGameSchema> | null, editorial: Omit<z.infer<typeof footballWeeklyEditorialProofSchema>, "breakdown"> & { breakdown: z.infer<typeof footballWeeklyEditorialProofSchema>["breakdown"] | null }) => Promise<FootballWeeklyContentPackage>;
  armEditorial: (weekOf: string, sport: "cfb" | "nfl", verified: z.infer<typeof footballWeeklyMediaVerificationSchema>) => Promise<FootballWeeklyContentPackage>;
}

// Phase 1: owner-only persistence, not a live content publishing path.
export function createFootballWeeklyContentRepository(): FootballWeeklyContentRepository | null {
  const client = getSupabaseClient();
  if (!client) return null;
  return {
    async load(weekOf) {
      const { data, error } = await client.rpc("get_football_weekly_content_package", {
        p_week_of: footballEditorialTuesdaySchema.parse(weekOf),
      });
      if (error) throw new Error(error.message);
      return data === null ? null : footballWeeklyContentPackageSchema.parse(data);
    },
    async saveDraft(weekOf, patch) {
      const { data, error } = await client.rpc("save_football_weekly_content_draft", {
        p_week_of: footballEditorialTuesdaySchema.parse(weekOf),
        p_patch: footballWeeklyDraftPatchSchema.parse(patch),
      });
      if (error) throw new Error(error.message);
      return footballWeeklyContentPackageSchema.parse(data);
    },
    async stageCandidates(weekOf, sport, candidates) {
      const { data, error } = await client.rpc("stage_football_weekly_editorial_candidates", {
        p_week_of: footballEditorialTuesdaySchema.parse(weekOf),
        p_sport: sport,
        p_candidates: footballWeeklyCandidateSetSchema.parse(candidates),
      });
      if (error) throw new Error(error.message);
      return footballWeeklyContentPackageSchema.parse(data);
    },
    async selectChoices(weekOf, sport, playerId, gameId) {
      const { data, error } = await client.rpc("select_football_weekly_editorial_choices", {
        p_week_of: footballEditorialTuesdaySchema.parse(weekOf),
        p_sport: sport,
        p_player_id: candidateId.parse(playerId),
        p_game_id: candidateId.nullable().parse(gameId),
      });
      if (error) throw new Error(error.message);
      return footballWeeklyContentPackageSchema.parse(data);
    },
    async prepareEditorial(weekOf, sport, spotlight, game, editorial) {
      const { data, error } = await client.rpc("prepare_football_weekly_editorial", {
        p_week_of: footballEditorialTuesdaySchema.parse(weekOf),
        p_sport: sport,
        p_spotlight: footballWeeklyPreparedSpotlightSchema.parse(spotlight),
        p_game: footballWeeklyPreparedGameSchema.nullable().parse(game),
        p_editorial: footballWeeklyEditorialProofSchema.extend({ breakdown: footballWeeklyEditorialProofSchema.shape.breakdown.nullable() }).parse(editorial),
      });
      if (error) throw new Error(error.message);
      return footballWeeklyContentPackageSchema.parse(data);
    },
    async armEditorial(weekOf, sport, verified) {
      const { data, error } = await client.rpc("arm_football_weekly_editorial", {
        p_week_of: footballEditorialTuesdaySchema.parse(weekOf),
        p_sport: sport,
        p_verified_assets: footballWeeklyMediaVerificationSchema.parse(verified),
      });
      if (error) throw new Error(error.message);
      return footballWeeklyContentPackageSchema.parse(data);
    },
  };
}
