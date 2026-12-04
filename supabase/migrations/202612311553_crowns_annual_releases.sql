-- December 3 owner-approved release reconciliation and annual numbering.
-- Retired Glover remains an archived record. Only his explicitly released slot is reusable.
alter table public.crowns_cards add column number_released boolean not null default false,
 add column standard_serial_limit integer check (standard_serial_limit > 0),
 add constraint crowns_released_number_requires_retirement check (not number_released or retired_at is not null);
drop index public.crowns_permanent_series_number;
update public.crowns_cards set number_released=true,
 retirement_reason='Owner explicitly approved reuse of Eclipse Base 008 by Chico on Dec 3; retain retired Glover identity.'
where release_year=2026 and series_slug='eclipse-base' and subject_number=8 and title='Glover Teixeira' and retired_at is not null;
create unique index crowns_permanent_series_number on public.crowns_cards(release_year,series_slug,subject_number)
 where subject_number is not null and not number_released;
do $dec3$
declare n integer;
begin
 if (select count(*) from public.crowns_cards where title='Glover Teixeira' and release_year=2026 and series_slug='eclipse-base' and subject_number=8 and retired_at is not null and number_released)<>1 then
   raise exception 'Expected one approved retired Glover slot'; end if;
 alter table public.crowns_cards disable trigger crowns_preserve_number;
 update public.crowns_cards set subject_number=8,updated_at=now()
 where release_year=2026 and series_slug='eclipse-base' and subject_number=21 and title='Chico' and retired_at is null;
 get diagnostics n=row_count;
 if n<>1 then raise exception 'Expected exactly one Chico move'; end if;
 alter table public.crowns_cards enable trigger crowns_preserve_number;
 update public.crowns_cards set requested_by='Tyler',personal_release=false,updated_at=now()
 where release_year=2026 and series_slug='guest-edition' and subject_number=1 and title='Dak Prescott';
 get diagnostics n=row_count;
 if n<>1 then raise exception 'Expected one Dak Christmas record'; end if;
end $dec3$;

insert into public.crowns_series(slug,name,family,series_kind,rarity,orientation,description,sort_order)
values ('focus','FOCUS','eclipse','insert','signature','portrait','Photo-first insert highlighting compelling moments with minimal graphics. Debuts in 2027.',23);
insert into public.crowns_subjects(name,subject_kind,sport) values ('Khamzat Chimaev','athlete','UFC'),('Michael Scott','character',null)
on conflict(name) do nothing;
insert into public.crowns_cards(subject_id,series_slug,title,source_sheet,classification,status,release_year,subject_number,notes)
select s.id,v.slug,v.name,'Dec 3 Official Checklist',v.category,'designing',v.yr,v.ordinal,v.notes
from (values
 ('Khamzat Chimaev','supersonic','UFC',2026,7,'Separate Shane card; not part of Christmas allocation.'),
 ('Michael Scott','poster-collection','Television',2026,9,'Separate Shane card; not part of Christmas allocation.'),
 ('Max Holloway','focus','UFC',2027,1,'Inaugural FOCUS subject; separate Shane card.')
) v(name,slug,category,yr,ordinal,notes) join public.crowns_subjects s on s.name=v.name;
update public.crowns_cards set standard_serial_limit=1
where release_year=2026 and series_slug='crown-jewel' and subject_number=1 and title='Jon Jones';

-- Closed collections preserve their original cards; no new annual releases or subjects.
create or replace function public.crowns_enforce_closed_checklist()
returns trigger language plpgsql set search_path to '' as $function$
declare v_name text;
begin
 if new.series_slug in ('the-one-the-only','crown-jewel') then
   select name into v_name from public.crowns_subjects where id=new.subject_id;
   if new.release_year is distinct from 2026 then raise exception 'Closed CROWNS collections cannot have a new release'; end if;
   if new.series_slug='the-one-the-only' and not coalesce((v_name='Conor McGregor' and new.subject_number=1) or (v_name='Jon Jones' and new.subject_number=2),false) then
     raise exception 'THE ONE, THE ONLY is limited to its original two subjects'; end if;
   if new.series_slug='crown-jewel' and not coalesce(v_name='Jon Jones' and new.subject_number=1,false) then
     raise exception 'CROWN JEWEL closed after Jon Jones'; end if;
 end if;
 return new;
end $function$;
drop trigger crowns_closed_checklist on public.crowns_cards;
create trigger crowns_closed_checklist before insert or update of series_slug,subject_id,release_year,subject_number
on public.crowns_cards for each row execute function public.crowns_enforce_closed_checklist();
-- The number-release override itself is immutable once saved; future exceptions require a reviewed migration.
create or replace function public.crowns_preserve_official_number()
returns trigger language plpgsql set search_path to '' as $function$
begin
 if new.number_released is distinct from old.number_released or
   (old.subject_number is not null and (new.subject_number is distinct from old.subject_number or new.release_year is distinct from old.release_year or new.series_slug is distinct from old.series_slug or new.subject_id is distinct from old.subject_id))
 then raise exception 'Official CROWNS subject identity, series, number and year are permanent'; end if;
 return new;
end $function$;
notify pgrst,'reload schema';
