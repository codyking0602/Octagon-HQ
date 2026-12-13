import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type CSSProperties, type ReactNode } from "react";

import { crownsExperience, type CrownsExperience } from "./crownsExperience";

type Face = "front" | "back";
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
type Pose = { x: number; y: number; zoom: number; panX: number; panY: number; lightX: number; lightY: number };
type Point = { x: number; y: number };
const home = (face: Face): Pose => ({ x: 0, y: face === "front" ? 0 : 180, zoom: 1, panX: 0, panY: 0, lightX: 50, lightY: 50 });
const wrap = (angle: number) => ((angle + 180) % 360 + 360) % 360 - 180;
const visibleSide = (x: number, y: number): Face => Math.cos(x * Math.PI / 180) * Math.cos(y * Math.PI / 180) >= 0 ? "front" : "back";
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const midpoint = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;


export function CrownsViewer({ title, face, src, frontSrc, backSrc, orientation = "portrait", experience = crownsExperience(), preview, children, onFaceChange, onClose }: {
  title: string;
  face: Face;
  src?: string;
  frontSrc?: string;
  backSrc?: string;
  orientation?: "portrait" | "landscape";
  experience?: CrownsExperience;
  preview: ReactNode;
  children: ReactNode;
  onFaceChange: (face: Face) => void;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const previewRef = useRef<HTMLButtonElement>(null);
  const [expanded, setExpanded] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const settingsRef = useRef<HTMLButtonElement>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [immersive, setImmersive] = useState(false);
  const tapCandidate = useRef<{ id: number; x: number; y: number; valid: boolean } | null>(null);
  const toggleImmersive = () => {
    setSettingsOpen(false);
    setImmersive(value => !value);
    requestAnimationFrame(() => stageRef.current?.focus({preventScroll:true}));
  };
  const points = useRef(new Map<number, Point>());
  const pinch = useRef<{ distance: number; center: Point; pose: Pose } | null>(null);
  const velocity = useRef({ x: 0, y: 0, time: 0 });
  const raf = useRef(0);
  const poseRef = useRef(home(face));
  const lastFace = useRef(face);
  const notify = useRef(onFaceChange);
  notify.current = onFaceChange;
  const [pose, setPose] = useState(poseRef.current);
  const [dragging, setDragging] = useState(false);
  const [coasting, setCoasting] = useState(false);
  const [effects, setEffects] = useState(() => {
    try { return window.localStorage.getItem("crowns-artwork-effects") !== "off"; }
    catch { return true; }
  });
  const [entering, setEntering] = useState(false);
  const entranceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopEntrance = () => {
    if (entranceTimer.current !== null) clearTimeout(entranceTimer.current);
    entranceTimer.current = null;
    setEntering(false);
  };
  const toggleEffects = () => {
    stopEntrance();
    const next = !effects;
    setEffects(next);
    try { window.localStorage.setItem("crowns-artwork-effects", next ? "on" : "off"); }
    catch { /* Inspection remains available when storage is restricted. */ }
  };
  const [motion, setMotion] = useState(false);
  const [motionMessage, setMotionMessage] = useState("");
  const [sensor, setSensor] = useState({ x: 0, y: 0 });
  const sensorRef = useRef(sensor);
  const mounted = useRef(true);
  const motionRequest = useRef(0);
  const stopSpin = () => {
    cancelAnimationFrame(raf.current);
    raf.current = 0;
    setCoasting(false);
  };
  const publish = (next: Pose) => {
    poseRef.current = next;
    setPose(next);
    const side = visibleSide(next.x + sensorRef.current.x, next.y + sensorRef.current.y);
    if (side !== lastFace.current) {
      lastFace.current = side;
      notify.current(side);
    }
  };
  const clearSensor = () => {
    sensorRef.current = { x: 0, y: 0 };
    setSensor(sensorRef.current);
  };
  const selectFace = (next: Face) => {
    stopEntrance();
    stopSpin();
    clearSensor();
    const p = poseRef.current;
    const target = next === "front" ? 0 : 180;
    publish({ ...home(next), x: p.x - wrap(p.x), y: p.y + wrap(target - p.y) });
  };
  const flip = () => selectFace(face === "front" ? "back" : "front");
  const reset = () => selectFace(lastFace.current);
  const pan = (p: Pose, x: number, y: number) => {
    const stage = stageRef.current;
    const card = stage?.querySelector<HTMLElement>(".crowns-foil-card");
    const limitX = Math.max(0, ((card?.offsetWidth ?? 0) * p.zoom - (stage?.clientWidth ?? 0)) / 2 + 18);
    const limitY = Math.max(0, ((card?.offsetHeight ?? 0) * p.zoom - (stage?.clientHeight ?? 0)) / 2 + 18);
    return { ...p, panX: p.zoom === 1 ? 0 : clamp(x, -limitX, limitX), panY: p.zoom === 1 ? 0 : clamp(y, -limitY, limitY) };
  };
  const beginPinch = () => {
    const [a, b] = points.current.values();
    pinch.current = { distance: Math.max(1, distance(a, b)), center: midpoint(a, b), pose: poseRef.current };
  };
  const startSpin = () => {
    const v = velocity.current;
    if (reducedMotion() || performance.now() - v.time > 150 || Math.hypot(v.x, v.y) < .04) return;
    setCoasting(true);
    let vx = clamp(v.x, -.65, .65), vy = clamp(v.y, -.65, .65);
    let last = performance.now();
    const tick = (now: number) => {
      const dt = clamp(now - last, 0, 32);
      last = now;
      const p = poseRef.current;
      publish({ ...p, x: p.x + vx * dt, y: p.y + vy * dt });
      const decay = Math.exp(-dt / 180);
      vx *= decay; vy *= decay;
      if (Math.hypot(vx, vy) > .012) raf.current = requestAnimationFrame(tick);
      else { raf.current = 0; setCoasting(false); }
    };
    raf.current = requestAnimationFrame(tick);
  };
  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.pointerType === "mouse" && e.button !== 0) || points.current.size >= 2 || points.current.has(e.pointerId)) return;
    stopEntrance();
    stopSpin();
    if (points.current.size === 0) tapCandidate.current = {id:e.pointerId,x:e.clientX,y:e.clientY,valid:true};
    else if (tapCandidate.current) tapCandidate.current.valid = false;
    points.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    e.currentTarget.setPointerCapture(e.pointerId);
    velocity.current = { x: 0, y: 0, time: performance.now() };
    setDragging(true);
    if (points.current.size === 2) beginPinch();
  };
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    const old = points.current.get(e.pointerId);
    if (!old) return;
    const point = { x: e.clientX, y: e.clientY };
    const tap = tapCandidate.current;
    if (tap && Math.hypot(point.x - tap.x, point.y - tap.y) > 8) tap.valid = false;
    points.current.set(e.pointerId, point);
    const bounds = e.currentTarget.getBoundingClientRect();
    const light = { lightX: clamp((point.x - bounds.left) / bounds.width * 100, 0, 100), lightY: clamp((point.y - bounds.top) / bounds.height * 100, 0, 100) };
    if (pinch.current && points.current.size === 2) {
      const [a, b] = points.current.values();
      const base = pinch.current, center = midpoint(a, b);
      const rawZoom = clamp(base.pose.zoom * distance(a, b) / base.distance, 1, 3.5);
      const zoom = rawZoom < 1.025 ? 1 : rawZoom;
      publish(pan({ ...base.pose, ...light, zoom }, base.pose.panX + center.x - base.center.x, base.pose.panY + center.y - base.center.y));
      return;
    }
    const dx = point.x - old.x, dy = point.y - old.y, p = poseRef.current;
    if (p.zoom > 1) {
      publish(pan({ ...p, ...light }, p.panX + dx, p.panY + dy));
      return;
    }
    const now = performance.now(), dt = Math.max(8, now - velocity.current.time);
    const rx = -dy * 1.15, ry = dx * 1.15;
    velocity.current = { x: rx / dt, y: ry / dt, time: now };
    publish({ ...p, ...light, x: p.x + rx, y: p.y + ry });
  };
  const finish = (e: ReactPointerEvent<HTMLDivElement>, cancelled = false) => {
    if (!points.current.delete(e.pointerId)) return;
    const tap = tapCandidate.current;
    if (cancelled && tap) tap.valid = false;
    const wasPinching = pinch.current !== null;
    pinch.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    if (points.current.size) { velocity.current = { x: 0, y: 0, time: performance.now() }; return; }
    setDragging(false);
    tapCandidate.current = null;
    if (!cancelled && !wasPinching && tap?.valid && tap.id === e.pointerId && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) <= 8) {
      toggleImmersive();
      return;
    }
    if (!cancelled && !wasPinching && poseRef.current.zoom === 1) startSpin();
  };
  const zoomBy = (delta: number) => {
    stopEntrance();
    stopSpin();
    const p = poseRef.current;
    publish(pan({ ...p, zoom: clamp(p.zoom + delta, 1, 3.5) }, p.panX, p.panY));
  };
  const toggleMotion = async () => {
    stopEntrance();
    const request = ++motionRequest.current;
    if (motion) { clearSensor(); publish(poseRef.current); setMotion(false); setMotionMessage(""); return; }
    if (typeof DeviceOrientationEvent === "undefined") { setMotionMessage("Motion control is not supported on this device."); return; }
    try {
      const api = DeviceOrientationEvent as typeof DeviceOrientationEvent & { requestPermission?: () => Promise<string> };
      const permission = api.requestPermission ? await api.requestPermission() : "granted";
      if (!mounted.current || request !== motionRequest.current) return;
      if (permission !== "granted") { setMotionMessage("Motion permission was declined. Touch controls still work."); return; }
      setMotionMessage("Tilt your device to inspect the card.");
      setMotion(true);
    } catch { if (mounted.current && request === motionRequest.current) setMotionMessage("Motion control is unavailable. Touch controls still work."); }
  };
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; cancelAnimationFrame(raf.current); if (entranceTimer.current !== null) clearTimeout(entranceTimer.current); };
  }, []);
  useEffect(() => {
    if (!motion || !expanded) { clearSensor(); return; }
    let baseline: { beta: number; gamma: number } | null = null;
    const update = (event: DeviceOrientationEvent) => {
      if (event.beta === null || event.gamma === null || points.current.size) return;
      if (!baseline) { baseline = { beta: event.beta, gamma: event.gamma }; return; }
      const next = { x: clamp(wrap(event.beta - baseline.beta) * .65, -24, 24), y: clamp(wrap(event.gamma - baseline.gamma) * .65, -24, 24) };
      sensorRef.current = next;
      setSensor(next);
      const p = poseRef.current;
      const side = visibleSide(p.x + next.x, p.y + next.y);
      if (side !== lastFace.current) { lastFace.current = side; notify.current(side); }
    };
    window.addEventListener("deviceorientation", update);
    return () => window.removeEventListener("deviceorientation", update);
  }, [motion, expanded]);
  useLayoutEffect(() => {
    if (lastFace.current === face) return;
    lastFace.current = face;
    stopSpin();
    poseRef.current = home(face);
    setPose(poseRef.current);
  }, [face]);
  // Reflections are a separate optical layer. Their angle follows the physical pose,
  // even after release while the card is coasting. Nothing filters the original image.
  const pitch = (pose.x + sensor.x) * Math.PI / 180;
  const yaw = (pose.y + sensor.y) * Math.PI / 180;
  const tiltX = Math.sin(yaw), tiltY = Math.sin(pitch);
  const inspecting = pose.zoom > 1;
  const active = dragging || coasting || motion;
  const cinematic = effects && !inspecting;
  const faceOn = Math.abs(wrap(pose.x)) < 20 && Math.abs(wrap(pose.y - (face === "front" ? 0 : 180))) < 20;
  const idleDegrees = experience.tier === "one-of-one" ? 18 : experience.tier === "ultra" ? 16 : 13;
  const idle = cinematic && !active && !entering;
  const pointerLightX = motion && !dragging ? clamp(50 + sensor.y * 1.5, 0, 100) : pose.lightX;
  const pointerLightY = motion && !dragging ? clamp(50 - sensor.x * 1.5, 0, 100) : pose.lightY;
  const lightX = clamp(pointerLightX * .48 + (50 + tiltX * 46) * .52, 0, 100);
  const lightY = clamp(pointerLightY * .48 + (50 - tiltY * 46) * .52, 0, 100);
  const stageStyle = {
    "--crowns-stage-light-x": `${lightX}%`,
    "--crowns-stage-light-y": `${lightY}%`,
    "--crowns-shadow-x": `${-tiltX * 24}px`,
    "--crowns-shadow-y": `${tiltY * 12}px`,
    "--crowns-shadow-width": .62 + .38 * Math.abs(Math.cos(yaw)),
  } as CSSProperties;
  const style = {
    "--crowns-rotate-x": `${pose.x + sensor.x}deg`,
    "--crowns-rotate-y": `${pose.y + sensor.y}deg`,
    "--crowns-light-x": `${lightX}%`,
    "--crowns-light-y": `${lightY}%`,
    "--crowns-foil-angle": `${112 + tiltX * 34 - tiltY * 23}deg`,
    "--crowns-foil-strength": .22 + .38 * Math.max(Math.abs(tiltX), Math.abs(tiltY)),
    "--crowns-idle-angle": faceOn ? `${idleDegrees}deg` : "0deg",
    "--crowns-idle-angle-reverse": faceOn ? `-${idleDegrees}deg` : "0deg",
    "--crowns-zoom": pose.zoom,
    "--crowns-pan-x": `${pose.panX}px`,
    "--crowns-pan-y": `${pose.panY}px`,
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
    stopEntrance();
    points.current.clear();
    tapCandidate.current = null;
    setImmersive(false);
    setSettingsOpen(false);
    pinch.current = null;
    stopSpin();
    clearSensor();
    setDragging(false);
    if (!expanded) { ++motionRequest.current; setMotion(false); setMotionMessage(""); }
    poseRef.current = home(lastFace.current);
    setPose(poseRef.current);
    if (expanded) {
      backRef.current?.focus({ preventScroll: true });
      if (effects && !reducedMotion()) {
        setEntering(true);
        entranceTimer.current = setTimeout(() => { entranceTimer.current = null; setEntering(false); }, 800);
      }
    }
    return () => { if (entranceTimer.current !== null) clearTimeout(entranceTimer.current); entranceTimer.current = null; };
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
      onCancel={e => { e.preventDefault(); if (immersive) toggleImmersive(); else if (settingsOpen) {setSettingsOpen(false);settingsRef.current?.focus();} else back(); }}
      onClick={e => { if (e.target === e.currentTarget) back(); }}>
      <div className="crowns-viewer__frame">
        <header className="crowns-viewer__bar" hidden={expanded && immersive}>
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
          <div ref={stageRef} className={`crowns-full-artwork__stage${cinematic ? " crowns-stage--living" : " crowns-stage--plain"}${entering && cinematic ? " crowns-stage--entering" : ""}${idle ? " crowns-stage--idle" : ""}`} style={stageStyle}
            data-experience={experience.theme} data-tier={experience.tier}
            role="button" tabIndex={0} aria-label={immersive ? "Show artwork controls" : "Hide artwork controls"} aria-pressed={immersive}
            onKeyDown={e => {if(e.key==="Enter" || e.key===" "){e.preventDefault();toggleImmersive();}}}
            onPointerDown={down} onPointerMove={move}
            onPointerUp={e => finish(e)} onPointerCancel={e => finish(e, true)}
            onLostPointerCapture={e => finish(e, true)}>
            <div className="crowns-stage__ambient" aria-hidden="true" />
            <div className="crowns-stage__signature" aria-hidden="true"><span/><span/><span/></div>
            <div className="crowns-stage__shadow" aria-hidden="true" />
            <div className="crowns-stage__reveal" aria-hidden="true" />
            <div className={`crowns-foil-card crowns-foil-card--${orientation}${active ? " crowns-foil-card--dragging" : ""}${entering && cinematic ? " crowns-foil-card--entering" : ""}${idle ? " crowns-foil-card--idle" : ""}`} style={style}>
              {["left", "right", "top", "bottom"].map(edge => <span key={edge} className={`crowns-foil-card__edge crowns-foil-card__edge--${edge}`} aria-hidden="true" />)}
              {(["front", "back"] as const).map(side => {
                const image = (side === "front" ? frontSrc : backSrc) ?? (side === face ? src : undefined);
                return <div key={side} className={`crowns-foil-card__face crowns-foil-card__face--${side}`} aria-hidden={side !== face}>
                  {image ? <>
                    <img src={image} alt={`${title} — ${side}`} draggable={false} />
                    <span className="crowns-foil-card__sheen" aria-hidden="true" />
                    <span className="crowns-foil-card__hologram" aria-hidden="true" />
                    <span className="crowns-foil-card__reflection" aria-hidden="true" />
                    <span className="crowns-foil-card__glint" aria-hidden="true" />
                  </> : <div className="crowns-full-artwork__empty">{side === "back" ? "Back artwork not uploaded" : "Front artwork not uploaded"}</div>}
                </div>;
              })}
            </div>
          </div>
          <footer className="crowns-full-artwork__controls crowns-signature-controls" hidden={immersive}>
            <div className="crowns-signature-toolbar">
            <div className="crowns-full-artwork__sides" aria-label="Card side">
              <button type="button" aria-pressed={face === "front"} onClick={() => selectFace("front")}>Front</button>
              <button type="button" aria-pressed={face === "back"} onClick={() => selectFace("back")}>Back</button>
            </div>
            <button ref={settingsRef} type="button" className="crowns-signature-icon" aria-label="Artwork settings" aria-expanded={settingsOpen} aria-controls="crowns-artwork-settings" onClick={()=>setSettingsOpen(value=>!value)}>
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/><circle cx="8" cy="6" r="2" fill="#17191d"/><circle cx="15" cy="12" r="2" fill="#17191d"/><circle cx="10" cy="18" r="2" fill="#17191d"/></svg>
            </button>
            <button type="button" className="crowns-signature-icon" aria-label="Enter immersive view" onClick={toggleImmersive}>
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M9 4H4v5m11-5h5v5m0 6v5h-5M4 15v5h5"/></svg>
            </button>
            </div>
            <div id="crowns-artwork-settings" className="crowns-signature-settings" hidden={!settingsOpen}>
            <div className="crowns-inspect-tools" aria-label="Artwork inspection controls">
              <button type="button" onClick={() => zoomBy(-.5)} disabled={pose.zoom <= 1} aria-label="Zoom out">−</button>
              <button type="button" onClick={reset} aria-label="Reset card view">Reset · {pose.zoom.toFixed(1)}×</button>
              <button type="button" onClick={() => zoomBy(.5)} disabled={pose.zoom >= 3.5} aria-label="Zoom in">+</button>
              <button type="button" onClick={toggleMotion} aria-pressed={motion}>Motion {motion ? "on" : "off"}</button>
            </div>
            <div className="crowns-inspect-caption">
              <small>{inspecting ? "Drag to pan · Pinch to zoom out" : "Spin freely · Pinch to zoom"}</small>
              <button type="button" className="crowns-effects-toggle" aria-label="Artwork effects" aria-pressed={effects} onClick={toggleEffects}>Effects {effects ? "on" : "off"}</button>
            </div>
            {motionMessage && <small role="status">{motionMessage}</small>}
            </div>
            <small className="crowns-signature-hint">{inspecting ? "Pinch to fit · Drag to pan" : "Drag to spin · Tap to immerse"}</small>
          </footer>
        </div>}
      </div>
    </dialog>
  );
}
