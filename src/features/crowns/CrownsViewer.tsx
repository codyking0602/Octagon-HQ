import { CrownsPreview } from "./CrownsDisplay";
import {useDerivatives, useFaceLinks} from "./crownsDelivery";
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type CSSProperties, type ReactNode } from "react";

import { crownsExperience, type CrownsExperience } from "./crownsExperience";
import { useArtworkReady, useReducedMotion, type useSpotlightHistory } from "./crownsSpotlight";
import { CrownsWordmark } from "./CrownsWordmark";
import { CrownsOriginalArtwork } from "./CrownsOriginalArtwork";
import type { CrownsCardShare } from "./crownsCardShare";

type Face = "front" | "back";
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
type Pose = { x: number; y: number; zoom: number; panX: number; panY: number; lightX: number; lightY: number };
type Point = { x: number; y: number };
const home = (face: Face): Pose => ({ x: 0, y: face === "front" ? 0 : 180, zoom: 1, panX: 0, panY: 0, lightX: 50, lightY: 50 });
const wrap = (angle: number) => ((angle + 180) % 360 + 360) % 360 - 180;
const visibleSide = (x: number, y: number): Face => Math.cos(x * Math.PI / 180) * Math.cos(y * Math.PI / 180) >= 0 ? "front" : "back";
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const midpoint = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const degreesPerPixel = 1.15 / 2;

