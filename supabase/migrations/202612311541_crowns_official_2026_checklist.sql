-- Official 2026 release, from CROWNS_2026_Official_Checklist_Final.xlsx.
-- Historical source rows are intentionally untouched. Keep all owner-only policies.
alter table public.crowns_cards add column release_year integer check (release_year >= 2026),
 add column subject_number integer check (subject_number > 0),
 add column subject_match boolean not null default false,
 add column personal_release boolean not null default false;
alter table public.crowns_cards add constraint crowns_official_number_required check (
 (release_year is null and subject_number is null and not subject_match) or
 (release_year is not null and subject_number is not null and series_slug is not null));
create unique index crowns_permanent_series_number on public.crowns_cards(series_slug,subject_number) where subject_number is not null;
create temp table crowns_2026_seed(series_slug text, subject_number integer, display_name text, existing_name text, subject_match boolean, qty integer, recipient text, personal boolean);
insert into crowns_2026_seed values
('classic-base',1,'Aaron Harris','Aaron Harris',false,1,null,true),
('classic-base',2,'Abraham Lincoln','Abraham Lincoln',false,1,'Shane',false),
('classic-base',3,'Alex Rodriguez','Alex Rodriguez',true,1,null,true),
('classic-base',4,'Bob Ross','Bob Ross',false,1,'Shane',false),
('classic-base',5,'Caitlin Clark','Caitlyn Clark rookie',false,1,'Shane',false),
('classic-base',6,'Chris Kyle','Chris Kyle',false,1,'Shane',false),
('classic-base',7,'Donald Trump','Donald Trump',false,1,'Shane',false),
('classic-base',8,'Jordan Shipley','Jordan Shipley',true,1,null,true),
('classic-base',9,'Jackson Jeffcoat','Jackson Jeffcoat',false,1,null,true),
('classic-base',10,'Jaylan Ford','Jaylan Ford',false,1,null,true),
('classic-base',11,'Jocko Willink','Joko',false,1,'Shane',false),
('classic-base',12,'Colt McCoy','Colt McCoy',true,1,null,true),
('classic-base',13,'Kelvin Banks','Kelvin Banks',false,1,null,true),
('classic-base',14,'Mack Brown','Mack Brown',false,1,null,true),
('classic-base',15,'Malcolm Brown','Malcolm Brown',false,1,null,true),
('classic-base',16,'Michael Taaffe','Michael Taaffe',false,1,null,true),
('classic-base',17,'Phil Taylor','Phil Taylor',false,1,'Shane',false),
('classic-base',18,'Sam Acho','Sam Acho',false,1,null,true),
('classic-base',19,'Sam Sulek','Sam Sulek',false,1,'Tyler',false),
('classic-base',20,'Samuel Cosmi','Samuel Cosmi',false,1,null,true),
('showcase',1,'Quinn Ewers','Quinn Ewers',false,1,null,true),
('showcase',2,'Cedric Benson','Cedric Benson',false,1,null,true),
('showcase',3,'D''Onta Foreman','D''Onta Foreman',false,1,null,true),
('showcase',4,'Jahdae Barron','Jahdae Barron',false,1,null,true),
('showcase',5,'Dwyane Wade','Dwyane Wade',false,1,'Shane',false),
('showcase',6,'Alex Pereira','Alex Pereira',false,2,'Shane',true),
('showcase',7,'Michael Huff','Michael Huff',false,1,null,true),
('showcase',8,'Daniel Cormier','Daniel Cormier',false,1,'Shane',false),
('showcase',9,'Valentina Shevchenko','Valentina Shevchenko',false,1,'Shane',false),
('showcase',10,'T''Vondre Sweat','T''Vondre Sweat',false,1,null,true),
('showcase',11,'Shane King','Shane King',false,1,'Shane',false),
('best-in-the-world',1,'Georges St-Pierre','Georges St-Pierre',false,1,'Shane',false),
('best-in-the-world',2,'Khabib Nurmagomedov','Khabib Nurmagomedov',false,2,'Shane',true),
('best-in-the-world',3,'Tiger Woods','Tiger Woods',false,1,'Shane',false),
('best-in-the-world',6,'LeBron James','LeBron James',false,1,'Personal',true),
('immortalized',1,'Vince Young','Vince Young',false,1,null,true),
('eclipse-base',1,'Alfred Collins','Alfred Collins',false,1,null,true),
('eclipse-base',2,'Barack Obama','Obama',false,1,'Shane',false),
('eclipse-base',3,'Byron Murphy','Byron Murphy',false,1,null,true),
('eclipse-base',4,'David Goggins','David Goggins',false,1,'Shane',false),
('eclipse-base',5,'Deshon Elliott','Deshon Elliott',false,1,null,true),
('eclipse-base',6,'Dez Bryant','Dez Bryant',false,1,'Tyler',false),
('eclipse-base',7,'George Washington','George Washington',false,1,'Shane',false),
('eclipse-base',8,'Glover Teixeira','Glover Teixeira',false,1,'Shane',false),
('eclipse-base',9,'Jon Anik','Jon Annik',false,1,'Shane',false),
('eclipse-base',10,'Jon Jones','Jon Jones',false,1,'Shane',false),
('eclipse-base',11,'Derrick Johnson','Derrick Johnson',true,1,null,true),
('eclipse-base',12,'Jordan Hicks','Jordan Hicks',false,1,null,true),
('eclipse-base',13,'Joseph Ossai','Joseph Ossai',false,1,null,true),
('eclipse-base',14,'Kenny Vaccaro','Kenny Vacarro',false,1,null,true),
('eclipse-base',15,'Marcus Luttrell','Marcus Lattrell',false,1,'Shane',false),
('eclipse-base',16,'Michael Griffin','Michael Griffin',false,1,null,true),
('eclipse-base',17,'Nathan Vasher','Nathan Vasher',false,1,null,true),
('eclipse-base',18,'Poona Ford','Poona Ford',false,1,null,true),
('eclipse-base',19,'Roy Miller','Roy Miller',false,1,null,true),
('eclipse-base',20,'Sergio Kindle','Sergio Kindle',false,1,null,true),
('lunar',1,'Anderson Silva','Anderson Silva',false,2,'Shane',true),
('lunar',2,'Brian Orakpo','Brian Orakpo',false,1,null,true),
('lunar',3,'Amanda Nunes','Amanda Nunes',false,1,'Shane',false),
('lunar',4,'Anthony Hill Jr.','Anthony Hill',false,1,null,true),
('lunar',5,'Cameron Hanes','Cam Haynes',false,1,'Shane',false),
('lunar',6,'$uicideboy$','Suicideboys',false,1,'Tyler',false),
('lunar',12,'Earl Thomas','Earl Thomas',true,1,null,true),
('crown-jewel',1,'Jon Jones','Jon Jones',false,1,'Shane',false),
('nova-base',2,'Allen Gamble','Allen Gamble',false,1,'Shane',false),
('nova-base',3,'Avatar','Avatar',false,1,'Shane',false),
('nova-base',4,'Roy Williams','Roy Williams',true,1,null,true),
('nova-base',5,'Bijan Robinson','Bijan Robinson',true,1,null,true),
('nova-base',6,'Bronny James','Bronny James',false,1,'Shane',false),
('nova-base',7,'Bruce Buffer','Bruce Buffer',false,1,'Shane',false),
('nova-base',8,'Chico','Chico',false,1,'Shane',false),
('nova-base',9,'Ja''Tavion Sanders','Ja''Tavion Sanders',false,1,null,true),
('nova-base',10,'Joe Rogan','Joe Rogan',false,1,'Shane',false),
('nova-base',11,'Matt McCusker','Matt Mccusker',false,1,'Shane',false),
('nova-base',12,'MrBeast','Mr. Beast',false,1,'Shane',false),
('nova-base',13,'Neil deGrasse Tyson','Neil Degrass Tyson',false,1,'Shane',false),
('nova-base',14,'Quandre Diggs','Quandre Diggs',false,1,null,true),
('nova-base',15,'Shane Gillis','Shane Gillis',false,1,'Shane',false),
('nova-base',16,'Yusuf Dikeç','Olympian gun guy',false,1,'Shane',false),
('supersonic',1,'Xavier Worthy','Xavier Worthy',false,1,null,true),
('supersonic',2,'Jamaal Charles','Jamaal Charles',false,1,null,true),
('supersonic',3,'Jonathon Brooks','Jonathon Brooks',false,1,null,true),
('supersonic',4,'Dwyane Wade','Dwyane Wade',false,1,'Shane',false),
('supersonic',5,'Alexander Volkanovski','Alexander Volkanovski',false,1,'Shane',false),
('supersonic',6,'Aaron Ross','Aaron Ross',false,1,null,true),
('dreamscape',1,'Calvin Johnson','Calvin Johnson',false,1,'Tyler',false),
('dreamscape',5,'Reggie Bush','Reggie Bush',true,1,null,true),
('the-one-the-only',1,'Conor McGregor','Conor McGregor',false,1,'Shane',false),
('the-one-the-only',2,'Jon Jones','Jon Jones',false,1,'Tyler',false),
('poster-collection',1,'Texas Longhorns Poster','Texas Longhorns Poster',false,1,'Personal',false),
('poster-collection',2,'Good Will Hunting','Good Will Hunting',false,1,'Personal',false),
('poster-collection',3,'Breaking Bad','Breaking Bad',false,1,'Personal',false),
('poster-collection',4,'9/11','9/11',false,1,'Shane',false),
('poster-collection',5,'UFC 250','UFC 250',false,1,'Shane',false),
('poster-collection',6,'DKR','DKR',false,1,null,true),
('poster-collection',7,'Chandler','Chandler',false,1,'Shane',false),
('poster-collection',8,'Alex Honnold','Alex Hommuld',false,1,'Shane',false),
('poster-collection',9,'Protect Our Parks','Protect Our Parks',false,1,'Shane',false),
('poster-collection',10,'UFC 275: Glover vs. Jiří','Glover-Jiri',false,1,'Shane',false);
insert into public.crowns_subjects(name)
select distinct existing_name from crowns_2026_seed on conflict(name) do nothing;
insert into public.crowns_cards(subject_id,series_slug,title,source_sheet,classification,requested_by,status,legacy,legacy_reason,intended_print_qty,release_year,subject_number,subject_match,personal_release)
select s.id,r.series_slug,r.display_name,'2026 Checklist',
 (select c.classification from public.crowns_cards c where c.subject_id=s.id and c.classification is not null order by c.id limit 1),
 r.recipient,case when r.recipient is not null then 'designing' else 'planned' end,
 (r.series_slug='showcase' and r.display_name='Dwyane Wade') or (r.series_slug='eclipse-base' and r.display_name='Jon Jones'),
 case when r.series_slug='showcase' and r.display_name='Dwyane Wade' then '2006 Finals' when r.series_slug='eclipse-base' and r.display_name='Jon Jones' then 'Heavyweight' end,
 r.qty,2026,r.subject_number,r.subject_match,r.personal
