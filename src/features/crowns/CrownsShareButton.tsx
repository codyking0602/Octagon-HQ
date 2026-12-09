import {useState} from "react";
import {shareAppLink} from "../../app/nativeShare";

export function CrownsShareButton() {
  const [feedback,setFeedback] = useState("");
  const [busy,setBusy] = useState(false);
  async function share() {
    if (busy) return;
    setBusy(true); setFeedback("");
    try {
      const outcome = await shareAppLink({url:"/crowns",title:"CROWNS has arrived to The HQ."});
      if (outcome === "copied") setFeedback("Link copied.");
      else if (outcome === "unavailable") setFeedback("Share unavailable. Copy the CROWNS link below.");
    } finally {setBusy(false);}
  }
  return <div className="crowns-share-control">
    <button type="button" className="crowns-share-button" aria-label="Share CROWNS" title="Share CROWNS" disabled={busy} onClick={()=>void share()}>
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 15V3m-4 4 4-4 4 4M5 11v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8"/></svg>
      <span>Share</span>
    </button>
    {feedback && <span className="crowns-share-feedback" role="status">{feedback}{feedback.startsWith("Share unavailable") && <a href="/crowns">CROWNS link</a>}</span>}
  </div>;
}
