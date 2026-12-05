-- =====================================================================
-- Migration 5: feed functions v2
-- ---------------------------------------------------------------------
-- Same functions as migration 3, plus:
--   * new place columns (type, hours, website, google links, ...)
--   * photo_items: approved, not hidden photos WITH author credit
--   * unknown (NULL) price / features / group size pass the filters
--   * 'Sea view' and 'Nice view' count as the same thing
-- Postgres can't change a type that functions use, so we drop and recreate.
-- =====================================================================

drop function public.get_place(uuid, double precision, double precision);
drop function public.feed_places(double precision, double precision, text, int, text, text[], text[], text[], int);
drop function public.place_cards(double precision, double precision);
drop type public.place_card;

create type public.place_card as (
  id               uuid,
  name             text,
  kind             text,
  area             text,
  logo_url         text,
  caption          text,
  photos           text[],         -- legacy (kept for old code): direct URLs only
  -- [{ id, url, google_photo_name, author_name, author_url, position }]
  -- The backend turns these into full photo URLs (see src/routes/placeJson.js).
  photo_items      jsonb,
  price_min_kd     numeric,         -- null = unknown
  price_max_kd     numeric,         -- null = unknown
  seating          text,
  tags             text[],
  features         text[],          -- null = unknown
  max_group_size   int,             -- null = unknown
  opening_hours    jsonb,
  lat              double precision,
  lng              double precision,
  distance_km      numeric,
  likes_count      bigint,
  liked_by_me      boolean,
  reviews_count    bigint,
  google_place_id  text,
  type             text,
  rating           numeric,
  review_count     int,
  hours            text,
  website          text,
  google_maps_link text
);

create function public.place_cards(p_lat double precision default null,
                                   p_lng double precision default null)
returns setof public.place_card
language sql stable security invoker set search_path = ''
as $$
  select
    p.id, p.name, p.kind, p.area, p.logo_url, p.caption,
    coalesce((select array_agg(ph.url order by ph.position, ph.id) from public.place_photos ph
               where ph.place_id = p.id and ph.url is not null and ph.approved and not ph.hidden), '{}'::text[]),
    coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', ph.id,
               'url', ph.url,
               'google_photo_name', ph.google_photo_name,
               'author_name', ph.author_name,
               'author_url', ph.author_url,
               'position', ph.position)
             order by ph.position, ph.id)
        from public.place_photos ph
       where ph.place_id = p.id
         and ph.approved and not ph.hidden          -- only curated photos
    ), '[]'::jsonb),
    p.price_min_kd, p.price_max_kd, p.seating, p.tags, p.features,
    p.max_group_size, p.opening_hours,
    extensions.st_y(p.location::extensions.geometry),
    extensions.st_x(p.location::extensions.geometry),
    case
      when p_lat is null or p_lng is null then null
      else round((extensions.st_distance(
             p.location,
             extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography
           ) / 1000)::numeric, 2)
    end,
    public.place_like_count(p.id),
    exists (select 1 from public.likes l where l.place_id = p.id and l.user_id = auth.uid()),
    (select count(*) from public.reviews r where r.place_id = p.id),
    p.google_place_id, p.type, p.rating, p.review_count, p.hours, p.website, p.google_maps_link
  from public.places p;
$$;

-- Matching rules: see API.md. NULL (unknown) price/features/group size PASS.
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
  with wanted as (
    -- 'Sea view' (old name) and 'Nice view' (new name) mean the same thing
    select case
             when p_cafe_types && array['Sea view', 'Nice view']
               then array(select distinct unnest(p_cafe_types || array['Sea view', 'Nice view']))
             else coalesce(p_cafe_types, '{}')
           end as cafe_types
  )
  select c.*
  from public.place_cards(p_lat, p_lng) c, wanted w
  where
    (p_kind = 'both'
      or (p_kind = 'cafes' and c.kind = 'cafe')
      or (p_kind = 'restaurants' and c.kind = 'restaurant'))
    and (p_budget_kd >= 30 or c.price_min_kd is null or c.price_min_kd <= p_budget_kd)
    and (p_seating = 'no_preference' or c.seating = p_seating or c.seating = 'both')
    and (
      (c.kind = 'cafe'       and (cardinality(w.cafe_types) = 0 or c.tags && w.cafe_types))
      or
      (c.kind = 'restaurant' and (cardinality(p_food_types) = 0 or c.tags && p_food_types))
    )
    and (c.features is null or c.features @> coalesce(p_must_haves, '{}'::text[]))
    and (c.max_group_size is null or c.max_group_size >= p_group_size)
  order by c.distance_km asc nulls last, c.name;
$$;

create function public.get_place(p_id uuid,
                                 p_lat double precision default null,
                                 p_lng double precision default null)
returns setof public.place_card
language sql stable security invoker set search_path = ''
as $$
  select * from public.place_cards(p_lat, p_lng) where id = p_id;
$$;

revoke execute on function public.place_cards(double precision, double precision) from public, anon;
revoke execute on function public.feed_places(double precision, double precision, text, int, text, text[], text[], text[], int) from public, anon;
revoke execute on function public.get_place(uuid, double precision, double precision) from public, anon;

grant execute on function public.place_cards(double precision, double precision) to authenticated;
grant execute on function public.feed_places(double precision, double precision, text, int, text, text[], text[], text[], int) to authenticated;
grant execute on function public.get_place(uuid, double precision, double precision) to authenticated;
