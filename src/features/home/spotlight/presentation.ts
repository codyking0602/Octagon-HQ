export type SpotlightSport = "cfb" | "nfl" | "nba" | "ufc";
export type SpotlightStat = { label: string; value: string | number | null | undefined };

const titles: Record<string, string> = {
  "PASS TD": "Passing TDs", "RUSH TD": "Rush TDs", "REC TD": "Receiving TDs",
  "TOTAL TD": "Total TDs", "PASS YDS": "Pass yards", "RUSH YDS": "Rush yards",
  "REC YDS": "Rec yards", PPG: "Points / game", "ALL-TIME": "HQ all-time",
};
const shortLabels: Record<string, string> = {
  "RUSH ATT": "Carries", "FORCED FUMBLE": "FF", RECEPTIONS: "Rec",
};

/** Promote an existing line only. Missing values never become zero or a computed total. */
export function spotlightLines(sport: SpotlightSport, stats: readonly SpotlightStat[]) {
  const lines = stats.filter(item => item?.label?.trim() && item.value != null
    && !/^(?:|[-–—]+|N\/?A|NaN|undefined|null)$/i.test(String(item.value).trim()));
  const byLabel = (label: string) => lines.find(item => item.label.toUpperCase() === label);
  const preferred = sport === "ufc" ? byLabel("ALL-TIME") : sport === "nba" ? byLabel("PPG")
    : ["TOTAL TD", "TOTAL TDS", "PASS TD", "RUSH TD", "REC TD"].map(byLabel)
      .find(item => item && Number(item.value) >= 3)
      ?? lines.find(item => /YDS|TACKLES/i.test(item.label));
  const lead = preferred ?? lines[0];
  return {
    headline: lead && { value: lead.value, label: titles[lead.label.toUpperCase()] ?? lead.label },
    supporting: lines.filter(item => item !== lead).slice(0, 3)
      .map(item => ({ value: item.value, label: shortLabels[item.label.toUpperCase()] ?? item.label })),
  };
}

type Ink = { matte: string; accent: string; light: string; onAccent: string };

// Optical colors from the approved team studies, independent of who is featured.
const approved: Record<string, Ink> = {
  "nfl:SEA": { matte: "#123e65", accent: "#8fe032", light: "#b0f667", onAccent: "#0c1115" },
  "cfb:Army": { matte: "#514636", accent: "#e1c38b", light: "#fce2ac", onAccent: "#0c1115" },
  "nba:TOR": { matte: "#740e2d", accent: "#c8103e", light: "#ff8099", onAccent: "#fff" },
  "nba:MIA": { matte: "#600e28", accent: "#97002e", light: "#ffcc75", onAccent: "#fff" },
  "ufc:UFC": { matte: "#77171d", accent: "#d70d1a", light: "#ff737a", onAccent: "#fff" },
};

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map(index => {
    const c = parseInt(hex.slice(index, index + 2), 16) / 255;
    return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
  });
  return .2126 * r + .7152 * g + .0722 * b;
}

export function spotlightInk(sport: SpotlightSport, team: string, primary?: string, secondary?: string): Ink {
  const study = approved[`${sport}:${team}`];
  if (study) return study;

  const colors = [primary, secondary].filter((c): c is string => !!c && /^#[a-f\d]{6}$/i.test(c));
  const base = colors[0] ?? "#425269";
  const accent = colors.find(c => luminance(c) > .10) ?? base;
  return {
    matte: `color-mix(in srgb, ${base} ${luminance(base) > .3 ? 30 : 54}%, #12151c)`,
    accent,
    light: `color-mix(in srgb, ${accent} 36%, white)`,
    onAccent: luminance(accent) > .18 ? "#06080b" : "#fff",
  };
}
