-- Owner-approved corrected official checklist, December 2, 2026.
-- Retain retired identity and all artwork, copies and metadata. Active catalog excludes retired rows.
alter table public.crowns_cards add column retired_at timestamptz,
 add column retirement_reason text;
insert into public.crowns_series(slug,name,family,series_kind,rarity,orientation,description,sort_order)
values ('guest-edition','GUEST EDITION','independent','collection','signature','portrait','Personal guest-designed cards.',42)
on conflict (slug) do nothing;

-- The permanent identity guard remains enabled outside this narrowly scoped migration.
do $crowns_dec2$
declare n integer;
begin
  alter table public.crowns_cards disable trigger crowns_preserve_number;
  update public.crowns_cards set series_slug='showcase',subject_number=12,updated_at=now()
  where release_year=2026 and title='Protect Our Parks' and series_slug='poster-collection' and subject_number=9;
  get diagnostics n=row_count;
  if n<>1 then raise exception 'Expected exactly one Protect Our Parks transfer'; end if;
  update public.crowns_cards set series_slug='eclipse-base',subject_number=21,updated_at=now()
  where release_year=2026 and title='Chico' and series_slug='nova-base' and subject_number=8;
  get diagnostics n=row_count;
  if n<>1 then raise exception 'Expected exactly one Chico transfer'; end if;
  update public.crowns_cards set series_slug='poster-collection',subject_number=11,title='The Other Guys',updated_at=now()
  where release_year=2026 and title='Allen Gamble' and series_slug='nova-base' and subject_number=2;
  get diagnostics n=row_count;
  if n<>1 then raise exception 'Expected exactly one The Other Guys transfer'; end if;
  alter table public.crowns_cards enable trigger crowns_preserve_number;
  update public.crowns_cards set retired_at=now(),retirement_reason='Owner retired Eclipse Base 008; retain original record and reserve number.',updated_at=now()
  where release_year=2026 and title='Glover Teixeira' and series_slug='eclipse-base' and subject_number=8 and retired_at is null;
  get diagnostics n=row_count;
  if n<>1 then raise exception 'Expected exactly one retired Glover card'; end if;
end;
$crowns_dec2$;

insert into public.crowns_subjects(name,subject_kind,sport) values ('Dak Prescott','athlete','NFL')
on conflict(name) do nothing;
insert into public.crowns_cards(subject_id,series_slug,title,source_sheet,classification,status,intended_print_qty,release_year,subject_number,subject_match,personal_release,notes,requested_by)
select s.id,'guest-edition',s.name,'2026 Checklist','NFL','designing',1,2026,g.ordinal,false,g.personal,g.notes,g.recipient
from (values ('Dak Prescott',1,false,'Tyler Christmas guest; planned print only.','Tyler'),
 ('D''Onta Foreman',2,true,'Personal guest adaptation; separate from Christmas allocation; planned print only.',null)) g(name,ordinal,personal,notes,recipient)
join public.crowns_subjects s on s.name=g.name
where not exists(select 1 from public.crowns_cards c where c.series_slug='guest-edition' and c.subject_number=g.ordinal);
-- The approved 2002 Season Legacy back and workbook agree.
update public.crowns_cards set legacy=true,legacy_reason='2002 Season',updated_at=now()
where release_year=2026 and series_slug='classic-base' and subject_number=3 and title='Alex Rodriguez';
-- Approved four-tier hierarchy; standard remains the stable internal key for Base.
update public.crowns_series set rarity='premium' where slug in ('lunar','best-in-the-world');
notify pgrst,'reload schema';
