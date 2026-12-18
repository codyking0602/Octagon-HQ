-- Read-only. Invoke with a fixed UTC cutoff. Stream the complete rows only
-- to owner-controlled encrypted storage. The command field can contain secrets.
begin isolation level repeatable read read only;
set local timezone='UTC';
set local datestyle='ISO, YMD';
copy (select to_jsonb(d) as archived_row,
  encode(sha256(convert_to(to_jsonb(d)::text,'UTF8')),'hex') as row_sha256
  from cron.job_run_details d
  where d.status in ('succeeded','failed') and d.end_time < current_setting('hq.archive_cutoff')::timestamptz
  order by d.runid) to stdout with (format csv,header true);
commit;
