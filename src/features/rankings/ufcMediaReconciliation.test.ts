import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { canonicalRankingInputs } from "./data/rankingInputs";
import { shanesWatchlist } from "../home/shanesWatchlist";
import { fighterAsset } from "../../config/brand";

const dir = path.resolve("public/assets/fighters");
const suffix = /\.(webp|png|jpe?g)$/i;
function role(name: string) {
  if (/-thumb\./i.test(name)) return "thumbnail";
  if (/-spotlight\./i.test(name)) return "spotlight";
  if (/\.home\./i.test(name)) return "legacy-home";
  if (/-profile\./i.test(name)) return "legacy-profile";
  return "profile-name-candidate";
}
function header(b: Buffer): { width: number; height: number; alpha: boolean | null } | null {
  if (b.length >= 30 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") {
    const type = b.toString("ascii", 12, 16);
    if (type === "VP8X") return { width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3), alpha: Boolean(b[20] & 16) };
    if (type === "VP8 ") return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff, alpha: false };
    if (type === "VP8L") {
      const bits = b.readUInt32LE(21);
      return { width: 1 + (bits & 0x3fff), height: 1 + ((bits >>> 14) & 0x3fff), alpha: Boolean(bits & (1 << 28)) };
    }
  }
  if (b.length >= 26 && b.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) {
    return { width: b.readUInt32BE(16), height: b.readUInt32BE(20), alpha: [4,6].includes(b[25]) ? true : null };
  }
  return null;
}
function walk(root: string): string[] {
  return fs.readdirSync(root, { withFileTypes: true }).flatMap(entry => {
    const p = path.join(root, entry.name);
    return entry.isDirectory() ? walk(p) : [p];
  });
}
describe("UFC media reconciliation (audit only)", () => {
  it("inventories local assets and canonical consumers", () => {
    const files = fs.readdirSync(dir).filter(name => suffix.test(name)).sort().map(file => {
      const bytes = fs.readFileSync(path.join(dir, file));
      return { file, role: role(file), bytes: bytes.length, gitBlob: createHash("sha1").update("blob " + bytes.length + "\0").update(bytes).digest("hex"), dimensions: header(bytes) };
    });
    const names = new Set(files.map(f => f.file));
    const thumbs = files.filter(f => f.role === "thumbnail");
    const belowMinimum = thumbs.filter(f => f.dimensions && (f.dimensions.width < 320 || f.dimensions.height < 320)).map(f => f.file);
    const nonSquare = thumbs.filter(f => f.dimensions && f.dimensions.width !== f.dimensions.height).map(f => f.file);
    const unknownDimensions = files.filter(f => !f.dimensions).map(f => f.file);
    const nonTransparent = thumbs.filter(f => f.dimensions?.alpha === false).map(f => f.file);
    const ranked = canonicalRankingInputs.fighters.map(f => {
      const p = f.presentation;
      const thumb = p.thumbUrl ? "/" + p.thumbUrl : fighterAsset(p.slug, "thumb");
      const profile = p.photoUrl ? "/" + p.photoUrl : fighterAsset(p.slug, "profile");
      const file = path.basename(profile);
      return { slug: p.slug, name: f.fighter, thumb, profile, thumbExists: names.has(path.basename(thumb)), profileExists: names.has(file), profileRole: role(file), profileCanonicalName: file === p.slug + ".webp", profileBlob: files.find(x => x.file === file)?.gitBlob ?? null };
    });
    const skcs = shanesWatchlist.fighters.map(f => ({
      slug: f.id, name: f.name, photoUrl: f.photoUrl,
      spotlight: files.filter(x => x.file.startsWith(f.id + "-spotlight.") && x.role === "spotlight").map(x => x.file),
    }));
    const home = JSON.parse(fs.readFileSync("src/features/home/ufcHomeEspnSources.json", "utf8"));
    const picksResolver = fs.readFileSync("src/features/picks/FighterThumbnail.tsx", "utf8");
    const spotlightResolver = fs.readFileSync("src/features/picks/fighterSpotlightAssets.ts", "utf8");
    const mapPairs = (source: string, name: string) => {
      const section = source.split("const " + name + " = new Map([")[1]?.split("]);")[0] ?? "";
      return Array.from(section.matchAll(/\[\s*"([^"]+)"\s*,\s*"([^"]+)"\s*\]/g), m => [m[1], m[2]]);
    };
    const groups = new Map<string, string[]>();
    for (const f of files) groups.set(f.gitBlob, [...(groups.get(f.gitBlob) ?? []), f.file]);
    const duplicateBytes = [...groups.values()].filter(g => g.length > 1);
    const thumbGroups = new Map<string, string[]>();
    for (const f of thumbs) {
      const slug = f.file.replace(/-thumb\.(webp|png|jpe?g)$/i, "");
      thumbGroups.set(slug, [...(thumbGroups.get(slug) ?? []), f.file]);
    }
    const duplicateThumbSlugs = [...thumbGroups.values()].filter(g => g.length > 1);
    const literalRefs: Record<string, string[]> = Object.create(null);
    for (const root of ["src", "scripts", "supabase"]) {
      for (const file of walk(root).filter(p => /\.(ts|tsx|js|mjs|json|py|sql|css|md)$/.test(p))) {
        if (file.endsWith("ufcMediaReconciliation.test.ts")) continue;
        const text = fs.readFileSync(file, "utf8");
        const matches = new Set(Array.from(text.matchAll(/assets\/fighters\/([a-z0-9.-]+\.(?:webp|png|jpe?g))/gi), m => m[1]));
        for (const name of matches) (literalRefs[name] ??= []).push(file);
      }
    }
    const report = { files, belowMinimum, nonSquare, unknownDimensions, nonTransparent, duplicateBytes, duplicateThumbSlugs, ranked, skcs, home, staticPicksRemote: mapPairs(picksResolver, "remotePhotoBySlug"), thumbnailAliases: mapPairs(picksResolver, "thumbnailSlugAliases"), staticSpotlightRemote: mapPairs(spotlightResolver, "remoteSpotlightPhotoBySlug"), spotlightAliases: mapPairs(spotlightResolver, "spotlightPhotoSlugAliases"), literalRefs };
    const summary = { localImages: files.length, thumbnails: thumbs.length, belowMinimum: belowMinimum.length, nonSquare: nonSquare.length, unknownDimensions: unknownDimensions.length, nonTransparent: nonTransparent.length, ranked: ranked.length, profileNameExceptions: ranked.filter(f => !f.profileCanonicalName).map(f => ({ slug: f.slug, profile: f.profile })), missingSkcsSpotlights: skcs.filter(f => !f.spotlight.length).map(f => f.slug), duplicateThumbSlugs, duplicateBytes };
    console.log("UFC_MEDIA_AUDIT_SUMMARY " + JSON.stringify(summary));
    console.log("UFC_MEDIA_BELOW_320 " + JSON.stringify(belowMinimum));
    if (process.env.UFC_MEDIA_AUDIT_OUTPUT) fs.writeFileSync(process.env.UFC_MEDIA_AUDIT_OUTPUT, JSON.stringify(report, null, 2) + "\n");
    expect(files.length).toBeGreaterThan(0);
    expect(thumbs.length).toBeGreaterThan(0);
    expect(ranked).toHaveLength(canonicalRankingInputs.counts.fighters);
    expect(skcs).toHaveLength(shanesWatchlist.fighters.length);
    expect(new Set(files.map(f => f.file)).size).toBe(files.length);
  }, 30000);
});
