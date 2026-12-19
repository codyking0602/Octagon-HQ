-- One private, single-use recovery set. Apply atomically as postgres.
create schema hq_cron_2759;
revoke all on schema hq_cron_2759 from public, anon, authenticated, service_role, authenticator;
create table hq_cron_2759.snapshot (
  singleton boolean primary key default true check(singleton),
  captured timestamptz not null default now(),
  cutoff timestamptz not null check(cutoff <= captured - interval '720 hours'),
  high_id bigint not null,
  latest bigint[] not null,
  kept integer not null,
  kept_hash bytea not null,
  failures integer not null
);
create table hq_cron_2759.chunks (
  part integer primary key,
  ids bigint[] not null check(cardinality(ids) between 1 and 50),
  hashes bytea not null check(octet_length(hashes)=32*cardinality(ids)),
  payload jsonb compression pglz not null check(jsonb_array_length(payload)=cardinality(ids)),
  digest bytea not null check(octet_length(digest)=32)
);
create table hq_cron_2759.journal (
  part integer primary key references hq_cron_2759.chunks,
  committed_ids bigint[] not null check(cardinality(committed_ids) between 1 and 50),
  recorded timestamptz not null default clock_timestamp(),
  tx bigint not null default txid_current()
);
alter table hq_cron_2759.snapshot enable row level security;
alter table hq_cron_2759.chunks enable row level security;
alter table hq_cron_2759.journal enable row level security;
revoke all on all tables in schema hq_cron_2759 from public, anon, authenticated, service_role, authenticator;
