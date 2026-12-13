import assert from "node:assert/strict";
import test from "node:test";
import { validationLane } from "./validation-scope.mjs";

const poster = "src/features/picks/ufcNumberedCountdownPosters.json";
const weekly = "src/features/picks/ufcMmaManiaWeeklyPosters.json";
const diff = (...fields) => fields.join("\0") + "\0";

test("only explicitly allowlisted additions and modifications qualify", () => {
  assert.equal(validationLane(diff("M", poster, "M", weekly)), "minor");
  assert.equal(validationLane(diff("A", "AGENTS.md", "M", "README.md")), "minor");
});

test("mixed, unknown, renamed, deleted, malformed and empty scopes fail closed", () => {
  for (const input of [
    "", "M\0" + poster, diff("D", poster), diff("T", poster),
    diff("R100", poster, weekly), diff("M", poster, "M", "src/app/App.tsx"),
    diff("M", "supabase/functions/example/index.ts"), diff("M", ".github/workflows/validate.yml"),
    diff("M", "scripts/validation-scope.mjs"), diff("M", "src/styles/picks-polish.css"),
    diff("M", "docs/audits/example.md"), diff("M", "package-lock.json"),
  ]) assert.equal(validationLane(input), "full", input);
});
