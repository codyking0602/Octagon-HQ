-- Per-release featured examples use existing owner-only CROWNS series policies.
alter table public.crowns_series add column if not exists featured_card_ids jsonb not null default '{}'::jsonb;
alter table public.crowns_series add constraint crowns_series_featured_card_ids_object check (jsonb_typeof(featured_card_ids) = 'object');
insert into public.crowns_series(slug,name,family,series_kind,rarity,orientation,description,sort_order,active)
values ('four-nations','THE FOUR NATIONS','eclipse','insert','signature','portrait','Five annual honors celebrating athletes who embody the four elements and the balance between them.',23,true)
on conflict (slug) do nothing;
update public.crowns_series set family='nova', sort_order=33 where slug='focus';
update public.crowns_series s set description=v.description from (values
  ('classic-base', 'A timeless tribute to the athletes, icons and personalities that define the CROWNS collection.'),
  ('showcase', 'Celebrating remarkable individuals through iconic imagery and recognition of their defining accomplishments.'),
  ('best-in-the-world', 'Recognizing extraordinary individual performances during a specific year at the pinnacle of their sport.'),
  ('immortalized', 'Preserving legendary careers and unforgettable achievements through cinematic tributes to the greatest of their generation.'),
  ('eclipse-base', 'A bold tribute to individuals distinguished by their presence, character and lasting impact.'),
  ('lunar', 'Celebrating exceptional individuals through the powerful symbolism and mystique of the moon.'),
  ('four-nations', 'Five annual honors celebrating athletes who embody the four elements and the balance between them.'),
  ('crown-jewel', 'An exclusive tribute to extraordinary greatness, reserved for the rarest centerpiece of the collection.'),
  ('nova-base', 'An energetic celebration of individuality, personality and the unexpected.'),
  ('supersonic', 'Celebrating recognizable athletic personalities with larger than life expressions of their identity.'),
  ('dreamscape', 'Reimagining iconic athletes and sporting moments through extraordinary worlds beyond reality.'),
  ('focus', 'Photo-first insert celebrating exceptional sports photography and memorable moments with minimal typography.'),
  ('poster-collection', 'Preserving unforgettable moments, stories and personalities through collectible miniature posters.'),
  ('guest-edition', 'Unique cards created through the vision and personal interests of guest designers.'),
  ('the-one-the-only', 'An exclusive two-card collection honoring the unparalleled legacies of Conor McGregor and Jon Jones.')
) as v(slug,description) where s.slug=v.slug;
