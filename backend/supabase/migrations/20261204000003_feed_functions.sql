-- =====================================================================
-- Migration 3: database functions for the feed and place pages
-- ---------------------------------------------------------------------
-- The backend calls these with supabase.rpc('feed_places', {...}).
-- Doing the filtering + distance sorting INSIDE the database is much
-- faster than downloading every place into Node and filtering there.
-- =====================================================================

-- The shape of one "post" in the feed (one place, ready to display).
create type public.place_card as (
  id              uuid,
  name            text,
  kind            text,
  area            text,
  logo_url        text,
  caption         text,
  photos          text[],        -- photo URLs in carousel order
  price_min_kd    numeric,
  price_max_kd    numeric,
  seating         text,
  tags            text[],
  features        text[],
  max_group_size  int,
  opening_hours   jsonb,
  lat             double precision,
  lng             double precision,
  distance_km     numeric,       -- null when no position was given
  likes_count     bigint,
  liked_by_me     boolean,
  reviews_count   bigint
);

-- ---------------------------------------------------------------------
-- place_like_count: counts ALL likes for a place.
-- "security definer" = runs with the function owner's rights, so it can
-- count rows the caller is not allowed to see (RLS hides other people's
-- likes). It only returns a number, so nobody learns WHO liked.
-- ---------------------------------------------------------------------
create function public.place_like_count(p_place_id uuid)
returns bigint
language sql stable security definer set search_path = ''
as $$
  select count(*) from public.likes where place_id = p_place_id;
$$;

-- ---------------------------------------------------------------------
-- place_cards: every place as a place_card, with distance from (p_lat, p_lng).
-- "security invoker" = runs as the caller, so RLS still applies.
-- ---------------------------------------------------------------------
create function public.place_cards(p_lat double precision default null,
                                   p_lng double precision default null)
returns setof public.place_card
language sql stable security invoker set search_path = ''
as $$
  select
    p.id, p.name, p.kind, p.area, p.logo_url, p.caption,
    coalesce((select array_agg(ph.url order by ph.position)
                from public.place_photos ph
               where ph.place_id = p.id), '{}'::text[]),
    p.price_min_kd, p.price_max_kd, p.seating, p.tags, p.features,
    p.max_group_size, p.opening_hours,
    extensions.st_y(p.location::extensions.geometry),   -- latitude
    extensions.st_x(p.location::extensions.geometry),   -- longitude
    case
      when p_lat is null or p_lng is null then null
      -- ST_Distance on geography returns metres; /1000 -> km
      else round((extensions.st_distance(
             p.location,
             extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography
           ) / 1000)::numeric, 2)
    end,
    public.place_like_count(p.id),
    exists (select 1 from public.likes l where l.place_id = p.id and l.user_id = auth.uid()),
    (select count(*) from public.reviews r where r.place_id = p.id)
  from public.places p;
$$;

-- ---------------------------------------------------------------------
-- feed_places: the places that match a user's survey, closest first.
--
-- Matching rules (also documented in API.md):
--   kind        'cafes' -> cafes only, 'restaurants' -> restaurants only, 'both' -> all
--   budget      place.price_min_kd <= budget  (budget 30 means "30+" = no limit;
--               budget 0 means "free only" = price_min_kd must be 0)
--   seating     'no_preference' matches all; 'indoor'/'outdoor' also match 'both'
--   tags        cafes must share >= 1 tag with cafe_types,
--               restaurants must share >= 1 tag with food_types
--               (an EMPTY list means "no preference" for that kind)
--   must_haves  the place must have ALL of them
--   group_size  place.max_group_size >= group_size
-- ---------------------------------------------------------------------
create function public.feed_places(
  p_lat         double precision,
  p_lng         double precision,
  p_kind        text,
  p_budget_kd   int,
  p_seating     text,
  p_cafe_types  text[],
  p_food_types  text[],
  p_must_haves  text[],
  p_group_size  int
)
returns setof public.place_card
language sql stable security invoker set search_path = ''
as $$
  select c.*
  from public.place_cards(p_lat, p_lng) c
  where
    -- kind
    (p_kind = 'both'
      or (p_kind = 'cafes' and c.kind = 'cafe')
      or (p_kind = 'restaurants' and c.kind = 'restaurant'))
    -- budget
    and (p_budget_kd >= 30 or c.price_min_kd <= p_budget_kd)
    -- seating
    and (p_seating = 'no_preference' or c.seating = p_seating or c.seating = 'both')
    -- at least one matching tag (&& means "arrays overlap")
    and (
      (c.kind = 'cafe'       and (cardinality(p_cafe_types) = 0 or c.tags && p_cafe_types))
      or
      (c.kind = 'restaurant' and (cardinality(p_food_types) = 0 or c.tags && p_food_types))
    )
    -- every must-have (@> means "contains all of")
    and c.features @> coalesce(p_must_haves, '{}'::text[])
    -- group size
    and c.max_group_size >= p_group_size
  order by c.distance_km asc nulls last, c.name;
$$;

-- ---------------------------------------------------------------------
-- get_place: one place card (distance only if a position is given).
-- ---------------------------------------------------------------------
create function public.get_place(p_id uuid,
                                 p_lat double precision default null,
                                 p_lng double precision default null)
returns setof public.place_card
language sql stable security invoker set search_path = ''
as $$
  select * from public.place_cards(p_lat, p_lng) where id = p_id;
$$;

-- ---------------------------------------------------------------------
-- Only logged-in users may call these functions.
-- (Supabase lets everyone call new functions by default, so we revoke.)
-- ---------------------------------------------------------------------
revoke execute on function public.place_like_count(uuid)                        from public, anon;
revoke execute on function public.place_cards(double precision, double precision) from public, anon;
revoke execute on function public.feed_places(double precision, double precision, text, int, text, text[], text[], text[], int) from public, anon;
revoke execute on function public.get_place(uuid, double precision, double precision) from public, anon;

grant execute on function public.place_like_count(uuid)                        to authenticated;
grant execute on function public.place_cards(double precision, double precision) to authenticated;
grant execute on function public.feed_places(double precision, double precision, text, int, text, text[], text[], text[], int) to authenticated;
grant execute on function public.get_place(uuid, double precision, double precision) to authenticated;
