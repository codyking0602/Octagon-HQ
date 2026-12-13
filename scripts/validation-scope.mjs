import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

// Deliberately narrow. Generated data, executable code, CSS and other assets
// are not interchangeable; expand only with explicit regression coverage.
const minorPaths = new Set([
  "AGENTS.md",
  "README.md",
  "src/features/picks/ufcMmaManiaWeeklyPosters.json",
  "src/features/picks/ufcNumberedCountdownPosters.json",
]);

export function validationLane(diff) {
  if (typeof diff !== "string" || !diff.endsWith("\0")) return "full";
  const fields = diff.slice(0, -1).split("\0");
  if (fields.length === 0 || fields.length % 2 !== 0) return "full";
  for (let i = 0; i < fields.length; i += 2) {
    if (!["A", "M"].includes(fields[i]) || !minorPaths.has(fields[i + 1])) return "full";
  }
  return "minor";
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  process.stdout.write(validationLane(readFileSync(process.argv[2], "utf8")));
}
