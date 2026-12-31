-- Only immutable metadata. Never return setup keys, JSON payloads, questions or user data.
select json_build_object(
 'protected',not exists (
   select from unnest(array['anon','authenticated']) u(role_name)
   cross join unnest(array['private.premier_weekly_releases','private.premier_weekly_boards','private.premier_weekly_seals']) t(tbl)
   where has_table_privilege(role_name,tbl,'SELECT')),
 'rows',(select json_agg(json_build_object(
   'version',r.version,'digest',r.certification_sha256,'league',b.league,'game',b.game_type,
   'slot',b.slot,'day',r.anchor_monday+7*b.slot,'sealed',z.version is not null,
   'ready',b.private_grading_evidence<>'{}'::jsonb and b.private_setup_evidence<>'{}'::jsonb
     and b.reveal_setup<>'{}'::jsonb and b.public_setup<>'{}'::jsonb,
   'installed',s.version is not null,
   'matches',s.sport=r.sport and s.anchor_day=r.anchor_monday and s.starts_on=r.anchor_monday
     and s.time_zone='America/Chicago' and s.game_cycle[b.slot+1]=b.game_type
     and cardinality(s.game_cycle)=case when r.sport='football' then 24 else 12 end,
   'published',exists(select from private.daily_challenges d where d.schedule_version=r.version
      and d.central_day=r.anchor_monday+7*b.slot and d.game_type=b.game_type and d.fallback_reason is null)
 ) order by r.version,b.slot)
 from private.premier_weekly_releases r left join private.premier_weekly_boards b using(version)
 left join private.premier_weekly_seals z using(version)
 left join private.daily_challenge_schedule_versions s using(version))) as health
