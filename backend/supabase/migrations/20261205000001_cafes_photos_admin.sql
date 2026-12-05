-- =====================================================================
-- Migration 4: real cafés, Google photos, admin
-- ---------------------------------------------------------------------
-- Adds (never renames) so existing frontend code keeps working.
--   * places: Google/CSV columns + "unknown" values (NULL) for
--     price, features and max group size
--   * place_photos: Google photo name, author credit, approve/hide
--   * profiles.is_admin + public.is_admin() helper
--   * preferences: 'Nice view' accepted next to the old 'Sea view'
-- =====================================================================

-- ---------------------------------------------------------------------
-- places: new columns
-- ---------------------------------------------------------------------
alter table public.places
  add column google_place_id  text unique,     -- Google Place ID (storing it is allowed forever)
  add column type             text,            -- from the CSV: 'Specialty', 'Chain (kept)', 'View spot'
  add column rating           numeric(2, 1),   -- kept EMPTY for now (Google content may not be stored)
  add column review_count     int,             -- kept EMPTY for now (same reason)
  add column hours            text,            -- opening hours as plain text, e.g. '7 AM–11 PM'
  add column website          text,            -- website or Instagram link
  add column google_maps_link text;            -- link to the place on Google Maps

-- NULL now means "we don't know yet". The feed lets unknown values pass.
alter table public.places
  alter column price_min_kd   drop not null,
  alter column price_max_kd   drop not null,
  alter column max_group_size drop not null,
  alter column features       drop not null,
  alter column features       drop default;   -- new rows: unknown unless you say otherwise

-- ---------------------------------------------------------------------
-- place_photos: Google photos + curation
-- ---------------------------------------------------------------------
alter table public.place_photos
  alter column url drop not null,                    -- Google photos have no fixed URL
  add column google_photo_name text unique,          -- e.g. places/ChIJ.../photos/AXCi...
  add column author_name       text,                 -- MUST be shown: "Photo: <author_name>"
  add column author_url        text,                 -- link for the author's name
  add column width_px          int,
  add column height_px         int,
  add column approved          boolean not null default true,
  add column hidden            boolean not null default false,
  add column fetched_at        timestamptz not null default now(),
  add constraint place_photos_has_source check (url is not null or google_photo_name is not null);

-- Existing (sample) photos were added with approved = true above.
-- From now on new photos start NOT approved (the fetch script approves the first 5).
alter table public.place_photos alter column approved set default false;

-- Reordering photos needs two photos to briefly share a position,
-- so the old "one photo per position" rule goes; order is (position, id).
alter table public.place_photos drop constraint place_photos_place_id_position_key;
create index place_photos_place_idx on public.place_photos (place_id, position);

-- ---------------------------------------------------------------------
-- profiles.is_admin
-- ---------------------------------------------------------------------
alter table public.profiles add column is_admin boolean not null default false;

-- Users may still rename themselves, but may NOT make themselves admin:
-- they can only update the "name" column.
revoke update on public.profiles from authenticated, anon;
grant update (name) on public.profiles to authenticated;

-- Is the current user an admin? (security definer so it can read the flag
-- regardless of RLS; returns only true/false.)
create function public.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false);
$$;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- ---------------------------------------------------------------------
-- place_photos security: normal users see approved + not hidden photos;
-- admins see and edit everything.
-- ---------------------------------------------------------------------
drop policy "place_photos: logged-in users can read" on public.place_photos;

create policy "place_photos: users see approved, admins see all"
  on public.place_photos for select to authenticated
  using ((approved and not hidden) or public.is_admin());

create policy "place_photos: admins can update"
  on public.place_photos for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- The public photo proxy (GET /photos/...) has no logged-in user, because
-- <img> tags can't send a login token. It only serves photo names that
-- exist in OUR database, so nobody can use our Google key for other photos.
create function public.photo_name_known(p_name text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.place_photos where google_photo_name = p_name);
$$;
revoke execute on function public.photo_name_known(text) from public;
grant execute on function public.photo_name_known(text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- preferences: 'Nice view' replaces 'Sea view' (both accepted for now)
-- ---------------------------------------------------------------------
alter table public.preferences drop constraint preferences_cafe_types_check;
alter table public.preferences add constraint preferences_cafe_types_check check (cafe_types <@ array[
  'Study-friendly', 'Quiet', 'Specialty coffee', 'Desserts',
  'Cozy / aesthetic', 'Lively / social', 'Open late', 'Nice view', 'Sea view']);
