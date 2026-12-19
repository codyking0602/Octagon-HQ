import {PGlite} from "@electric-sql/pglite";
import {readFile} from "node:fs/promises";
import assert from "node:assert/strict";
const read = name => readFile(new URL(name,import.meta.url),"utf8");
const db=new PGlite();
try {
  await db.exec(`
    create schema cron; create schema private; create schema vault; create schema net;
    create role anon; create role authenticated;
    create table cron.job(jobid bigint primary key, jobname text, username text, command text, schedule text, active boolean);
    insert into cron.job values(1,'octagon-hq-pick-monitoring',current_user,'','',true);
    create function cron.alter_job(id bigint,schedule text default null,command text default null,active boolean default null)
      returns void language sql as 'update cron.job j set schedule=coalesce($2,j.schedule),command=coalesce($3,j.command),active=coalesce($4,j.active) where jobid=$1';
    create table vault.decrypted_secrets(name text,decrypted_secret text);
    insert into vault.decrypted_secrets values('octagon_pick_monitoring_scheduler_token','test');
    create table calls(sport text, token text);
    create function net.http_post(url text,headers jsonb,body jsonb,timeout_milliseconds integer)
      returns bigint language sql as $stub$
      insert into calls values(coalesce(body->>'sport','picks'),headers->>'x-octagon-scheduler-token') returning 1::bigint
      $stub$;
    create table boards(day date, proof jsonb);
    create function public.get_daily_challenge_materialization_request(p_sport text,p_at timestamptz)
      returns jsonb language sql stable as $stub$
      select proof from public.boards where day=(p_at at time zone 'America/Chicago')::date and p_sport='nba'
      $stub$;
  `);
  for(const file of ["202612310122_football_daily_scheduler_prematerialization.sql","202612310942_nba_daily_five_minute_prematerialization.sql"]) {
    await db.exec(await read("../../supabase/migrations/"+file));
  }
  await db.exec(await read("nba-scheduler-due.sql"));
  const command=(await db.query("select command from cron.job")).rows[0].command;
  const run=async(time,want)=>{
    await db.exec("truncate calls");
    await db.exec(command.replaceAll("now()", "timestamptz '"+time+"'"));
    const calls=(await db.query("select * from calls order by sport")).rows;
    assert.ok(calls.every(row=>row.token==="test"));
    assert.deepEqual(calls.map(row=>row.sport),want?["football","nba","picks","ufc"]:["football","picks","ufc"]);
  };
  const day="2026-12-18T20:00:00Z";
  await run(day,true);
  const board={required:false,daily_challenge_id:"demo",published_game:"game",expected_game:"game",central_day:"2026-12-18",schedule_version:"v"};
  await db.query("insert into boards values('2026-12-18',$1)",[JSON.stringify(board)]);
  await run(day,false);
  await run("2026-12-19T05:29:59Z",false);
  await run("2026-12-19T05:30:00Z",true);
  await db.query("insert into boards values('2026-12-19',$1)",[JSON.stringify({...board,central_day:"2026-12-19"})]);
  await run("2026-12-19T05:30:00Z",false);
  await db.query("update boards set proof=$1 where day='2026-12-18'",[JSON.stringify({...board,daily_challenge_id:42})]);
  await run(day,true);
  await db.query("update boards set proof=$1 where day='2026-12-18'",[JSON.stringify({...board,daily_challenge_id:null})]);
  await run(day,true);
  await db.exec("update boards set proof='{\"required\":true}'");
  await run(day,true);
  await run("2027-04-12T20:00:00Z",false);
  await db.exec("drop function public.get_daily_challenge_materialization_request(text,timestamptz)");
  await run(day,true);
  assert.equal((await db.query("select private.nba_scheduler_needs_edge(null) as due")).rows[0].due,true);
  console.log("NBA guarded scheduler: idle, due, malformed proof, unavailable RPC, season and midnight cases passed with sibling calls and token.");
} finally {await db.close();}
