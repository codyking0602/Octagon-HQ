import { useState } from "react";
import styles from "./centerStage.module.css";

// Read only the transparent margins. The original <img> remains the rendered photograph.
function framePortrait(img: HTMLImageElement) {
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 1024 / Math.max(img.naturalWidth, img.naturalHeight));
  const width = canvas.width = Math.round(img.naturalWidth * scale);
  const height = canvas.height = Math.round(img.naturalHeight * scale);
  if (!width || !height) return;
  try {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(img, 0, 0, width, height);
    const pixels = ctx.getImageData(0, 0, width, height).data;
    const occupied = (y: number) => {
      let count = 0;
      for (let x = 0; x < width; x++) {
        if (pixels[4 * (y * width + x) + 3] > 64 && ++count >= 4) return true;
      }
      return false;
    };
    let top = 0, end = height;
    while (top < height && !occupied(top)) top++;
    while (end > top && !occupied(end - 1)) end--;
    if (top === 0 || end - top < height * .55) return;
    const ratio = .962 * height / (end - top);
    img.style.height = ratio * 100 + "%";
    img.style.width = "auto";
    img.style.top = (5 - ratio * top * 100 / height) + "%";
  } catch {
    // Opaque photos and cross-origin uploads retain the contained, uncropped frame.
  }
}

export function SpotlightPortrait({ name, src, espn = false }: {
  name: string; src: string | null; espn?: boolean;
}) {
  const [failure, setFailure] = useState<"cors" | "image" | null>(null);
  if (!src || failure === "image") {
    const initials = name.trim().split(/\s+/).map(word => word[0]).slice(0, 2).join("");
    return <span className={styles.initials} aria-hidden="true">{initials}</span>;
  }
  const measureRemote = espn && !failure;
  return <img key={String(measureRemote)} crossOrigin={measureRemote ? "anonymous" : undefined}
    src={src} alt={name} loading="lazy" decoding="async"
    onLoad={event => framePortrait(event.currentTarget)}
    onError={() => setFailure(measureRemote ? "cors" : "image")} />;
}
