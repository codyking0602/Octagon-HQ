-- Run only in an isolated restore database containing the restored pg_cron table shape.
-- Read an authenticated, decrypted archive on stdin. Emit only runid and row SHA on stdout.
begin;
set local timezone='UTC';
set local datestyle='ISO, YMD';
create temporary table archive_input (archived_row jsonb not null, row_sha256 text not null);
\copy archive_input from pstdin with (format csv, header true)
create temporary table restored_history (like cron.job_run_details including defaults);
insert into restored_history select (jsonb_populate_record(null::cron.job_run_details, archived_row)).* from archive_input;
create unique index on restored_history(runid);
do $verify$
begin
  if exists (
    select 1 from restored_history d
    join archive_input a on (a.archived_row->>'runid')::bigint=d.runid
    where to_jsonb(d) is distinct from a.archived_row
      or a.row_sha256 <> encode(sha256(convert_to(to_jsonb(d)::text,'UTF8')),'hex')
      or d.status is null or d.status not in ('succeeded','failed') or d.end_time is null
      or d.end_time >= current_setting('hq.archive_cutoff')::timestamptz
  ) then raise exception 'Restored history differs from archived rows or cutoff'; end if;
end $verify$;
copy (select runid,encode(sha256(convert_to(to_jsonb(d)::text,'UTF8')),'hex') as row_sha256
  from restored_history d order by runid) to stdout with (format csv,header true);
commit;
