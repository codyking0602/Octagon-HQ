import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

type Face = "front" | "back";

export function CrownsViewer({ title, face, src, preview, children, onFaceChange, onClose }: {
  title: string;
  face: Face;
  src?: string;
  preview: ReactNode;
  children: ReactNode;
  onFaceChange: (face: Face) => void;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const previewRef = useRef<HTMLButtonElement>(null);
  const [expanded, setExpanded] = useState(false);
  const swipe = useRef<{ id: number; x: number; y: number } | null>(null);
  const flip = () => onFaceChange(face === "front" ? "back" : "front");

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    // Keep the underlying page stationary without changing its viewport scale.
    root.style.overflow = "hidden";
    dialog.showModal();
    backRef.current?.focus({ preventScroll: true });
    return () => {
      if (dialog.open) dialog.close();
      root.style.overflow = previousOverflow;
      if (opener?.isConnected && !opener.matches("input,textarea,select,[contenteditable]")) {
        opener.focus({ preventScroll: true });
      }
    };
  }, []);

  useLayoutEffect(() => {
    swipe.current = null;
    if (expanded) backRef.current?.focus({ preventScroll: true });
  }, [expanded]);

  const back = () => {
    if (expanded) {
      setExpanded(false);
      // The artwork button is still mounted, so restore focus without scrolling.
      requestAnimationFrame(() => previewRef.current?.focus({ preventScroll: true }));
    } else onClose();
  };

  return (
    <dialog ref={dialogRef} className={`crowns-viewer${expanded ? " crowns-viewer--expanded" : ""}`}
      aria-label={expanded ? `${title} full-screen artwork` : title}
      onCancel={e => { e.preventDefault(); back(); }}
      onClick={e => { if (e.target === e.currentTarget) back(); }}>
      <div className="crowns-viewer__frame">
        <header className="crowns-viewer__bar">
          <button ref={backRef} type="button" onClick={back} aria-label={expanded ? "Back to card details" : "Close card details"}>‹ Back</button>
          <strong>{title}</strong>
          <button type="button" onClick={onClose} aria-label="Close viewer">×</button>
        </header>
        <div className="crowns-viewer__scroll" hidden={expanded}>
          <div className="crowns-modal__image">
            <button ref={previewRef} type="button" className="crowns-artwork-expand"
              aria-label={`View ${face} artwork full screen`} disabled={!src}
              onClick={() => setExpanded(true)}>
              {preview}
              {src && <span className="crowns-artwork-expand__hint" aria-hidden="true">⛶ VIEW FULL SCREEN</span>}
            </button>
            <div className="crowns-flip">
              <button type="button" onClick={flip}>↻ SHOW {face === "front" ? "BACK" : "FRONT"}</button>
            </div>
          </div>
          {children}
        </div>
        {expanded && <div className="crowns-full-artwork">
          <div className="crowns-full-artwork__stage"
            onPointerDown={e => {
              if (!e.isPrimary || e.pointerType === "mouse") return;
              swipe.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerCancel={() => { swipe.current = null; }}
            onPointerUp={e => {
              const start = swipe.current;
              swipe.current = null;
              if (!start || start.id !== e.pointerId) return;
              if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
              const dx = e.clientX - start.x;
              const dy = e.clientY - start.y;
              if (Math.abs(dx) >= 50 && Math.abs(dx) > Math.abs(dy) * 1.4) flip();
            }}>
            {src ? <img src={src} alt={`${title} — ${face}`} draggable={false} /> :
              <div className="crowns-full-artwork__empty">{face === "back" ? "Back artwork not uploaded" : "Front artwork not uploaded"}</div>}
          </div>
          <footer className="crowns-full-artwork__controls">
            <div className="crowns-full-artwork__sides" aria-label="Card side">
              <button type="button" aria-pressed={face === "front"} onClick={() => onFaceChange("front")}>Front</button>
              <button type="button" aria-pressed={face === "back"} onClick={() => onFaceChange("back")}>Back</button>
            </div>
            <small>Swipe artwork to flip</small>
          </footer>
        </div>}
      </div>
    </dialog>
  );
}
