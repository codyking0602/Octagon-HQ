// Disposable PostgreSQL only. No connections, credentials or production row values.
import assert from "node:assert/strict";
import {createCipheriv,createDecipheriv,randomBytes} from "node:crypto";
import {readFile} from "node:fs/promises";
import {PGlite} from "@electric-sql/pglite";
const sql = name => readFile(new URL(name,import.meta.url),"utf8");
const source=new PGlite(),restore=new PGlite();
const env="set timezone='UTC';set datestyle='ISO, YMD';set hq.archive_cutoff='2020-01-01T00:00:00Z';";
const ddl="create schema cron; create table cron.job_run_details(runid bigint primary key,jobid bigint,status text,end_time timestamptz,command text,return_message text);";
const io=" with (format csv,header true)";
try {
  for(const db of [source,restore]) await db.exec(env+ddl);
  await source.exec(`insert into cron.job_run_details select i,9,
    case when i%25=0 then 'failed' when i%97=0 then 'running' else 'succeeded' end,
    case when i%97=0 then null when i%17=0 then '2020-01-01'::timestamptz else '2019-01-01'::timestamptz end,
    'fixture, "comma"' || chr(10) || i, repeat(md5(i::text),20) from generate_series(1,4800) i;
    insert into cron.job_run_details values
      (4801,10,'succeeded','2019-01-01','fixture','older'),
      (4802,10,'succeeded','2019-01-01','fixture','latest old success'),
      (4803,11,'succeeded','2019-01-01','fixture','older'),
      (4804,11,'failed','2019-01-01','fixture','latest failure'),
      (4805,12,'succeeded','2019-01-01','fixture','older'),
      (4806,12,'running',null,'fixture','latest running'),
      (4807,13,'succeeded','2019-01-01','fixture','older'),
      (4808,13,'succeeded','2020-01-01','fixture','latest recent'),
      (4809,14,'succeeded','2019-01-01','fixture','only run');`);
  const sizeSql=await sql("cron-size.sql");
  const size=async()=>{
    const row=(await source.query(sizeSql)).rows[0];
    return {heap:Number(row.heap_bytes),indexes:Number(row.index_bytes),total:Number(row.total_relation_bytes)};
  };
  const digest=async(db,table,where="true")=>(await db.query(`
    select count(*)::int as rows,count(*) filter(where status='failed')::int as failures,
      encode(sha256(convert_to(string_agg(to_jsonb(d)::text,chr(10) order by runid),'UTF8')),'hex') as sha
    from ${table} d where ${where}`)).rows[0];
  const before=await size();
  const exported=await source.exec((await sql("cron-archive-candidates.sql")).replace("to stdout","to '/dev/blob'"));
  const csv=Buffer.from(await exported.find(r=>r.blob).blob.arrayBuffer());
  const key=randomBytes(32),nonce=randomBytes(12),cipher=createCipheriv("aes-256-gcm",key,nonce);
  const encrypted=Buffer.concat([cipher.update(csv),cipher.final()]);
  function open(bytes) {
    const reader=createDecipheriv("aes-256-gcm",key,nonce);
    reader.setAuthTag(cipher.getAuthTag());return Buffer.concat([reader.update(bytes),reader.final()]);
  }
  const tampered=Buffer.from(encrypted);tampered[0]^=1;assert.throws(()=>open(tampered));
  const restoreSql=(await sql("cron-restore-receipt.sql"))
    .replace(/^\\copy .*$/m,"copy archive_input from '/dev/blob'"+io+";")
    .replace("to stdout","to '/dev/blob'");
  const split=restoreSql.indexOf("create temporary table restored_history");
  await restore.exec(restoreSql.slice(0,split),{blob:new Blob([open(encrypted)])});
  const result=await restore.exec(restoreSql.slice(split));
  const receipt=result.find(r=>r.blob).blob;
  const count=async(db,q)=>Number((await db.query(q)).rows[0].n);
  const archived=await count(restore,"select count(*) n from restored_history");
  const archivedSource=await count(source,"select count(*) n from cron.job_run_details where status in ('failed','succeeded') and end_time<'2020-01-01'");
  assert.equal(archived,archivedSource);
  const verified=await digest(restore,"restored_history");
  assert.deepEqual(verified,await digest(source,"cron.job_run_details","status in ('failed','succeeded') and end_time<'2020-01-01'"));
  assert.ok(verified.failures>0);
  await source.exec("create temp table restored_cron_receipt(runid bigint primary key,row_sha256 text);");
  await source.exec("copy restored_cron_receipt from '/dev/blob'"+io,{blob:receipt});
  await source.exec("update cron.job_run_details set return_message='changed' where runid=1;");
  const latestBefore=(await source.query('select jobid,max(runid) as runid from cron.job_run_details group by jobid order by jobid')).rows;
  const protectedRows="select * from cron.job_run_details where runid=1 or status<>'succeeded' or end_time is null or end_time>='2020-01-01' or runid in (select max(runid) from cron.job_run_details group by jobid) order by runid";
  const retained=(await source.query(protectedRows)).rows;
  const batch=await sql("cron-prune-verified-batch.sql");
  const original=await digest(source,"cron.job_run_details");
  await source.exec(batch.replace("commit;","rollback;"));
  assert.deepEqual(await digest(source,"cron.job_run_details"),original);
  const totalBefore=await count(source,'select count(*) n from cron.job_run_details');
  const batches=[];
  do {
    const r=await source.exec(batch);
    batches.push(Number(r.find(x=>x.rows?.[0]?.archived_successes_removed!=null).rows[0].archived_successes_removed));
    assert.ok(batches.at(-1)<=500);
    assert.deepEqual((await source.query('select jobid,max(runid) as runid from cron.job_run_details group by jobid order by jobid')).rows,latestBefore);
  } while(batches.at(-1)>0);
  assert.equal(batches.reduce((a,b)=>a+b),totalBefore-retained.length);
  assert.deepEqual((await source.query("select * from cron.job_run_details order by runid")).rows,retained);
  assert.equal(await count(source,"select count(*) n from cron.job_run_details where runid in (4802,4809)"),2);
  assert.equal(await count(source,"select count(*) n from cron.job_run_details where runid in (4801,4803,4805,4807)"),0);
  const afterPrune=await size();
  await source.exec("vacuum (analyze) cron.job_run_details");
  const afterVacuum=await size();
  // Only the synthetic relation undergoes this exclusive physical rewrite.
  const start=performance.now();
  await source.exec("vacuum full cron.job_run_details");
  const rewriteMs=Math.ceil(performance.now()-start);
  const afterRewrite=await size();
  assert.ok(afterRewrite.heap<before.heap && afterRewrite.indexes<before.indexes);
  assert.deepEqual((await source.query(protectedRows)).rows,retained);
  // Restore missing successes only, preserving rows changed since the snapshot.
  const recovery=(await restore.exec("copy restored_history to '/dev/blob'"+io))[0].blob;
  await source.exec("create temp table recovered (like cron.job_run_details)");
  await source.exec("copy recovered from '/dev/blob'"+io,{blob:recovery});
  const rollback=await sql("cron-rollback.sql");
  await source.exec(rollback);
  await source.exec(rollback);
  assert.deepEqual(await digest(source,"cron.job_run_details"),original);
  console.log(JSON.stringify({verified,rewriteMs,archived,retained:retained.length,batches,before,afterPrune,afterVacuum,afterRewrite}));
} finally {await source.close();await restore.close();}
