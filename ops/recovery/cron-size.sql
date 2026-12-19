-- One read-only size receipt. Compare on the same project and relation before and after each stage.
select current_timestamp as measured_at,
  pg_relation_size('cron.job_run_details') as heap_bytes,
  pg_indexes_size('cron.job_run_details') as index_bytes,
  pg_total_relation_size('cron.job_run_details') as total_relation_bytes,
  pg_database_size(current_database()) as database_bytes;
