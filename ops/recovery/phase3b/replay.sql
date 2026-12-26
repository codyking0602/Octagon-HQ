-- Reinsert only exact IDs in committed batches. Never overwrite survivors.
do $restore$
begin
 if exists(select from hq_cron_2759.journal j join hq_cron_2759.chunks c using(part)
 where committed_ids<>ids) then raise exception 'Journal mismatch'; end if;
 insert into cron.job_run_details
 select (b.original).* from pg_temp.batch b join hq_cron_2759.journal j using(part)
 where b.id=any(j.committed_ids) on conflict(runid) do nothing;
 if exists(select from pg_temp.batch b join hq_cron_2759.journal j using(part)
 left join cron.job_run_details d on d.runid=b.id where d.runid is null or d is distinct from b.original)
 then raise exception 'Restore conflict. Preserve current rows and investigate.'; end if;
end $restore$;
