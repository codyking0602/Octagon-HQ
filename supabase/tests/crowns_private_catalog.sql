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
  if (select count(*) from public.crowns_cards where release_year=2026 and retired_at is null) <> 100
    or (select sum(intended_print_qty) from public.crowns_cards where release_year=2026 and retired_at is null) <> 103
    or (select count(*) from public.crowns_cards where release_year=2026 and retired_at is null and subject_match) <> 8
    or (select count(*) from public.crowns_cards where release_year=2026 and retired_at is null and requested_by is not null) <> 55
    or (select count(*) from public.crowns_cards where release_year=2026 and retired_at is null and personal_release) <> 49 then
    raise exception 'Official 2026 checklist totals do not reconcile'; end if;
  -- Exact corrected workbook rows, including recipient, quantity and match flags.
  if exists (
    with expected(series_slug,subject_number,title,requested_by,intended_print_qty,personal_release,subject_match) as (values
('classic-base',1,'Aaron Harris',null,1,true,false),
('classic-base',2,'Abraham Lincoln','Shane',1,false,false),
('classic-base',3,'Alex Rodriguez',null,1,true,true),
('classic-base',4,'Bob Ross','Shane',1,false,false),
('classic-base',5,'Caitlin Clark','Shane',1,false,false),
('classic-base',6,'Chris Kyle','Shane',1,false,false),
('classic-base',7,'Donald Trump','Shane',1,false,false),
('classic-base',8,'Jordan Shipley',null,1,true,true),
('classic-base',9,'Jackson Jeffcoat',null,1,true,false),
('classic-base',10,'Jaylan Ford',null,1,true,false),
('classic-base',11,'Jocko Willink','Shane',1,false,false),
('classic-base',12,'Colt McCoy',null,1,true,true),
('classic-base',13,'Kelvin Banks',null,1,true,false),
('classic-base',14,'Mack Brown',null,1,true,false),
('classic-base',15,'Malcolm Brown',null,1,true,false),
('classic-base',16,'Michael Taaffe',null,1,true,false),
('classic-base',17,'Phil Taylor','Shane',1,false,false),
('classic-base',18,'Sam Acho',null,1,true,false),
('classic-base',19,'Sam Sulek','Tyler',1,false,false),
('classic-base',20,'Samuel Cosmi',null,1,true,false),
('showcase',1,'Quinn Ewers',null,1,true,false),
('showcase',2,'Cedric Benson',null,1,true,false),
('showcase',3,'D''Onta Foreman',null,1,true,false),
('showcase',4,'Jahdae Barron',null,1,true,false),
('showcase',5,'Dwyane Wade','Shane',1,false,false),
('showcase',6,'Alex Pereira','Shane',2,true,false),
('showcase',7,'Michael Huff',null,1,true,false),
('showcase',8,'Daniel Cormier','Shane',1,false,false),
('showcase',9,'Valentina Shevchenko','Shane',1,false,false),
('showcase',10,'T''Vondre Sweat',null,1,true,false),
('showcase',11,'Shane King','Shane',1,false,false),
('showcase',12,'Protect Our Parks','Shane',1,false,false),
('best-in-the-world',1,'Georges St-Pierre','Shane',1,false,false),
('best-in-the-world',2,'Khabib Nurmagomedov','Shane',2,true,false),
('best-in-the-world',3,'Tiger Woods','Shane',1,false,false),
('best-in-the-world',6,'LeBron James','Personal',1,true,false),
('immortalized',1,'Vince Young',null,1,true,false),
('eclipse-base',1,'Alfred Collins',null,1,true,false),
('eclipse-base',2,'Barack Obama','Shane',1,false,false),
('eclipse-base',3,'Byron Murphy',null,1,true,false),
('eclipse-base',4,'David Goggins','Shane',1,false,false),
('eclipse-base',5,'Deshon Elliott',null,1,true,false),
('eclipse-base',6,'Dez Bryant','Tyler',1,false,false),
('eclipse-base',7,'George Washington','Shane',1,false,false),
('eclipse-base',9,'Jon Anik','Shane',1,false,false),
('eclipse-base',10,'Jon Jones','Shane',1,false,false),
('eclipse-base',11,'Derrick Johnson',null,1,true,true),
('eclipse-base',12,'Jordan Hicks',null,1,true,false),
('eclipse-base',13,'Joseph Ossai',null,1,true,false),
('eclipse-base',14,'Kenny Vaccaro',null,1,true,false),
('eclipse-base',15,'Marcus Luttrell','Shane',1,false,false),
('eclipse-base',16,'Michael Griffin',null,1,true,false),
('eclipse-base',17,'Nathan Vasher',null,1,true,false),
('eclipse-base',18,'Poona Ford',null,1,true,false),
('eclipse-base',19,'Roy Miller',null,1,true,false),
('eclipse-base',20,'Sergio Kindle',null,1,true,false),
('eclipse-base',21,'Chico','Shane',1,false,false),
('lunar',1,'Anderson Silva','Shane',2,true,false),
('lunar',2,'Brian Orakpo',null,1,true,false),
('lunar',3,'Amanda Nunes','Shane',1,false,false),
('lunar',4,'Anthony Hill Jr.',null,1,true,false),
('lunar',5,'Cameron Hanes','Shane',1,false,false),
('lunar',6,'$uicideboy and subject_number=12 and title='Earl Thomas' and subject_match) then
    raise exception 'Earl Thomas official Subject Match missing'; end if;
  if exists (select 1 from public.crowns_cards where (series_slug='nova-base' and subject_number=1) or (series_slug='best-in-the-world' and subject_number=6 and subject_match)) then
    raise exception 'Reserved or unapproved Subject Match was assigned'; end if;
  if not exists (select 1 from public.crowns_series where slug='poster-collection' and rarity='signature') then
    raise exception 'Poster Collection must be signature rarity'; end if;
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
,'Tyler',1,false,false),
('lunar',12,'Earl Thomas',null,1,true,true),
('crown-jewel',1,'Jon Jones','Shane',1,false,false),
('nova-base',3,'Avatar','Shane',1,false,false),
('nova-base',4,'Roy Williams',null,1,true,true),
('nova-base',5,'Bijan Robinson',null,1,true,true),
('nova-base',6,'Bronny James','Shane',1,false,false),
('nova-base',7,'Bruce Buffer','Shane',1,false,false),
('nova-base',9,'Ja''Tavion Sanders',null,1,true,false),
('nova-base',10,'Joe Rogan','Shane',1,false,false),
('nova-base',11,'Matt McCusker','Shane',1,false,false),
('nova-base',12,'MrBeast','Shane',1,false,false),
('nova-base',13,'Neil deGrasse Tyson','Shane',1,false,false),
('nova-base',14,'Quandre Diggs',null,1,true,false),
('nova-base',15,'Shane Gillis','Shane',1,false,false),
('nova-base',16,'Yusuf Dikeç','Shane',1,false,false),
('supersonic',1,'Xavier Worthy',null,1,true,false),
('supersonic',2,'Jamaal Charles',null,1,true,false),
('supersonic',3,'Jonathon Brooks',null,1,true,false),
('supersonic',4,'Dwyane Wade','Shane',1,false,false),
('supersonic',5,'Alexander Volkanovski','Shane',1,false,false),
('supersonic',6,'Aaron Ross',null,1,true,false),
('dreamscape',1,'Calvin Johnson','Tyler',1,false,false),
('dreamscape',5,'Reggie Bush',null,1,true,true),
('the-one-the-only',1,'Conor McGregor','Shane',1,false,false),
('the-one-the-only',2,'Jon Jones','Tyler',1,false,false),
('poster-collection',1,'Texas Longhorns Poster','Personal',1,false,false),
('poster-collection',2,'Good Will Hunting','Personal',1,false,false),
('poster-collection',3,'Breaking Bad','Personal',1,false,false),
('poster-collection',4,'9/11','Shane',1,false,false),
('poster-collection',5,'UFC 250','Shane',1,false,false),
('poster-collection',6,'DKR',null,1,true,false),
('poster-collection',7,'Chandler','Shane',1,false,false),
('poster-collection',8,'Alex Honnold','Shane',1,false,false),
('poster-collection',10,'UFC 275: Glover vs. Jiří','Shane',1,false,false),
('poster-collection',11,'The Other Guys','Shane',1,false,false),
('guest-edition',1,'Dak Prescott','Tyler',1,false,false),
('guest-edition',2,'D''Onta Foreman',null,1,true,false)
    ), actual as (
      select series_slug,subject_number,title,requested_by,intended_print_qty,personal_release,subject_match
      from public.crowns_cards where release_year=2026 and retired_at is null
    )
    select * from ((select * from expected except select * from actual)
      union all (select * from actual except select * from expected)) differences
  ) then raise exception 'Official December 2 checklist differs from workbook'; end if;
  if not exists (select 1 from public.crowns_cards where title='Glover Teixeira' and series_slug='eclipse-base' and subject_number=8 and retired_at is not null) then
    raise exception 'Retired Eclipse 008 identity missing'; end if;
  if exists (select 1 from public.crowns_cards where release_year=2026 and retired_at is null and ((series_slug='nova-base' and subject_number in (1,2,8)) or (series_slug='poster-collection' and subject_number=9))) then
    raise exception 'Reserved or vacated numbers reused'; end if;
  if not exists (select 1 from public.crowns_series where slug='guest-edition' and family='independent' and series_kind='collection') then
    raise exception 'Guest Edition must be independent'; end if;
  if not exists (select 1 from public.crowns_cards where series_slug='lunar' and subject_number=12 and title='Earl Thomas' and subject_match) then
    raise exception 'Earl Thomas official Subject Match missing'; end if;
  if exists (select 1 from public.crowns_cards where (series_slug='nova-base' and subject_number=1) or (series_slug='best-in-the-world' and subject_number=6 and subject_match)) then
    raise exception 'Reserved or unapproved Subject Match was assigned'; end if;
  if not exists (select 1 from public.crowns_series where slug='poster-collection' and rarity='signature') then
    raise exception 'Poster Collection must be signature rarity'; end if;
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
