// Run with @electric-sql/pglite installed in a disposable checkout.
// No network, production credential, extension, or scheduler is used.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
try {
  await db.exec(`
    create schema private;
    create role anon; create role authenticated;
    create schema cron;
    create schema net;
    create table public.calls(marker text);
    create function net.http_post(text) returns void language sql as
      'insert into public.calls values ($1)';
    create table cron.job(jobid bigint primary key, jobname text, username text, command text, schedule text, active boolean);
    create function cron.alter_job(id bigint, command text) returns void language sql as
      'update cron.job set command=$2 where jobid=$1';
    insert into cron.job values (42,'octagon-hq-football-editorial-verify-assets',current_user,
      'select net.http_post(''https://example.invalid/functions/v1/football-weekly-publisher x-octagon-scheduler-token vault.decrypted_secrets {"mode":"scheduled"}'')','*/5 * * * *',true);
    create table public.football_weekly_content_packages (week_of date, status text, choices jsonb, production jsonb);
    insert into public.football_weekly_content_packages values
      ('2026-12-15','draft','{"nfl":{}}','{"nfl":{"prepared_at":"2026-12-14T21:00:00Z"}}'),
      ('2027-03-16','draft','{"nfl":{}}','{"nfl":{"prepared_at":"2026-12-14T21:00:00Z"}}');
  `);
  const operatorSql = await readFile(new URL("./football-asset-due.sql", import.meta.url), "utf8");
  await db.exec(operatorSql);
  const query = "select private.football_asset_verification_due($1::timestamptz) as due";
  for (const [time, expected] of [
    ["2026-12-15T02:59:59Z", false], ["2026-12-15T03:00:00Z", true],
    ["2027-03-16T01:59:59Z", false], ["2027-03-16T02:00:00Z", true],
    ["2026-12-19T23:00:00Z", true], ["2026-12-22T04:00:00Z", false],
  ]) {
    assert.equal((await db.query(query, [time])).rows[0].due, expected);
  }
  const {command} = (await db.query("select command from cron.job where jobid=42")).rows[0];
  // Execute the actual installed wrapper at fixed instants, including the original SQL literal.
  for (const [time, calls] of [["2026-12-15T02:59:59Z",0], ["2026-12-15T03:00:00Z",1]]) {
    await db.exec(command.replace("verification_due(now())", "verification_due('" + time + "')"));
    assert.equal((await db.query("select count(*)::int as n from public.calls")).rows[0].n, calls);
  }
  await db.exec(`update public.football_weekly_content_packages set production='{"nfl":{"prepared_at":"2026-12-14T21:00:00Z","ready_at":"2026-12-15T03:01:00Z"}}' where week_of='2026-12-15'`);
  assert.equal((await db.query(query, ["2026-12-19T23:00:00Z"])).rows[0].due, false);
  await db.exec(`update public.football_weekly_content_packages set choices='{"nfl":{},"cfb":{}}',production='{"nfl":{"prepared_at":"2026-12-14T21:00:00Z","ready_at":"2026-12-15T03:01:00Z"},"cfb":{"prepared_at":"2026-12-19T21:00:00Z"}}' where week_of='2026-12-15'`);
  assert.equal((await db.query(query, ["2026-12-19T23:00:00Z"])).rows[0].due, true);
  await db.exec(`update public.football_weekly_content_packages set production='{"nfl":{"prepared_at":"2026-12-14T21:00:00Z","ready_at":"invalid"}}' where week_of='2026-12-15'`);
  assert.equal((await db.query(query, ["2026-12-19T23:00:00Z"])).rows[0].due, true);
  assert.equal((await db.query(query, [null])).rows[0].due, true);
  await db.exec("update public.football_weekly_content_packages set status='published'");
  assert.equal((await db.query(query, ["2026-12-19T23:00:00Z"])).rows[0].due, false);
  console.log("Guarded scheduler skipped the idle tick and invoked the existing call exactly once when due.");
} finally {
  await db.close();
}
