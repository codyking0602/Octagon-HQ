#!/usr/bin/env node
/** GitHub cron may be delayed or dropped entirely. Scheduled and independent
 * workflow_run recovery use the actual Central calendar day/hour; manual/push
 * recovery is permitted immediately. Publication remains idempotent. */
import fs from "node:fs";
import { pathToFileURL } from "node:url";

export function nbaWeeklyGate(now = new Date(), event = "schedule") {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago", weekday: "short", hour: "2-digit", hourCycle: "h23",
  }).formatToParts(now);
  const field = name => parts.find(p => p.type === name)?.value;
  const day = field("weekday");
  const hour = Number(field("hour"));
  const publish = event === "workflow_dispatch" || event === "push"
    || (["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].includes(day) && hour >= 8);
  return { run: true, publish };
}
/** Hold the last pre-release Monday run across 8 AM rather than relying on
 * another GitHub trigger. On public runners an early Monday wake can bridge a missed schedule. */
export function nbaWeeklyReleaseDelay(now = new Date(), event = "schedule", earlyWake = false) {
  if (!["schedule", "workflow_run"].includes(event)) return 0;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago", weekday: "short", hour: "2-digit",
    minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(now);
  const field = name => parts.find(p => p.type === name)?.value;
  const hour = Number(field("hour"));
  if (field("weekday") !== "Mon" || hour >= 8 || hour < (earlyWake ? 3 : 7)) return 0;
  return ((8 - hour) * 3600 - Number(field("minute")) * 60 - Number(field("second"))) * 1000 - now.getUTCMilliseconds() + 1000;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const event = process.env.GITHUB_EVENT_NAME ?? "schedule";
  const delay = nbaWeeklyReleaseDelay(new Date(), event, process.env.PUBLIC_RUNNER === "true");
  if (delay > 0) {
    console.log(`Holding Monday NBA publication until 8 AM Central (${Math.ceil(delay / 60000)} minutes)`);
    await new Promise(resolve => setTimeout(resolve, delay));
  }
  const gate = nbaWeeklyGate(new Date(), event);
  if (!process.env.GITHUB_OUTPUT) throw Error("Missing GITHUB_OUTPUT");
  fs.appendFileSync(process.env.GITHUB_OUTPUT,
    `run=${gate.run}\npublish=${gate.publish}\n`);
  if (!gate.publish && process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, "Collection only. Publication has not been attempted.\n");
  }
  console.log(`NBA weekly: collect=${gate.run}, publish=${gate.publish}`);
}
