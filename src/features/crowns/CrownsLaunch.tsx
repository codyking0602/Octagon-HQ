import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { getSupabaseClient } from "../../lib/supabase";
import { CrownsWordmark } from "./CrownsWordmark";

const ANNOUNCED = "crowns-launch-2026";
const VISITED = "crowns-visited-2026";
type LaunchState = { profileId: string; announced: boolean; visited: boolean };
type Receipt = { eligible?: boolean; pending?: boolean; acknowledged?: boolean };

export function crownsLaunchVisibility(state: LaunchState | null, profileId: string | null, pathname: string) {
  const eligible = Boolean(profileId && state?.profileId === profileId && !state.visited);
  const inCrowns = pathname === "/crowns" || pathname.startsWith("/crowns/");
  return {
    showDialog: eligible && !state?.announced && pathname === "/",
    showArrow: eligible && Boolean(state?.announced) && !inCrowns,
  };
}

export function useCrownsLaunch(profileId: string | null, pathname: string) {
  const [state, setState] = useState<LaunchState | null>(null);
  const [retry, setRetry] = useState(0);
  const inCrowns = pathname === "/crowns" || pathname.startsWith("/crowns/");
  useEffect(() => {
    const client = getSupabaseClient();
    if (!profileId || !client) { setState(null); return; }
    let active = true;
    void Promise.all([ANNOUNCED, VISITED].map(p_notice_key => client.rpc("get_my_app_notice_state", { p_notice_key })))
      .then(([announcement, visit]) => {
        if (!active || announcement.error || visit.error) return;
        const a = announcement.data as Receipt | null;
        const v = visit.data as Receipt | null;
        if (!a?.eligible || !v?.eligible) { setState(null); return; }
        setState({ profileId, announced: !a.pending, visited: !v.pending });
      }).catch(() => { /* do not show an unverified launch notice */ });
    return () => { active = false; };
  }, [profileId, retry]);

  async function acknowledge(keys: string[]) {
    const client = getSupabaseClient();
    if (!client || !profileId) return false;
    try {
      const results = await Promise.all(keys.map(p_notice_key => client.rpc("acknowledge_my_app_notice", { p_notice_key })));
      if (results.some(r => r.error || !(r.data as Receipt | null)?.acknowledged)) return false;
      setState(previous => previous?.profileId === profileId ? {
        ...previous,
        announced: previous.announced || keys.includes(ANNOUNCED),
        visited: previous.visited || keys.includes(VISITED),
      } : previous);
      return true;
    } catch { return false; }
  }

  useEffect(() => {
    if (!inCrowns || !profileId || state?.profileId !== profileId || state.visited) return;
    void acknowledge([ANNOUNCED, VISITED]).then(ok => {
      if (!ok) {
        // A subsequent navigation or app reload can retry the persisted visit.
      }
    });
  }, [inCrowns, profileId, state?.profileId, state?.visited]);

  return {
    ...crownsLaunchVisibility(state, profileId, pathname),
    dismiss: () => acknowledge([ANNOUNCED]),
    visit: async () => {
      const ok = await acknowledge([ANNOUNCED, VISITED]);
      if (!ok) setRetry(n => n + 1);
      return ok;
    },
  };
}

export function CrownsLaunchDialog({ dismiss, visit }: {
  dismiss: () => Promise<boolean>; visit: () => Promise<boolean>;
}) {
  const navigate = useNavigate();
  const ref = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => { if (dialog?.open) dialog.close(); };
  }, []);
  async function complete(discover: boolean) {
    if (busy) return;
    setBusy(true);
    setError(false);
    const ok = await (discover ? visit() : dismiss());
    if (!ok) { setError(true); setBusy(false); return; }
    if (discover) navigate("/crowns");
    setBusy(false);
  }
  return createPortal(
    <dialog ref={ref} className="crowns-launch-dialog" aria-labelledby="crowns-launch-title"
      onCancel={event => { event.preventDefault(); void complete(false); }}>
      <div className="crowns-launch-brand"><CrownsWordmark /><small>CARD COMPANY</small></div>
      <h2 id="crowns-launch-title">CROWNS Card Company has arrived at HQ.</h2>
      <button type="button" className="crowns-launch-primary" disabled={busy} onClick={() => void complete(true)}>Discover CROWNS</button>
      <button type="button" className="crowns-launch-later" disabled={busy} onClick={() => void complete(false)}>Maybe later</button>
      {error && <p role="alert">Could not save your choice. Please try again.</p>}
    </dialog>, document.body);
}
