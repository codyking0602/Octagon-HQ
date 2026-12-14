import { useEffect, useRef, useState } from "react";
import type { SyntheticEvent } from "react";

export const CASE_OPEN_MS = 1550;
export const DISPLAY_LIFT_MS = 650;
export const DISPLAY_LID_MS = 1300;
export const ARTWORK_STAGGER_MS = 180;

const reducedMotion = () => !!window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

// An image stays invisible from its first paint until its actual pixels are
// decoded. Cached loads use the same path, and stale requests cannot reveal
// a replacement image or consume its one-time entrance.
export function useDecodedEntrance(source: string | null | undefined, key: string, seen?: Set<string>) {
  const imageRef = useRef<HTMLImageElement>(null);
  const pending = useRef<{image: HTMLImageElement; source: string} | null>(null);
  const [result, setResult] = useState<{source: string; key: string; animate: boolean} | null>(null);
  const complete = (image: HTMLImageElement) => {
    if (!source || imageRef.current !== image || image.getAttribute("src") !== source) return;
    if (pending.current?.image === image && pending.current.source === source) return;
    const request = {image, source};
    pending.current = request;
    const reveal = () => {
      if (pending.current !== request || imageRef.current !== image || image.getAttribute("src") !== source) return;
      const animate = !!seen && !seen.has(key) && !reducedMotion();
      seen?.add(key);
      setResult({source, key, animate});
    };
    if (typeof image.decode === "function") {
      void image.decode().then(reveal, () => {
        // A browser may reject decode even for a drawable, loaded image.
        if (image.complete && image.naturalWidth > 0) reveal();
      });
    } else reveal();
  };
  useEffect(() => {
    const image = imageRef.current;
    if (image?.complete && image.naturalWidth > 0) complete(image);
    return () => {pending.current = null;};
  }, [source, key]);
  const ready = !!source && result?.source === source && result.key === key;
  return {imageRef, ready, animate: ready && !!result?.animate,
    onLoad: (event: SyntheticEvent<HTMLImageElement>) => complete(event.currentTarget),
    reset: () => {pending.current = null;setResult(null);}};
}

// Shared removable-lid choreography. The original viewer is still the single
// owner of the cinematic reveal. Motion never blocks opening an unloaded card
// or a card on a reduced-motion / unsupported device.
export function useCaseOpening(identity: string) {
  const running = useRef<{animations: Animation[]; timer: ReturnType<typeof setTimeout> | null; frames: number[]} | null>(null);
  const stop = () => {
    const active = running.current;
    running.current = null;
    if (!active) return;
    if (active.timer !== null) clearTimeout(active.timer);
    for (const frame of active.frames) cancelAnimationFrame(frame);
    for (const animation of active.animations) animation.cancel();
  };
  useEffect(() => stop, [identity]);
  return (lid: HTMLElement | null, select: () => void, holder?: HTMLElement | null) => {
    if (running.current) return;
    if (!lid?.animate || (holder && !holder.animate) || reducedMotion()) {select();return;}
    const delay = holder ? DISPLAY_LIFT_MS : 0;
    const duration = holder ? DISPLAY_LID_MS : CASE_OPEN_MS;
    const active = {animations: [] as Animation[], timer: null as ReturnType<typeof setTimeout> | null, frames: [] as number[]};
    running.current = active;
    try {
      if (holder) active.animations.push(holder.animate([
        {transform:"translate3d(0,0,0) scale(1)"},
        {transform:"translate3d(0,-9%,0) scale(1.055)"}
      ],{duration:delay,easing:"cubic-bezier(.22,.61,.36,1)",fill:"forwards"}));
      const animation = lid.animate([
        {transform:"perspective(600px) translate3d(0,0,0) rotateX(0deg)",opacity:1},
        {transform:"perspective(600px) translate3d(0,-3%,12px) rotateX(-20deg)",opacity:1,offset:.30},
        {transform:"perspective(600px) translate3d(0,-17%,28px) rotateX(-62deg)",opacity:.92,offset:.72},
        {transform:"perspective(600px) translate3d(0,-35%,42px) rotateX(-78deg)",opacity:0},
      ],{delay,duration,easing:"cubic-bezier(.25,.46,.35,1)",fill:"both"});
      active.animations.push(animation);
      let finished = false;
      const finish = () => {
        if (running.current !== active || finished) return;
        finished = true;
        if (active.timer !== null) clearTimeout(active.timer);
        active.timer = null;
        select();
        // Keep the open case in place until the viewer can paint above it,
        // rather than flashing a closed case immediately before the dialog.
        if (running.current === active) active.frames.push(requestAnimationFrame(() => {
          if (running.current === active) active.frames.push(requestAnimationFrame(stop));
        }));
      };
      animation.onfinish = finish;
      active.timer = setTimeout(finish, delay + duration + 150);
    } catch {
      stop();select();
    }
  };
}
