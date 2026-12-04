-- =====================================================================
-- Migration 2: Row Level Security (RLS)
-- ---------------------------------------------------------------------
-- RLS = per-row rules enforced by the database itself.
-- Once RLS is ON for a table, NOTHING is allowed unless a policy says so.
--
-- "to authenticated"  -> only logged-in users (not anonymous visitors)
-- auth.uid()          -> the id of the user making the request
-- using (...)         -> which existing rows you may see / change / delete
-- with check (...)    -> what new or updated rows must look like
-- =====================================================================

alter table public.profiles     enable row level security;
alter table public.preferences  enable row level security;
alter table public.places       enable row level security;
alter table public.place_photos enable row level security;
alter table public.likes        enable row level security;
alter table public.reviews      enable row level security;

-- ---------- profiles ----------
-- Names are shown next to reviews, so logged-in users can read all profiles.
create policy "profiles: logged-in users can read"
  on public.profiles for select to authenticated using (true);

create policy "profiles: users update their own"
  on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- ---------- preferences (survey answers): private to each user ----------
create policy "preferences: read own"
  on public.preferences for select to authenticated using (user_id = auth.uid());

create policy "preferences: insert own"
  on public.preferences for insert to authenticated with check (user_id = auth.uid());

create policy "preferences: update own"
  on public.preferences for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "preferences: delete own"
  on public.preferences for delete to authenticated using (user_id = auth.uid());

-- ---------- places + photos: read-only for logged-in users ----------
-- (Nobody can add/edit places through the API; you add them in the
--  Supabase dashboard or with SQL, which bypasses RLS.)
create policy "places: logged-in users can read"
  on public.places for select to authenticated using (true);

create policy "place_photos: logged-in users can read"
  on public.place_photos for select to authenticated using (true);

-- ---------- likes ----------
-- You can only see YOUR OWN like rows (so nobody can list who liked what).
-- Like COUNTS are still public: they come from the place_like_count()
-- function in migration 3, which is allowed to count every row.
create policy "likes: read own"
  on public.likes for select to authenticated using (user_id = auth.uid());

create policy "likes: like as yourself"
  on public.likes for insert to authenticated with check (user_id = auth.uid());

create policy "likes: unlike your own"
  on public.likes for delete to authenticated using (user_id = auth.uid());

-- ---------- reviews ----------
create policy "reviews: logged-in users can read"
  on public.reviews for select to authenticated using (true);

create policy "reviews: write as yourself"
  on public.reviews for insert to authenticated with check (user_id = auth.uid());

create policy "reviews: edit your own"
  on public.reviews for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "reviews: delete your own"
  on public.reviews for delete to authenticated using (user_id = auth.uid());
