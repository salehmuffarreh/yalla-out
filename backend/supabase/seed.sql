-- =====================================================================
-- Seed: 15 FAKE sample places for testing. Not real businesses.
-- Safe to run more than once: it deletes the old samples first
-- (which also deletes their photos, likes and reviews).
-- =====================================================================

delete from public.places where name like 'Sample %';

-- Helper: st_makepoint(LONGITUDE, LATITUDE) — note: longitude comes first!
insert into public.places
  (id, name, kind, area, location, price_min_kd, price_max_kd, seating, tags, features, max_group_size, caption, opening_hours)
values
  -- ---------------- Cafés ----------------
  ('00000000-0000-4000-8000-0000000000c1', 'Sample Café 1', 'cafe', 'Salmiya',
   extensions.st_makepoint(48.0880, 29.3400)::extensions.geography, 1.5, 5, 'both',
   array['Specialty coffee','Sea view','Cozy / aesthetic'],
   array['Wi-Fi','Power outlets','Wheelchair access'], 6,
   'Flat whites with a view of the Gulf ☕🌊', '{"daily": "07:00-23:00"}'),

  ('00000000-0000-4000-8000-0000000000c2', 'Sample Café 2', 'cafe', 'Kuwait City',
   extensions.st_makepoint(47.9900, 29.3790)::extensions.geography, 2, 6, 'indoor',
   array['Study-friendly','Quiet','Specialty coffee'],
   array['Wi-Fi','Power outlets'], 4,
   'Quiet corners, fast Wi-Fi, strong coffee 📚', '{"daily": "08:00-22:00"}'),

  ('00000000-0000-4000-8000-0000000000c3', 'Sample Café 3', 'cafe', 'Hawalli',
   extensions.st_makepoint(48.0250, 29.3400)::extensions.geography, 1, 4, 'indoor',
   array['Desserts','Lively / social','Open late'],
   array['Wi-Fi','Easy parking'], 8,
   'Late-night desserts with the whole gang 🍰', '{"daily": "16:00-03:00"}'),

  ('00000000-0000-4000-8000-0000000000c4', 'Sample Café 4', 'cafe', 'Jahra',
   extensions.st_makepoint(47.6700, 29.3450)::extensions.geography, 0.5, 3, 'outdoor',
   array['Lively / social','Open late'],
   array['Easy parking','Kids area'], 10,
   'Outdoor seating under the lights ✨', '{"daily": "17:00-02:00"}'),

  ('00000000-0000-4000-8000-0000000000c5', 'Sample Café 5', 'cafe', 'Farwaniya',
   extensions.st_makepoint(47.9550, 29.2800)::extensions.geography, 1, 3.5, 'indoor',
   array['Study-friendly','Quiet','Cozy / aesthetic'],
   array['Wi-Fi','Power outlets','Easy parking'], 3,
   'Your new study spot. Plugs at every table 🔌', '{"daily": "07:00-00:00"}'),

  ('00000000-0000-4000-8000-0000000000c6', 'Sample Café 6', 'cafe', 'Ahmadi',
   extensions.st_makepoint(48.0900, 29.0800)::extensions.geography, 2, 7, 'both',
   array['Sea view','Desserts'],
   array['Easy parking','Wheelchair access','Kids area'], 8,
   'Sunset, sea breeze and saffron cake 🌅', '{"daily": "09:00-23:00"}'),

  ('00000000-0000-4000-8000-0000000000c7', 'Sample Café 7', 'cafe', 'Mubarak Al-Kabeer',
   extensions.st_makepoint(48.1000, 29.1900)::extensions.geography, 1.5, 5, 'indoor',
   array['Specialty coffee','Study-friendly','Open late'],
   array['Wi-Fi','Power outlets','Wheelchair access'], 5,
   'V60s until 2am for night owls 🦉', '{"daily": "08:00-02:00"}'),

  ('00000000-0000-4000-8000-0000000000c8', 'Sample Café 8', 'cafe', 'Kuwait City',
   extensions.st_makepoint(47.9700, 29.3720)::extensions.geography, 0, 2, 'outdoor',
   array['Lively / social','Sea view'],
   array['Wi-Fi'], 10,
   'Free community seating by the waterfront — coffee optional 🆓', '{"daily": "06:00-00:00"}'),

  -- ---------------- Restaurants ----------------
  ('00000000-0000-4000-8000-0000000000a1', 'Sample Restaurant 1', 'restaurant', 'Salmiya',
   extensions.st_makepoint(48.0700, 29.3300)::extensions.geography, 5, 15, 'both',
   array['Seafood','Kuwaiti / Arabic'],
   array['Easy parking','Kids area','Wheelchair access','Takes reservations'], 10,
   'Catch of the day, grilled the Kuwaiti way 🐟', '{"daily": "12:00-00:00"}'),

  ('00000000-0000-4000-8000-0000000000a2', 'Sample Restaurant 2', 'restaurant', 'Kuwait City',
   extensions.st_makepoint(47.9800, 29.3700)::extensions.geography, 8, 25, 'indoor',
   array['Steak / grill','Italian'],
   array['Takes reservations','Wheelchair access','Wi-Fi'], 10,
   'Dry-aged steaks and fresh pasta 🥩🍝', '{"daily": "13:00-00:00"}'),

  ('00000000-0000-4000-8000-0000000000a3', 'Sample Restaurant 3', 'restaurant', 'Hawalli',
   extensions.st_makepoint(48.0300, 29.3350)::extensions.geography, 2, 6, 'indoor',
   array['Burgers','Asian'],
   array['Wi-Fi','Easy parking'], 6,
   'Smash burgers meet Korean fried chicken 🍔🍗', '{"daily": "12:00-02:00"}'),

  ('00000000-0000-4000-8000-0000000000a4', 'Sample Restaurant 4', 'restaurant', 'Farwaniya',
   extensions.st_makepoint(47.9650, 29.2750)::extensions.geography, 2, 5, 'indoor',
   array['Indian','Kuwaiti / Arabic'],
   array['Easy parking','Kids area'], 8,
   'Biryani so good you will order twice 🍛', '{"daily": "11:00-00:00"}'),

  ('00000000-0000-4000-8000-0000000000a5', 'Sample Restaurant 5', 'restaurant', 'Jahra',
   extensions.st_makepoint(47.6500, 29.3300)::extensions.geography, 3, 8, 'both',
   array['Kuwaiti / Arabic','Breakfast','Steak / grill'],
   array['Easy parking','Kids area','Takes reservations'], 10,
   'Big family breakfasts and mixed grills 🍳', '{"daily": "06:00-23:00"}'),

  ('00000000-0000-4000-8000-0000000000a6', 'Sample Restaurant 6', 'restaurant', 'Ahmadi',
   extensions.st_makepoint(48.0800, 29.0750)::extensions.geography, 4, 10, 'indoor',
   array['Healthy','Breakfast'],
   array['Wi-Fi','Wheelchair access','Power outlets'], 4,
   'Bowls, smoothies and protein pancakes 🥗', '{"daily": "07:00-22:00"}'),

  ('00000000-0000-4000-8000-0000000000a7', 'Sample Restaurant 7', 'restaurant', 'Mubarak Al-Kabeer',
   extensions.st_makepoint(48.0950, 29.1950)::extensions.geography, 30, 60, 'indoor',
   array['Italian','Seafood'],
   array['Takes reservations','Wheelchair access','Easy parking'], 10,
   'Fine dining: lobster linguine for special nights 🦞', '{"daily": "18:00-00:00"}');

-- Placeholder logo for every sample place (shows the place number as text).
update public.places
   set logo_url = 'https://placehold.co/200x200/png?text=' || replace(replace(name, 'é', 'e'), ' ', '+')
 where name like 'Sample %';

-- 3 placeholder photos per sample place (picsum.photos returns a random
-- but stable picture for each "seed" word).
insert into public.place_photos (place_id, url, position)
select p.id,
       'https://picsum.photos/seed/' || replace(replace(lower(p.name), 'é', 'e'), ' ', '-') || '-' || n || '/800/800',
       n
  from public.places p
 cross join generate_series(0, 2) as n
 where p.name like 'Sample %';
