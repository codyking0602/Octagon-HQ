begin;

do $$
declare
  v_owner uuid;
  v_test uuid;
begin
  select id into v_owner from public.profiles where normalized_name = 'CODY';
  select id into v_test from public.profiles where normalized_name = 'TEST';
  if v_owner is null then raise exception 'CROWNS owner profile missing'; end if;
  if not exists (select 1 from public.crowns_owners where profile_id = v_owner) then
    raise exception 'CROWNS owner was not provisioned'; end if;
  if v_test is not null and exists (select 1 from public.crowns_owners where profile_id = v_test) then
    raise exception 'CROWNS owner access leaked to TEST'; end if;
  if public.crowns_is_public() then raise exception 'CROWNS was unexpectedly launched publicly'; end if;
  if (select count(*) from public.crowns_cards where source_sheet = 'Crown Master Tracker') <> 188 then
    raise exception 'CROWNS import must preserve 188 planning rows'; end if;
  if (select count(distinct subject_id) from public.crowns_cards where source_sheet = 'Crown Master Tracker') <> 181 then
    raise exception 'CROWNS import must preserve 181 literal subject names'; end if;
  if exists (select 1 from public.crowns_cards where source_sheet = 'Crown Master Tracker' and (series_slug is not null or status <> 'planned')) then
    raise exception 'Imported card types must remain unassigned and planned'; end if;
  if (select count(*) from public.crowns_cards where release_year=2026 and retired_at is null) <> 102
    or (select count(*) from public.crowns_cards where release_year=2026 and retired_at is null and subject_match) <> 8
    or (select count(*) from public.crowns_cards where release_year=2026 and retired_at is null and requested_by is not null) <> 55
    or (select count(*) from public.crowns_cards where release_year=2026 and retired_at is null and personal_release) <> 49 then
    raise exception 'Official 2026 checklist totals do not reconcile'; end if;
  -- Exact Dec 3 workbook rows, with owner-confirmed Dak Christmas allocation. Print quantities are no longer tracked here.
  if exists (
    with expected(series_slug,subject_number,title,requested_by,personal_release,subject_match) as (values
('classic-base',1,'Aaron Harris',null,true,false),
('classic-base',2,'Abraham Lincoln','Shane',false,false),
('classic-base',3,'Alex Rodriguez',null,true,true),
('classic-base',4,'Bob Ross','Shane',false,false),
('classic-base',5,'Caitlin Clark','Shane',false,false),
('classic-base',6,'Chris Kyle','Shane',false,false),
('classic-base',7,'Donald Trump','Shane',false,false),
('classic-base',8,'Jordan Shipley',null,true,true),
('classic-base',9,'Jackson Jeffcoat',null,true,false),
('classic-base',10,'Jaylan Ford',null,true,false),
('classic-base',11,'Jocko Willink','Shane',false,false),
('classic-base',12,'Colt McCoy',null,true,true),
('classic-base',13,'Kelvin Banks',null,true,false),
('classic-base',14,'Mack Brown',null,true,false),
('classic-base',15,'Malcolm Brown',null,true,false),
('classic-base',16,'Michael Taaffe',null,true,false),
('classic-base',17,'Phil Taylor','Shane',false,false),
('classic-base',18,'Sam Acho',null,true,false),
('classic-base',19,'Sam Sulek','Tyler',false,false),
('classic-base',20,'Samuel Cosmi',null,true,false),
('showcase',1,'Quinn Ewers',null,true,false),
('showcase',2,'Cedric Benson',null,true,false),
('showcase',3,'D''Onta Foreman',null,true,false),
('showcase',4,'Jahdae Barron',null,true,false),
('showcase',5,'Dwyane Wade','Shane',false,false),
('showcase',6,'Alex Pereira','Shane',true,false),
('showcase',7,'Michael Huff',null,true,false),
('showcase',8,'Daniel Cormier','Shane',false,false),
('showcase',9,'Valentina Shevchenko','Shane',false,false),
('showcase',10,'T''Vondre Sweat',null,true,false),
('showcase',11,'Shane King','Shane',false,false),
('showcase',12,'Protect Our Parks','Shane',false,false),
('best-in-the-world',1,'Georges St-Pierre','Shane',false,false),
('best-in-the-world',2,'Khabib Nurmagomedov','Shane',true,false),
('best-in-the-world',3,'Tiger Woods','Shane',false,false),
('best-in-the-world',6,'LeBron James','Personal',true,false),
('immortalized',1,'Vince Young',null,true,false),
('eclipse-base',1,'Alfred Collins',null,true,false),
('eclipse-base',2,'Barack Obama','Shane',false,false),
('eclipse-base',3,'Byron Murphy',null,true,false),
('eclipse-base',4,'David Goggins','Shane',false,false),
('eclipse-base',5,'Deshon Elliott',null,true,false),
('eclipse-base',6,'Dez Bryant','Tyler',false,false),
('eclipse-base',7,'George Washington','Shane',false,false),
('eclipse-base',9,'Jon Anik','Shane',false,false),
('eclipse-base',10,'Jon Jones','Shane',false,false),
('eclipse-base',11,'Derrick Johnson',null,true,true),
('eclipse-base',12,'Jordan Hicks',null,true,false),
('eclipse-base',13,'Joseph Ossai',null,true,false),
('eclipse-base',14,'Kenny Vaccaro',null,true,false),
('eclipse-base',15,'Marcus Luttrell','Shane',false,false),
('eclipse-base',16,'Michael Griffin',null,true,false),
('eclipse-base',17,'Nathan Vasher',null,true,false),
('eclipse-base',18,'Poona Ford',null,true,false),
('eclipse-base',19,'Roy Miller',null,true,false),
('eclipse-base',20,'Sergio Kindle',null,true,false),
('eclipse-base',8,'Chico','Shane',false,false),
('lunar',1,'Anderson Silva','Shane',true,false),
('lunar',2,'Brian Orakpo',null,true,false),
('lunar',3,'Amanda Nunes','Shane',false,false),
('lunar',4,'Anthony Hill Jr.',null,true,false),
('lunar',5,'Cameron Hanes','Shane',false,false),
('lunar',6,'$uicideboy$','Tyler',false,false),
('lunar',12,'Earl Thomas',null,true,true),
('crown-jewel',1,'Jon Jones','Shane',false,false),
('nova-base',3,'Avatar','Shane',false,false),
('nova-base',4,'Roy Williams',null,true,true),
('nova-base',5,'Bijan Robinson',null,true,true),
('nova-base',6,'Bronny James','Shane',false,false),
('nova-base',7,'Bruce Buffer','Shane',false,false),
('nova-base',9,'Ja''Tavion Sanders',null,true,false),
('nova-base',10,'Joe Rogan','Shane',false,false),
('nova-base',11,'Matt McCusker','Shane',false,false),
('nova-base',12,'MrBeast','Shane',false,false),
('nova-base',13,'Neil deGrasse Tyson','Shane',false,false),
('nova-base',14,'Quandre Diggs',null,true,false),
('nova-base',15,'Shane Gillis','Shane',false,false),
('nova-base',16,'Yusuf Dikeç','Shane',false,false),
('supersonic',1,'Xavier Worthy',null,true,false),
('supersonic',2,'Jamaal Charles',null,true,false),
('supersonic',3,'Jonathon Brooks',null,true,false),
('supersonic',4,'Dwyane Wade','Shane',false,false),
('supersonic',5,'Alexander Volkanovski','Shane',false,false),
('supersonic',6,'Aaron Ross',null,true,false),
('supersonic',7,'Khamzat Chimaev',null,false,false),
('dreamscape',1,'Calvin Johnson','Tyler',false,false),
('dreamscape',5,'Reggie Bush',null,true,true),
('the-one-the-only',1,'Conor McGregor','Shane',false,false),
('the-one-the-only',2,'Jon Jones','Tyler',false,false),
('poster-collection',1,'Texas Longhorns Poster','Personal',false,false),
('poster-collection',2,'Good Will Hunting','Personal',false,false),
('poster-collection',3,'Breaking Bad','Personal',false,false),
('poster-collection',4,'9/11','Shane',false,false),
('poster-collection',5,'UFC 250','Shane',false,false),
('poster-collection',6,'DKR',null,true,false),
('poster-collection',7,'Chandler','Shane',false,false),
('poster-collection',8,'Alex Honnold','Shane',false,false),
('poster-collection',9,'Michael Scott',null,false,false),
('poster-collection',10,'UFC 275: Glover vs. Jiří','Shane',false,false),
('poster-collection',11,'The Other Guys','Shane',false,false),
('guest-edition',1,'Dak Prescott','Tyler',false,false),
('guest-edition',2,'D''Onta Foreman',null,true,false)
    ), actual as (
      select series_slug,subject_number,title,requested_by,personal_release,subject_match
      from public.crowns_cards where release_year=2026 and retired_at is null
    )
    select * from ((select * from expected except select * from actual)
      union all (select * from actual except select * from expected)) differences
  ) then raise exception 'Official December 3 checklist differs from workbook'; end if;
  if not exists (select 1 from public.crowns_cards where title='Glover Teixeira' and series_slug='eclipse-base' and subject_number=8 and retired_at is not null and number_released) then
    raise exception 'Retired Eclipse 008 identity missing'; end if;
  if exists (select 1 from public.crowns_cards where release_year=2026 and retired_at is null and ((series_slug='nova-base' and subject_number in (1,2,8)) or (series_slug='eclipse-base' and subject_number=21))) then
    raise exception 'Reserved or vacated numbers reused'; end if;
  if not exists (select 1 from public.crowns_series where slug='guest-edition' and family='independent' and series_kind='collection') then
    raise exception 'Guest Edition must be independent'; end if;
  if not exists (select 1 from public.crowns_cards where series_slug='lunar' and subject_number=12 and title='Earl Thomas' and subject_match) then
    raise exception 'Earl Thomas official Subject Match missing'; end if;
  if exists (select 1 from public.crowns_cards where (series_slug='nova-base' and subject_number=1) or (series_slug='best-in-the-world' and subject_number=6 and subject_match)) then
    raise exception 'Reserved or unapproved Subject Match was assigned'; end if;
  if not exists (select 1 from public.crowns_series where slug='poster-collection' and rarity='signature') then
    raise exception 'Poster Collection must be signature rarity'; end if;
  if exists (
    with expected(slug,rarity) as (values
      ('classic-base','standard'),('eclipse-base','standard'),('nova-base','standard'),
      ('showcase','signature'),('supersonic','signature'),('poster-collection','signature'),('guest-edition','signature'),('focus','signature'),
      ('immortalized','premium'),('dreamscape','premium'),('best-in-the-world','premium'),('lunar','premium'),
      ('crown-jewel','ultra-rare'),('the-one-the-only','ultra-rare')
    )
    select 1 from expected e left join public.crowns_series s on s.slug=e.slug
      where s.rarity is distinct from e.rarity
  ) then raise exception 'CROWNS approved rarity hierarchy mismatch'; end if;
  if (select count(*) from public.crowns_cards where release_year=2026 and retired_at is null and requested_by='Shane') <> 45
     or (select count(*) from public.crowns_cards where release_year=2026 and retired_at is null and requested_by='Tyler') <> 6
     or (select count(*) from public.crowns_cards where release_year=2026 and retired_at is null and requested_by='Personal') <> 4
  then raise exception 'Christmas allocation mismatch'; end if;
  if (select count(*) from public.crowns_cards where release_year=2027 and retired_at is null) <> 1
     or not exists (select 1 from public.crowns_cards where release_year=2027 and series_slug='focus' and subject_number=1 and title='Max Holloway' and requested_by is null) then
    raise exception '2027 FOCUS debut mismatch'; end if;
  if not exists (select 1 from public.crowns_cards where release_year=2026 and series_slug='crown-jewel' and standard_serial_limit=1) then
    raise exception 'Crown Jewel confirmed 1/1 missing'; end if;
  if not exists (select 1 from public.crowns_series where slug='focus' and family='eclipse' and series_kind='insert') then
    raise exception 'FOCUS family or type mismatch'; end if;
  if not exists (select 1 from storage.buckets where id = 'crowns-card-assets' and public = false) then
    raise exception 'CROWNS assets bucket must be private'; end if;
  if not (select relrowsecurity from pg_class where oid = 'public.crowns_cards'::regclass) then
    raise exception 'CROWNS cards must have row-level security'; end if;

  perform set_config('request.jwt.claim.role','anon',true);
  perform set_config('request.jwt.claim.sub','',true);
  if (public.crowns_access()->>'can_view')::boolean then
    raise exception 'Anonymous visitors can view CROWNS'; end if;

  if v_test is not null then
    perform set_config('request.jwt.claim.role','authenticated',true);
    perform set_config('request.jwt.claim.sub',v_test::text,true);
    if (public.crowns_access()->>'can_view')::boolean then
      raise exception 'TEST account can view CROWNS'; end if;
  end if;

  perform set_config('request.jwt.claim.role','authenticated',true);
  perform set_config('request.jwt.claim.sub',v_owner::text,true);
  if not (public.crowns_access()->>'is_owner')::boolean then
    raise exception 'CODY cannot view the owner-only CROWNS preview'; end if;
end $$;
rollback;