from crowns_2026_seed r join public.crowns_subjects s on s.name=r.existing_name;
update public.crowns_cards set notes='Rookie card' where release_year=2026 and series_slug='classic-base' and subject_number=5;
insert into public.crowns_variants(card_id,name,variant_kind,team_color_match,serial_limit,signature_one_of_one,notes)
select c.id,v.name,'parallel',v.color_match,v.serial_limit,v.serial_limit is not null and v.serial_limit=1,v.notes
from (values
('immortalized',1,'Gold',false,null::integer,'Locked treatment; edition size not specified'),
('lunar',6,'Blue Moon',false,1,'Exclusive Lunar parallel; planned physical 1/1'),
('best-in-the-world',6,'Miami Red',true,1,'Owner concept approved; production details pending. Subject 006 is not an approved Subject Match.'),
('nova-base',15,'Gold border',false,null::integer,'Later project decision; not confirmed numbered')
) v(series_slug,subject_number,name,color_match,serial_limit,notes)
join public.crowns_cards c on c.series_slug=v.series_slug and c.subject_number=v.subject_number;
insert into public.crowns_variants(card_id,name,variant_kind,notes)
select id,'Numbered edition','special','1/4 requested; later project decision, not confirmed print run' from public.crowns_cards where series_slug='supersonic' and subject_number=1;
drop table crowns_2026_seed;
create or replace function public.crowns_preserve_official_number() returns trigger language plpgsql set search_path='' as $crowns_number$
begin
 if old.subject_number is not null and (new.subject_number is distinct from old.subject_number or new.release_year is distinct from old.release_year or new.series_slug is distinct from old.series_slug or new.subject_id is distinct from old.subject_id) then
 raise exception 'Official CROWNS subject identity, series, number and year are permanent';
 end if;
 return new;
end;
$crowns_number$;
create trigger crowns_preserve_number before update on public.crowns_cards for each row execute function public.crowns_preserve_official_number();
notify pgrst, 'reload schema';
