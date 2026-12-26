-- Run atomically after dry-run, isolated rollback rehearsal and exact-head approval.
-- UTC nightly; no existing job is modified. Statement timeout covers the whole call.
do $guard$
begin
  if current_user <> 'postgres' or exists(select from cron.job where jobname='octagon-hq-cron-retention') then
    raise exception 'Unexpected scheduler owner or existing retention job';
  end if;
  if (select high_id from hq_cron_2759.snapshot) is distinct from 151505::bigint then raise exception 'Archive changed'; end if;
end $guard$;
select cron.schedule('octagon-hq-cron-retention','17 8 * * *',
  'set statement_timeout = ''15s''; set lock_timeout = ''2s''; select hq_cron_2759.prune_completed_history(false);');
