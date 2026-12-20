import {createContext, useContext, useId, useMemo, type ComponentProps, type ReactNode} from "react";
import type {CrownsCard, CrownsData, CrownsVariant} from "./crownsData";

// Display only. Control points are sRGB channel increments at i/16 of full scale.
// Monotone, fixed endpoints, no spatial sampling or second lossy encode.
export const displayLift = {
  eclipse: [0, 6,11,15,18,19,19,18,16,14,12,10,8,6,4,2,0],
  immortalized: [0,4,8,11,14,15,15,14,13,11,9,7,5,4,2,1,0],
  gold: [0,6,11,15,17,18,18,17,15,12,9,7,5,3,2,1,0],
  nova: [0,2,4,6,7,8,8,8,7,6,5,4,3,2,1,0,0],
  platinum: [0,1,2,3,4,4,4,4,3,3,2,2,1,0,0,0,0],
  jewelBack: [0,5,12,14,14,13,12,10,8,6,4,3,2,1,0,0,0],
} as const;
type Tone = keyof typeof displayLift;

export function displayTone(card: Pick<CrownsCard,"series_slug">, family: string | undefined,
                            side: "front" | "back", variant?: Pick<CrownsVariant,"name">): Tone | undefined {
  if (side === "back") return card.series_slug === "crown-jewel" ? "jewelBack" : undefined;
  if (card.series_slug === "immortalized") return variant?.name?.trim().toLowerCase() === "gold" ? "gold" : "immortalized";
  if (card.series_slug === "best-in-the-world") return "platinum";
  if (card.series_slug === "focus") return undefined;
  if (family === "eclipse" || family === "nova") return family;
  return undefined;
}

export function displayMap(data: CrownsData) {
  const byPath = new Map<string,Tone>();
  const families = new Map(data.series.map(row => [row.slug,row.family]));
  const cards = new Map(data.cards.map(card => [card.id,card]));
  function add(card: CrownsCard, variant?: CrownsVariant) {
    const art = variant ?? card;
    for (const side of ["front","back"] as const) {
      const path = side === "front" ? art.front_path : art.back_path;
      const tone = displayTone(card, families.get(card.series_slug ?? ""), side, variant);
      if (tone && path) byPath.set(path,tone);
    }
  }
  for (const card of data.cards) add(card);
  for (const variant of data.variants) {
    const card = cards.get(variant.card_id);
    if (card) add(card,variant);
  }
  return byPath;
}

const Display = createContext<{prefix:string; tones:Map<string,Tone>} | null>(null);

export function CrownsDisplay({catalog,children}:{catalog:CrownsData|null;children:ReactNode}) {
  const prefix = "crowns-" + useId().replace(/[^a-zA-Z0-9_-]/g,"") + "-";
  const value = useMemo(() => catalog ? {prefix,tones:displayMap(catalog)} : null, [catalog,prefix]);
  return <Display.Provider value={value}>
    {value && <svg width="0" height="0" aria-hidden="true" focusable="false" style={{position:"absolute",pointerEvents:"none"}}>
      <defs>{Object.entries(displayLift).map(([key,points]) => {
        const values = points.map((lift,i) => i / 16 + lift / 255).join(" ");
        return <filter id={prefix + key} key={key} colorInterpolationFilters="sRGB" x="0%" y="0%" width="100%" height="100%">
          <feComponentTransfer>
            <feFuncR type="table" tableValues={values}/>
            <feFuncG type="table" tableValues={values}/>
            <feFuncB type="table" tableValues={values}/>
          </feComponentTransfer>
        </filter>;
      })}</defs>
    </svg>}
    {children}
  </Display.Provider>;
}

// React 19 passes refs through props. Never attach this to originals or local upload previews.
export function CrownsPreview({sourcePath,shadow,style,...props}:ComponentProps<"img"> & {
  sourcePath?:string|null;shadow?:boolean;
}) {
  const display = useContext(Display);
  const tone = sourcePath && display?.tones.get(sourcePath);
  const filter = display && tone ? "url(#" + display.prefix + tone + ")" + (shadow ? " drop-shadow(0 4px 5px #0009)" : "") : undefined;
  return <img {...props} data-crowns-tone={tone || undefined} style={filter ? {...style,filter} : style}/>;
}
