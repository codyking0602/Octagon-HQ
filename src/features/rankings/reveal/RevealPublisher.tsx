import { useState } from "react";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useIdentity } from "../../identity/IdentityProvider";
import { getSupabaseClient } from "../../../lib/supabase";
import { broadcastMoves } from "./history";
import { fighterName } from "./portraits";
import { useRevealDraft } from "./repository";
import "./reveal.css";
export function RevealPublisher() {
  const { profile } = useIdentity();
  const owner = profile?.canControlPicks === true;
  const draft = useRevealDraft(owner, profile?.id);
  const cache = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  if (!owner) return null;
  const data = draft.data;
  async function publish() {
    if (!data || busy || !window.confirm("Publish this Rankings Reveal and notify members?")) return;
    setBusy(true); setMessage("");
    try {
      const response = await getSupabaseClient()?.rpc("publish_ufc_reveal", { p_token: data.token });
      if (!response || response.error) throw new Error(response?.error?.message ?? "Publisher unavailable");
      setMessage(response.data.created ? "Published · " + response.data.notifications + " inbox notifications" : "Already published");
      await cache.invalidateQueries({ queryKey: ["ufc-reveal-broadcasts"] });
      await cache.invalidateQueries({ queryKey: ["ufc-reveal-draft"] });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Publication failed");
      await draft.refetch();
    } finally { setBusy(false); }
  }
  return <details className="surface-card reveal-publisher">
    <summary>Rankings Reveal · Admin</summary>
    {draft.isPending ? <p>Loading verified changes…</p> : draft.isError ? <p>Preview unavailable. <button onClick={() => void draft.refetch()}>Retry</button></p> : data ? <>
      <p>{data.edition.event} · {broadcastMoves(data.edition).length} featured movements</p>
      <Link to={"/?rankings-preview=" + data.token}>Preview broadcast</Link>
      <ul>{broadcastMoves(data.edition).map(m => <li key={m.board + ":" + m.slug}>{fighterName(m.slug)} · {m.board === "skcs" ? "SKCS · " : ""}{m.previous ? "#" + m.previous.rank + " → " : "NEW · "}#{m.rank}</li>)}</ul>
      <button type="button" disabled={busy || draft.isFetching} onClick={() => void publish()}>{busy ? "Publishing…" : "Publish Rankings Reveal"}</button>
    </> : <p>No unpublished ranking movements.</p>}
    {message && <p role="status">{message}</p>}
  </details>;
}
