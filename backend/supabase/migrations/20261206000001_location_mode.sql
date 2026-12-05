-- Survey question "Where are we going?" (added by the frontend):
--   'nearby'   = closest to me  (the app sends the phone's location to POST /feed)
--   'area'     = I picked an area (distances from that area's centre)
--   'anywhere' = location doesn't matter (distances from Kuwait City)
-- Old saved surveys become 'area', which is exactly how they behaved before.
alter table public.preferences
  add column location_mode text not null default 'area'
  check (location_mode in ('nearby', 'area', 'anywhere'));
