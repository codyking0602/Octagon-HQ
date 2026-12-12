import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

type Face = "front" | "back";
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const neutral = { x: 0, y: 0, lightX: 50, lightY: 50 };


export function CrownsViewer({ title, face, src, frontSrc, backSrc, orientation = "portrait", preview, children, onFaceChange, onClose }: {
  title: string;
  face: Face;
  src?: string;
  frontSrc?: string;
  backSrc?: string;
  orientation?: "portrait" | "landscape";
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
  const [rotation, setRotation] = useState(face === "front" ? 0 : 180);
  const [tilt, setTilt] = useState(neutral);
  const [dragging, setDragging] = useState(false);
  const lastFace = useRef(face);
  const selectFace = (next: Face, direction = 1) => {
    setTilt(neutral);
    if (next === face) return;
    lastFace.current = next;
    setRotation(value => value + direction * 180);
    onFaceChange(next);
  };
  const flip = () => selectFace(face === "front" ? "back" : "front");

  useLayoutEffect(() => {
    if (lastFace.current === face) return;
    lastFace.current = face;
    setRotation(face === "front" ? 0 : 180);
    setTilt(neutral);
  }, [face]);

  const cancelDrag = () => {
    swipe.current = null;
    setDragging(false);
    setTilt(neutral);
  };
  const style = {
    "--crowns-rotate-x": `${tilt.x}deg`,
    "--crowns-rotate-y": `${rotation + tilt.y}deg`,
    "--crowns-light-x": `${tilt.lightX}%`,
    "--crowns-light-y": `${tilt.lightY}%`,
  } as CSSProperties;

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
    setTilt(neutral);
    setDragging(false);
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
              if (!e.isPrimary || e.button !== 0) return;
              swipe.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
              setDragging(true);
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={e => {
              const start = swipe.current;
              const bounds = e.currentTarget.getBoundingClientRect();
              const lightX = clamp((e.clientX - bounds.left) / bounds.width * 100, 0, 100);
              const lightY = clamp((e.clientY - bounds.top) / bounds.height * 100, 0, 100);
              if (start?.id === e.pointerId) {
                setTilt({
                  x: clamp((start.y - e.clientY) * .22, -24, 24),
                  y: clamp((e.clientX - start.x) * .72, -82, 82),
                  lightX, lightY,
                });
              } else if (e.pointerType === "mouse" && !start) {
                setTilt({ x: (50 - lightY) * .24, y: (lightX - 50) * .36, lightX, lightY });
              }
            }}
            onPointerLeave={() => { if (!swipe.current) setTilt(neutral); }}
            onPointerCancel={cancelDrag}
            onLostPointerCapture={() => { if (swipe.current) cancelDrag(); }}
            onPointerUp={e => {
              const start = swipe.current;
              if (!start || start.id !== e.pointerId) return;
              swipe.current = null;
              setDragging(false);
              if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
              const dx = e.clientX - start.x;
              const dy = e.clientY - start.y;
              if (Math.abs(dx) >= 50 && Math.abs(dx) > Math.abs(dy) * 1.4) {
                selectFace(face === "front" ? "back" : "front", dx > 0 ? 1 : -1);
              } else setTilt(neutral);
            }}>
            <div className={`crowns-foil-card crowns-foil-card--${orientation}${dragging ? " crowns-foil-card--dragging" : ""}`} style={style}>
              {(["front", "back"] as const).map(side => {
                const image = (side === "front" ? frontSrc : backSrc) ?? (side === face ? src : undefined);
                return <div key={side} className={`crowns-foil-card__face crowns-foil-card__face--${side}`} aria-hidden={side !== face}>
                  {image ? <>
                    <img src={image} alt={`${title} — ${side}`} draggable={false} />
                    <span className="crowns-foil-card__sheen" aria-hidden="true" />
                    <span className="crowns-foil-card__reflection" aria-hidden="true" />
                  </> : <div className="crowns-full-artwork__empty">{side === "back" ? "Back artwork not uploaded" : "Front artwork not uploaded"}</div>}
                </div>;
              })}
            </div>
          </div>
          <footer className="crowns-full-artwork__controls">
            <div className="crowns-full-artwork__sides" aria-label="Card side">
              <button type="button" aria-pressed={face === "front"} onClick={() => selectFace("front")}>Front</button>
              <button type="button" aria-pressed={face === "back"} onClick={() => selectFace("back")}>Back</button>
            </div>
            <small>Drag to tilt · Swipe artwork to flip</small>
          </footer>
        </div>}
      </div>
    </dialog>
  );
}
