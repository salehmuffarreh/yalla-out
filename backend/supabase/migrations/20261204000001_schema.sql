-- =====================================================================
-- Migration 1: tables
-- ---------------------------------------------------------------------
-- Creates every table Yalla Out needs. The CHECK constraints are a
-- second safety net: the Express backend validates input first, but if
-- anything slips through, the database itself refuses bad values.
-- =====================================================================

-- PostGIS adds the "geography" type and distance functions (ST_Distance).
create extension if not exists postgis with schema extensions;

-- ---------------------------------------------------------------------
-- profiles: one row per user. id is the same id Supabase Auth gives
-- the user, so we can join auth users <-> profiles.
-- ---------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  name        text not null default '' check (char_length(name) <= 100),
  created_at  timestamptz not null default now()
);

-- Automatically create a profile whenever someone signs up.
-- The name comes from the sign-up "metadata" ({ name: "..." }) if given.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, name)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'name', ''), 100));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- preferences: the survey answers. One row per user (user_id is the
-- primary key, so a second save just updates the same row).
-- ---------------------------------------------------------------------
create table public.preferences (
  user_id     uuid primary key references public.profiles (id) on delete cascade,
  kind        text not null check (kind in ('cafes', 'restaurants', 'both')),
  budget_kd   int  not null check (budget_kd between 0 and 30),   -- 0 = free only, 30 = 30+
  area        text not null check (area in (
                'Jahra', 'Kuwait City', 'Salmiya', 'Hawalli',
                'Farwaniya', 'Ahmadi', 'Mubarak Al-Kabeer')),
  seating     text not null check (seating in ('indoor', 'outdoor', 'no_preference')),
  cafe_types  text[] not null default '{}' check (cafe_types <@ array[
                'Study-friendly', 'Quiet', 'Specialty coffee', 'Desserts',
                'Cozy / aesthetic', 'Lively / social', 'Open late', 'Sea view']),
  food_types  text[] not null default '{}' check (food_types <@ array[
                'Kuwaiti / Arabic', 'Burgers', 'Asian', 'Italian', 'Indian',
                'Seafood', 'Healthy', 'Breakfast', 'Steak / grill']),
  group_size  int  not null check (group_size between 1 and 10),   -- 1 = just me, 10 = 10+
  must_haves  text[] not null default '{}' check (must_haves <@ array[
                'Wi-Fi', 'Power outlets', 'Easy parking', 'Kids area',
                'Wheelchair access', 'Takes reservations']),
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- places: cafés and restaurants.
-- location is a PostGIS "geography" point (longitude, latitude) so we
-- can measure real distances in metres.
-- ---------------------------------------------------------------------
create table public.places (
  id              uuid primary key default gen_random_uuid(),
  name            text not null,
  kind            text not null check (kind in ('cafe', 'restaurant')),
  area            text not null check (area in (
                    'Jahra', 'Kuwait City', 'Salmiya', 'Hawalli',
                    'Farwaniya', 'Ahmadi', 'Mubarak Al-Kabeer')),
  location        extensions.geography(point, 4326) not null,
  price_min_kd    numeric(6, 2) not null check (price_min_kd >= 0),
  price_max_kd    numeric(6, 2) not null check (price_max_kd >= price_min_kd),
  seating         text not null check (seating in ('indoor', 'outdoor', 'both')),
  tags            text[] not null default '{}',   -- same words as cafe_types / food_types
  features        text[] not null default '{}',   -- same words as must_haves
  max_group_size  int  not null check (max_group_size >= 1),
  caption         text not null default '',
  logo_url        text,
  opening_hours   jsonb not null default '{}'::jsonb,
  created_at      timestamptz not null default now()
);

-- A spatial index makes "closest first" fast even with many places.
create index places_location_idx on public.places using gist (location);

-- ---------------------------------------------------------------------
-- place_photos: the Instagram-style carousel for each place.
-- ---------------------------------------------------------------------
create table public.place_photos (
  id        uuid primary key default gen_random_uuid(),
  place_id  uuid not null references public.places (id) on delete cascade,
  url       text not null,
  position  int  not null default 0,
  unique (place_id, position)
);

-- ---------------------------------------------------------------------
-- likes: a user can like a place once (the primary key makes the pair unique).
-- ---------------------------------------------------------------------
create table public.likes (
  user_id     uuid not null references public.profiles (id) on delete cascade,
  place_id    uuid not null references public.places (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (user_id, place_id)
);
create index likes_place_idx on public.likes (place_id);

-- ---------------------------------------------------------------------
-- reviews: shown like Instagram comments.
-- ---------------------------------------------------------------------
create table public.reviews (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  place_id    uuid not null references public.places (id) on delete cascade,
  text        text not null check (char_length(trim(text)) between 1 and 1000),
  created_at  timestamptz not null default now()
);
create index reviews_place_idx on public.reviews (place_id, created_at desc);
