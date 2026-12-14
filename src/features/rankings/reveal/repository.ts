import { useQuery } from "@tanstack/react-query";
import { getSupabaseClient } from "../../../lib/supabase";
import type { Edition, BroadcastEdition } from "./history";

export function useRankingHistory() {
  return useQuery({
    queryKey: ["ufc-ranking-history"],
    queryFn: async (): Promise<Edition[]> => {
      const client = getSupabaseClient();
      if (!client) return [];
      const { data, error } = await client.rpc("ufc_ranking_history");
      if (error) throw error;
      return Array.isArray(data) ? data : [];
    },
  }).data;
}

const session = new Set<string>();
const viewKey = (id: string, member?: string) => `hq:rankings:${member ?? "guest"}:${id}`;

export function seen(id: string, member?: string) {
  const key = viewKey(id, member);
  try { return session.has(key) || !!localStorage.getItem(key); }
  catch { return session.has(key); }
}

export async function record(id: string, action: "start" | "skipped" | "completed", member?: string) {
  const key = viewKey(id, member);
  const save = async () => {
    if (action === "start" && seen(id, member)) return false;
    if (member) {
      // Never use a local guest claim when the account authority is unavailable.
      const response = await getSupabaseClient()?.rpc("record_ufc_reveal", { p_edition: id, p_action: action });
      if (!response || response.error) return false;
      if (action === "start" && response.data !== true) {
        session.add(key);
        return false;
      }
    }
    session.add(key);
    try {
      if (localStorage.getItem(key) !== "completed") localStorage.setItem(key, action);
    } catch { /* Session-only in private browsers. */ }
    return true;
  };
  try {
    return await (!member && navigator.locks ? navigator.locks.request(key, save) : save());
  } catch { return false; }
}

export interface RevealDraft { edition: BroadcastEdition; token: string }
export function useRevealBroadcasts(enabled = true) {
  return useQuery({ queryKey: ["ufc-reveal-broadcasts"], enabled, queryFn: async (): Promise<BroadcastEdition[]> => {
    const client = getSupabaseClient(); if (!client) return [];
    const { data, error } = await client.rpc("ufc_reveal_broadcasts");
    if (error) throw error;
    return Array.isArray(data) ? data : [];
  } }).data;
}
export function useRevealDraft(enabled: boolean, member?: string) {
  return useQuery({ queryKey: ["ufc-reveal-draft", member], enabled: enabled && !!member, queryFn: async (): Promise<RevealDraft | null> => {
    const client = getSupabaseClient(); if (!client) return null;
    const { data, error } = await client.rpc("preview_ufc_reveal");
    if (error) throw error;
    return data ?? null;
  } });
}