export function CrownsViewer({
  title, face, frontSrc: legacyFront, backSrc: legacyBack, frontPath, backPath, orientation = "portrait", experience = crownsExperience(),
  collection, detail, parallel, history, editionChanged, signing, children, onFaceChange, onClose, shareCard,
}: {
  title: string;
  shareCard?: CrownsCardShare;
  face: Face;
  frontPath?: string;
  backPath?: string;
  frontSrc?: string;
  backSrc?: string;
  signing?: boolean;
  editionChanged?: boolean;
  orientation?: "portrait" | "landscape";
  experience?: CrownsExperience;
  collection?: string;
  detail?: string;
  parallel?: boolean;
  history?: ReturnType<typeof useSpotlightHistory>;
  children: ReactNode;
  onFaceChange: (face: Face) => void;
  onClose: () => void;
}) {
  const viewerLinks = useFaceLinks(frontPath,backPath,"viewer",useDerivatives);
  const frontSrc = useDerivatives ? viewerLinks.front : legacyFront;
  const backSrc = useDerivatives ? viewerLinks.back : legacyBack;
  const reduced = useReducedMotion();
  const { ready, frontRef, backRef: backImageRef } = useArtworkReady(frontSrc, backSrc, useDerivatives ? viewerLinks.pending : signing);
  const both = !!(ready?.front && ready.back);
  const available = !!(ready?.front || ready?.back);
  const close = () => { history?.dismissed(); onClose(); };
  const dialogRef = useRef<HTMLDialogElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);

  const [expanded, setExpanded] = useState(false);
  const [original, setOriginal] = useState(false);
  const originalLinks = useFaceLinks(face === "front" ? frontPath : undefined, face === "back" ? backPath : undefined, "original", original && useDerivatives);
  const originalTrigger = useRef<HTMLButtonElement>(null);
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
  const [reveal, setReveal] = useState(() => effects && !reduced && (history?.reveal ?? true));
  // The sweep belongs to the opening, independent of idle, pose and the
  // history cooldown for the 3D entrance. Pin it to the first decoded face.
  const [sweep, setSweep] = useState<"pending" | Face | null>(
    () => effects && !reduced && !editionChanged ? "pending" : null,
  );
  useLayoutEffect(() => {
    if (!sweep) return;
    if (!effects || reduced || original || pose.zoom > 1) setSweep(null);
    else if (sweep === "pending") {
      if (ready?.front || ready?.back) setSweep(ready.front ? "front" : "back");
    } else if (!ready?.[sweep]) setSweep(null);
  }, [sweep, ready, effects, reduced, original, pose.zoom]);
  const entering = reveal && both && !reduced;
  const stopEntrance = () => setReveal(false);
  useEffect(() => {
    if (reduced || (ready && !both)) stopEntrance();
    if (!entering) return;
    // Keep the controls usable even if animationend is suppressed by the browser.
    const timeout = setTimeout(stopEntrance, 2700);
    return () => clearTimeout(timeout);
  }, [entering, reduced, ready, both]);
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
    const side = visibleSide(next.x, next.y);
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
    if (!ready?.[next]) return;
    stopEntrance();
    stopSpin();
    clearSensor();
    const p = poseRef.current;
    const target = next === "front" ? 0 : 180;
    publish({ ...home(next), x: p.x - wrap(p.x), y: p.y + wrap(target - p.y) });
  };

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
  // Settle to the side reached by hand. Flick velocity may ease the return
  // but never carries a small inspection gesture through the edge of the card.
  const settle = (cancelled = false) => {
    const start = poseRef.current;
    const target = { ...home(lastFace.current), x: start.x - wrap(start.x * 2) / 2, y: start.y - wrap(start.y * 2) / 2 };
    const v = velocity.current;
    const since = performance.now();
    const recent = !cancelled && since - v.time < 120;
    const ease = (delta: number, speed: number, t: number) => {
      const impulse = recent ? clamp(speed * 34, -7, 7) : 0;
      const residual = (delta * (1 + t) + impulse * t) * Math.exp(-t);
      return clamp(residual, -89, 89);
    };
    if (reduced || cancelled) { publish(target); return; }
    setCoasting(true);
    const tick = (now: number) => {
      const t = Math.max(0, now - since) / 62;
      if (t >= 8) {
        publish(target);
        raf.current = 0;
        setCoasting(false);
        return;
      }
      publish({
        ...target,
        x: target.x + ease(start.x - target.x, v.x, t),
        y: target.y + ease(start.y - target.y, v.y, t),
        lightX: 50 + (start.lightX - 50) * Math.exp(-t),
        lightY: 50 + (start.lightY - 50) * Math.exp(-t),
      });
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  };
  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!expanded || (e.pointerType === "mouse" && e.button !== 0) || points.current.size >= 2 || points.current.has(e.pointerId)) return;
    stopEntrance();
    stopSpin();
    clearSensor();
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
    if (tap?.valid && points.current.size === 1) {
      if (Math.hypot(point.x - tap.x, point.y - tap.y) <= 8) return;
      tap.valid = false;
    }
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
    const rx = -dy * degreesPerPixel, ry = dx * degreesPerPixel;
    velocity.current = { x: rx / dt, y: ry / dt, time: now };
    const base = face === "front" ? 0 : 180;
    publish({ ...p, ...light,
      x: both ? p.x + rx : clamp(p.x + rx, -32, 32),
      y: both ? p.y + ry : base + clamp(p.y + ry - base, -32, 32),
    });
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
    if (poseRef.current.zoom === 1) settle(cancelled);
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
    return () => { mounted.current = false; cancelAnimationFrame(raf.current); };
  }, []);
  useEffect(() => {
    if (!motion || !expanded || original || reduced || dragging || coasting) { clearSensor(); return; }
    let baseline: { beta: number; gamma: number } | null = null;
    const update = (event: DeviceOrientationEvent) => {
      if (event.beta === null || event.gamma === null || points.current.size) return;
      if (!baseline) { baseline = { beta: event.beta, gamma: event.gamma }; return; }
      const smooth = (current: number, delta: number) =>
        current + .22 * (clamp(wrap(delta) * .325, -12, 12) - current);
      sensorRef.current = {
        x: smooth(sensorRef.current.x, event.beta - baseline.beta),
        y: smooth(sensorRef.current.y, event.gamma - baseline.gamma),
      };
      setSensor(sensorRef.current);
    };
    window.addEventListener("deviceorientation", update);
    return () => window.removeEventListener("deviceorientation", update);
  }, [motion, expanded, original, reduced, dragging, coasting]);
  useLayoutEffect(() => {
    if (!original && ready && available && !ready[face]) selectFace(ready.front ? "front" : "back");
  }, [original, ready, available, face]);
  useEffect(() => {
    if (reduced) {
      if (raf.current) { stopSpin(); publish(home(lastFace.current)); }
      ++motionRequest.current;
      setMotion(false);
      setMotionMessage("");
    }
  }, [reduced]);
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
  const cinematic = effects && !inspecting && !reduced && available;
  const faceOn = Math.abs(wrap(pose.x)) < 20 && Math.abs(wrap(pose.y - (face === "front" ? 0 : 180))) < 20;
  const idleDegrees = experience.tier === "one-of-one" ? 6 : parallel ? 5 : 4;
  const idle = cinematic && !active && !entering;
  const pointerLightX = motion && !dragging ? clamp(50 + sensor.y * 1.5, 0, 100) : pose.lightX;
  const pointerLightY = motion && !dragging ? clamp(50 - sensor.x * 1.5, 0, 100) : pose.lightY;
  const lightX = clamp(pointerLightX * .48 + (50 + tiltX * 46) * .52, 0, 100);
  const lightY = clamp(pointerLightY * .48 + (50 - tiltY * 46) * .52, 0, 100);
  const stageStyle = {
    "--crowns-shadow-x": `${-tiltX * 24}px`,
    "--crowns-shadow-y": `${tiltY * 12}px`,
    "--crowns-shadow-width": .62 + .38 * Math.abs(Math.cos(yaw)),
  } as CSSProperties;
  const style = {
    "--crowns-rotate-x": `${pose.x + sensor.x}deg`,
    "--crowns-rotate-y": `${pose.y + sensor.y}deg`,
    "--crowns-light-x": `${lightX}%`,
    "--crowns-light-y": `${lightY}%`,
    "--crowns-foil-angle": `${112 + tiltX * 18 - tiltY * 12}deg`,
    "--crowns-foil-strength": .14 + .40 * Math.max(Math.abs(tiltX), Math.abs(tiltY)),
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
      stopEntrance();
      backRef.current?.focus({ preventScroll: true });
    }
  }, [expanded]);

  const openOriginal = () => {
    stopEntrance(); stopSpin(); setSettingsOpen(false); setOriginal(true);
  };
  const returnOriginal = () => {
    setOriginal(false);
    requestAnimationFrame(() => originalTrigger.current?.focus({preventScroll:true}));
  };
  const back = () => {
    if (!expanded) return close();
    setExpanded(false);
    requestAnimationFrame(() => stageRef.current?.focus({preventScroll:true}));
  };
  const activate = () => {
    if (!available) return;
    if (expanded) toggleImmersive();
    else { stopEntrance(); setExpanded(true); }
  };
  const skip = () => {
    setSweep(null);
    stopEntrance();
    backRef.current?.focus({preventScroll:true});
  };
  const sides = <div className="crowns-full-artwork__sides" role="group" aria-label="Card side">
    {(["front", "back"] as const).map(side => <button key={side} type="button"
      aria-pressed={face === side} disabled={!ready?.[side]} onClick={() => selectFace(side)}>
      {side === "front" ? "Front" : "Back"}
    </button>)}
  </div>;
  const opening = entering || (!ready && reveal);
  return (
    <dialog ref={dialogRef} className={`crowns-viewer${expanded ? " crowns-viewer--expanded" : ""}${original ? " crowns-viewer--original" : ""}`}
      data-single={available && !both}
      data-phase={!ready ? "loading" : entering ? "revealing" : "ready"}
      data-finish={experience.tier === "one-of-one" ? "unique" : parallel ? "parallel" : "standard"}
      aria-label={original ? `${title} original artwork` : expanded ? `${title} full-screen artwork` : title}
      onCancel={e => { e.preventDefault(); if (original) returnOriginal(); else if (immersive) toggleImmersive(); else if (settingsOpen) {setSettingsOpen(false);settingsRef.current?.focus();} else back(); }}
      onClick={e => { if (e.target === e.currentTarget) { if (original) returnOriginal(); else back(); } }}>
      <div className="crowns-viewer__frame" hidden={original}>
        <header className="crowns-viewer__bar" hidden={expanded && immersive}>
          {expanded ? <button ref={backRef} type="button" onClick={back} aria-label="Back to card details">‹ Back</button>
            : <div className="crowns-spotlight-brand"><CrownsWordmark />Spotlight</div>}
          {expanded ? <strong>{title}</strong> : opening
            ? <button className="crowns-skip" type="button" onClick={skip}>Skip reveal</button>
            : <span/>}
          <button ref={expanded ? undefined : backRef} type="button" onClick={close}
            aria-label={expanded ? "Close viewer" : "Close card details"}>×</button>
        </header>
        <div className={expanded ? "crowns-full-artwork" : "crowns-viewer__scroll"}>
          <div className={`crowns-full-artwork__stage${!expanded ? " crowns-artwork-expand" : ""}${cinematic ? " crowns-stage--living" : " crowns-stage--plain"}${entering ? " crowns-stage--entering" : ""}${idle ? " crowns-stage--idle" : ""}`}
            ref={stageRef} style={stageStyle} data-orientation={orientation}
            data-experience={experience.theme} data-tier={experience.tier}
            role="button" tabIndex={available ? 0 : -1} aria-disabled={!available}
            aria-label={expanded ? (immersive ? "Show artwork controls" : "Hide artwork controls") : `View ${face} artwork full screen`}
            aria-pressed={expanded ? immersive : undefined}
            onKeyDown={e => {
              if (e.key === "Enter" || e.key === " ") { e.preventDefault(); activate(); }
              if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                e.preventDefault();
                selectFace(e.key === "ArrowLeft" ? "front" : "back");
              }
            }}
            onClick={e => { if (!expanded || e.detail === 0) activate(); }}
            onPointerDown={down} onPointerMove={move}
            onPointerUp={e => finish(e)} onPointerCancel={e => finish(e, true)}
            onLostPointerCapture={e => finish(e, true)}>
            <div className="crowns-stage__ambient" aria-hidden="true" />
            <div className="crowns-stage__signature" aria-hidden="true"><span/><span/><span/></div>
            <div className="crowns-stage__shadow" aria-hidden="true" />
            {!ready && <span className="crowns-preparing">Preparing artwork…</span>}
            <div className={`crowns-foil-card crowns-foil-card--${orientation}${active ? " crowns-foil-card--dragging" : ""}${entering ? " crowns-foil-card--entering" : ""}${idle ? " crowns-foil-card--idle" : ""}`} style={style}>
              {["left", "right", "top", "bottom"].map(edge => <span key={edge} className={`crowns-foil-card__edge crowns-foil-card__edge--${edge}`} aria-hidden="true" />)}
              {(["front", "back"] as const).map(side => {
                const image = side === "front" ? frontSrc : backSrc;
                return <div key={side} className={`crowns-foil-card__face crowns-foil-card__face--${side}`} aria-hidden={side !== face}>
                  {image && <CrownsPreview sourcePath={side === "front" ? frontPath : backPath} key={image} ref={side === "front" ? frontRef : backImageRef}
                    src={image} fetchPriority="high" alt={`${title} — ${side}`} draggable={false} hidden={!!ready && !ready[side]} />}
                  {ready?.[side] ? <>
                    {sweep === side && <span className="crowns-foil-card__sheen" aria-hidden="true" onAnimationEnd={() => setSweep(null)} />}
                    <span className="crowns-foil-card__hologram" aria-hidden="true" />
                    <span className="crowns-foil-card__reflection" aria-hidden="true" />
                    <span className="crowns-foil-card__glint" aria-hidden="true" />
                  </> : <div className="crowns-full-artwork__empty">Artwork unavailable</div>}
                </div>;
              })}
            </div>
          </div>
          {!expanded && <>
            <div className="crowns-spotlight-controls">
              {sides}
              <button type="button" onClick={activate} disabled={!available}>Inspect in 3D
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M9 4H4v5m11-5h5v5m0 6v5h-5M4 15v5h5"/></svg>
              </button>
              <button ref={originalTrigger} type="button" className="crowns-original-trigger" onClick={openOriginal} disabled={useDerivatives ? !(frontPath || backPath) : !available}>Share / QR</button>
            </div>
            <section className="crowns-spotlight-info" inert={opening}>
              <h2>{title}</h2>
              <div className="crowns-spotlight-meta">
                {(experience.tier === "one-of-one" || parallel) && <span className="crowns-finish-mark">{experience.tier === "one-of-one" ? "One of One" : "Parallel"}</span>}
                {collection && <p>{collection}</p>}
                {detail && <p>{detail}</p>}
                {ready && !both && <p role="status">{!available ? "Artwork unavailable" : ready.front ? "Back artwork unavailable" : "Front artwork unavailable"}</p>}
              </div>
              <div className="crowns-spotlight-actions" onAnimationEnd={e => {
                if (e.target === e.currentTarget && e.animationName === "crowns-detail-arrival") stopEntrance();
              }}>{children}</div>
            </section>
          </>}
          {expanded && <footer className="crowns-full-artwork__controls crowns-signature-controls" hidden={immersive}>
            <div className="crowns-signature-toolbar">
            {sides}
            <button ref={originalTrigger} type="button" className="crowns-signature-icon crowns-original-trigger" aria-label="Share or scan QR" title="Share / QR" disabled={useDerivatives ? !(frontPath || backPath) : !available} onClick={openOriginal}>
              <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M12 15V3m-4 4 4-4 4 4M5 11v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8"/></svg>
            </button>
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
              <button type="button" disabled={reduced} onClick={toggleMotion} aria-pressed={motion}>Motion {motion ? "on" : "off"}</button>
            </div>
            <div className="crowns-inspect-caption">
              <small>{inspecting ? "Drag to pan · Pinch to zoom out" : "Spin freely · Pinch to zoom"}</small>
              <button type="button" className="crowns-effects-toggle" aria-label="Artwork effects" aria-pressed={effects} onClick={toggleEffects}>Effects {effects ? "on" : "off"}</button>
            </div>
            {motionMessage && <small role="status">{motionMessage}</small>}
            </div>
            <small className="crowns-signature-hint">{inspecting ? "Pinch to fit · Drag to pan" : "Drag to spin · Tap to immerse"}</small>
          </footer>}
        </div>
      </div>
      {original && <CrownsOriginalArtwork title={title} shareCard={shareCard} face={face} frontSrc={useDerivatives ? originalLinks.front : ready?.front ? frontSrc : undefined} backSrc={useDerivatives ? originalLinks.back : ready?.back ? backSrc : undefined} availableFaces={useDerivatives ? {front:!!frontPath,back:!!backPath} : undefined} onFaceChange={useDerivatives ? onFaceChange : selectFace} onReturn={returnOriginal}/>}
    </dialog>
  );
}
