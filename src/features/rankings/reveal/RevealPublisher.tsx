import { useId, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useIdentity } from "../../identity/IdentityProvider";
import { getSupabaseClient } from "../../../lib/supabase";
import { broadcastMoves } from "./history";
import { fighterName } from "./portraits";
import { useRevealDraft } from "./repository";
import "./reveal.css";
export function RevealPublisher({ children }: { children?: ReactNode }) {
  const { profile } = useIdentity();
  const owner = profile?.canControlPicks === true;
  const draft = useRevealDraft(owner, profile?.id);
  const cache = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [open, setOpen] = useState(false);
  const panelId = useId();
  if (!owner) return <>{children}</>;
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
  return <div className="ranking-reveal-tools">
    {children}
    <button type="button" className="reveal-admin-trigger" aria-label="Rankings Reveal admin"
      title="Rankings Reveal admin" aria-expanded={open} aria-controls={panelId}
      onClick={() => setOpen(value => !value)}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M10 2h4l.6 2.4 2 .9 2.2-1.3 2.8 2.8-1.3 2.2.9 2L24 12l-2.8 1-.9 2 1.3 2.2-2.8 2.8-2.2-1.3-2 .9L14 22h-4l-.6-2.4-2-.9-2.2 1.3-2.8-2.8 1.3-2.2-.9-2L0 12l2.8-1 .9-2-1.3-2.2 2.8-2.8 2.2 1.3 2-.9L10 2Z" transform="translate(1.5 1.5) scale(.875)" />
        <circle cx="12" cy="12" r="3" />
      </svg>
    </button>
    <section id={panelId} hidden={!open} className="surface-card reveal-publisher" aria-label="Rankings Reveal admin panel">
    <strong>Rankings Reveal · Admin</strong>
    {draft.isPending ? <p>Loading verified changes…</p> : draft.isError ? <p>Preview unavailable. <button onClick={() => void draft.refetch()}>Retry</button></p> : data ? <>
      <p>{data.edition.event} · {broadcastMoves(data.edition).length} featured movements</p>
      <Link to={"/?rankings-preview=" + data.token}>Preview broadcast</Link>
      <ul>{broadcastMoves(data.edition).map(m => <li key={m.board + ":" + m.slug}>{fighterName(m.slug)} · {m.board === "skcs" ? "SKCS · " : ""}{m.previous ? "#" + m.previous.rank + " → " : "NEW · "}#{m.rank}</li>)}</ul>
      <button type="button" disabled={busy || draft.isFetching} onClick={() => void publish()}>{busy ? "Publishing…" : "Publish Rankings Reveal"}</button>
    </> : <p>No unpublished ranking movements.</p>}
    {message && <p role="status">{message}</p>}
    </section>
  </div>;
}
