import { ufcSeason } from "../picks/ufcSeason";
import { z } from "zod";
import { getSupabaseClient } from "../../lib/supabase";

export const SPORT_CHAMPIONSHIP_PLACEMENTS = [100, 92, 85, 79, 74, 70] as const;
export const SPORT_CHAMPIONSHIP_WEIGHTS = { picks: 100, daily: 0, featured: 0 } as const;

const eventResultSchema = z.object({
  type: z.enum(["picks", "daily", "featured"]),
  date: z.string(),
  label: z.string(),
  rank: z.number().int().positive().nullable(),
  event_id: z.string().optional(),
  dropped: z.boolean().optional(),
  points: z.number(),
  played: z.boolean(),
  raw_score: z.number().nullable().optional(),
});

const entrySchema = z.object({
  profile_id: z.string().uuid(),
  display_name: z.string(),
  initials: z.string(),
  is_current_user: z.boolean(),
  rank: z.number().int().positive(),
  rating: z.number().nullable(),
  picks_rating: z.number(),
  daily_rating: z.number(),
  featured_rating: z.number(),
  play_rating: z.number().nullable(),
  picks_rank: z.number().int().positive(),
  daily_rank: z.number().int().positive(),
  featured_rank: z.number().int().positive(),
  play_rank: z.number().int().positive(),
  picks_played: z.number().int().nonnegative(),
  daily_played: z.number().int().nonnegative(),
  featured_played: z.number().int().nonnegative(),
  movement: z.number().int().nullable().optional(),
  behind: z.number().optional(),
  scenarios: z.array(z.object({
    remaining:z.number().int(), floor:z.number(), rival:z.number(),
  })).optional(),
  wins: z.number().int().optional(),
  podiums: z.number().int().optional(),
  accuracy: z.number().nullable().optional(),
  event_results: z.array(eventResultSchema).default([]),
});
const weightsSchema = z.object({
  picks: z.number().int().nonnegative(),
  daily: z.number().int().nonnegative(),
  featured: z.number().int().nonnegative(),
});
const countsSchema = z.object({
  picks: z.number().int().nonnegative(),
  daily: z.number().int().nonnegative(),
  featured: z.number().int().nonnegative(),
});
const championshipSchema = z.object({
  sport: z.enum(["football", "ufc"]),
  season: z.number().int(),
  final: z.boolean().optional(),
  scoring: z.literal("placement-drops").optional(),
  field_size: z.number().int().nonnegative(),
  weights: weightsSchema,
  event_counts: countsSchema,
  entries: z.array(entrySchema),
  own: entrySchema.nullable(),
});
export type SportChampionshipEntry = z.infer<typeof entrySchema>;
export type SportChampionship = z.infer<typeof championshipSchema>;
export type SportChampionshipSport = SportChampionship["sport"];

export function parseSportChampionship(raw: unknown): SportChampionship {
  return championshipSchema.parse(raw);
}

type ChampionshipClient = {
  rpc: (name: string, params: Record<string, unknown>) =>
    PromiseLike<{ data: unknown; error: { message?: string } | null }>;
};

export async function loadSportChampionship(
  sport: SportChampionshipSport,
  season = sport === "ufc" ? ufcSeason() : 2026,
  suppliedClient?: ChampionshipClient | null,
): Promise<SportChampionship> {
  const client = suppliedClient === undefined
    ? getSupabaseClient() as unknown as ChampionshipClient | null
    : suppliedClient;
  if (!client) throw new Error("Championship standings are not connected.");
  const { data, error } = await client.rpc("get_sport_championship", {
    p_sport: sport,
    p_season: season,
  });
  if (error) throw new Error(error.message || "Championship standings could not load.");
  return parseSportChampionship(data);
}

const weekSchema = z.object({
  week_start: z.string(),
  week_end: z.string(),
  winner: entrySchema,
  entries: z.array(entrySchema),
  weights: weightsSchema,
  event_counts: countsSchema,
});
const weeklySchema = z.object({
  sport: z.enum(["football", "ufc"]),
  season: z.number().int(),
  latest: weekSchema.nullable(),
  weeks: z.array(weekSchema),
});
export type SportChampionshipWeek = z.infer<typeof weekSchema>;
export type SportChampionshipWeekly = z.infer<typeof weeklySchema>;

export async function loadSportChampionshipWeekly(
  sport: SportChampionshipSport,
  season = sport === "ufc" ? ufcSeason() : 2026,
  suppliedClient?: ChampionshipClient | null,
): Promise<SportChampionshipWeekly> {
  const client = suppliedClient === undefined
    ? getSupabaseClient() as unknown as ChampionshipClient | null
    : suppliedClient;
  if (!client) throw new Error("Weekly Championship is not connected.");
  const { data, error } = await client.rpc("get_sport_championship_weekly", {
    p_sport: sport,
    p_season: season,
  });
  if (error) throw new Error(error.message || "Weekly Championship could not load.");
  return weeklySchema.parse(data);
}


const ufcMonthSchema = z.object({
  month_start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  month_end: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  winner: entrySchema,
  entries: z.array(entrySchema).min(1),
  weights: weightsSchema,
  event_counts: countsSchema,
});
const ufcMonthlySchema = z.object({
  sport: z.literal("ufc"),
  season: z.number().int(),
  latest: ufcMonthSchema.nullable(),
  months: z.array(ufcMonthSchema),
});
export type UfcMonthlyChampionshipMonth = z.infer<typeof ufcMonthSchema>;
export type UfcMonthlyChampionship = z.infer<typeof ufcMonthlySchema>;

/** The existing 60% Picks / 40% Play Championship, finalized by calendar month. */
export async function loadUfcMonthlyChampionship(
  season = ufcSeason(),
  suppliedClient?: ChampionshipClient | null,
): Promise<UfcMonthlyChampionship> {
  const client = suppliedClient === undefined
    ? getSupabaseClient() as unknown as ChampionshipClient | null
    : suppliedClient;
  if (!client) throw new Error("UFC Monthly Championship is not connected.");
  const { data, error } = await client.rpc("get_ufc_monthly_championship", {
    p_season: season,
  });
  if (error) throw new Error(error.message || "UFC Monthly Championship could not load.");
  return ufcMonthlySchema.parse(data);
}
