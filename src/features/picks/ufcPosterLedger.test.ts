import { describe, expect, it } from "vitest";
import weekly from "./ufcMmaManiaWeeklyPosters.json";
import numbered from "./ufcNumberedCountdownPosters.json";
import { numberedUfcCountdownArtworkCandidates } from "./numberedUfcCountdownArtwork";
import { verifiedWeeklyMmaManiaPoster, type WeeklyMmaManiaPoster } from "./ufcMmaManiaPoster";

function verifiedSource(source: string, src: string) {
  const page = new URL(source);
  const image = new URL(src);
  expect(page.protocol).toBe("https:");
  expect(page.hostname).toBe("www.mmamania.com");
  expect(page.pathname).toMatch(/^\/ufc-strikeforce-posters\/\d+\//);
  expect(page.pathname.replace(/[-_]+/g, " ")).not.toMatch(/\b(?:ai slop|ai generated|artificial intelligence|meme|parody|fan made|fan art|mockup|mock up|unofficial|fake poster|concept poster)\b/i);
  expect(image.protocol).toBe("https:");
  expect(image.hostname).toBe("platform.mmamania.com");
  expect(image.pathname).toMatch(/\.(?:jpe?g|png|webp)$/i);
  expect(image.pathname).not.toMatch(/\bgettyimages[-_]?\d+/i);
}

describe("checked-in UFC poster ledgers", () => {
  it("validates every numbered record against the actual countdown resolver", () => {
    expect(Array.isArray(numbered)).toBe(true);
    const seen = new Set<string>();
    for (const record of numbered as Array<{ name: string; firstName: string; secondName: string; date: string; source: string; src: string }>) {
      verifiedSource(record.source, record.src);
      expect(record.name).toMatch(/^UFC \d{3}$/);
      expect(record.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(record.firstName).not.toBe(record.secondName);
      const identity = record.name + ":" + record.date;
      expect(seen.has(identity)).toBe(false);
      seen.add(identity);
      expect(numberedUfcCountdownArtworkCandidates({
        name: record.name, matchup: record.firstName + " vs. " + record.secondName,
        startsAt: record.date + "T18:00:00Z", imageUrl: null,
      }, [record])).toContain(record.src);
    }
  });

  it("validates every weekly record's source, fight-week gate and dimensions", () => {
    expect(Array.isArray(weekly)).toBe(true);
    const seen = new Set<string>();
    for (const record of weekly as WeeklyMmaManiaPoster[]) {
      verifiedSource(record.source, record.src);
      const starts = Date.parse(record.eventStartsAt);
      expect(seen.has(record.eventStartsAt)).toBe(false);
      seen.add(record.eventStartsAt);
      expect(Number.isFinite(starts)).toBe(true);
      expect(Date.parse(record.expiresAt) - starts).toBe(36 * 3600000);
      const [width, height] = record.aspectRatio.split("/").map(Number);
      expect(width).toBeGreaterThanOrEqual(600);
      expect(height).toBeGreaterThanOrEqual(300);
      expect(width / height).toBeGreaterThanOrEqual(1.2);
      expect(width / height).toBeLessThanOrEqual(2.5);
      expect(verifiedWeeklyMmaManiaPoster(record, null, new Date(record.releaseAt))).toMatchObject({ src: record.src });
    }
  });
});
