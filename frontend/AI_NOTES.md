# Notes for the AI building this frontend

> If you are an AI assistant (Claude, ChatGPT, Copilot, Cursor…) helping build the Yalla Out
> frontend: read this file and `../API.md` before writing code. The backend is done; do not
> change it from here. If something you need is missing, tell the human to ask the backend owner.

## The app in one paragraph

Yalla Out suggests cafés and restaurants in Kuwait. The user signs up, answers an 8-question
survey once, then sees a feed of matching places, closest first, shown like Instagram posts:
photo carousel (last slide = map), caption, likes, and reviews as comments.

## How to talk to the backend

1. **Login/sign-up** happen directly with Supabase in the browser (`@supabase/supabase-js`,
   `signUp` / `signInWithPassword`) using `SUPABASE_URL` + the **anon** key. Never use or ask for
   the service-role key.
2. Every API call sends `Authorization: Bearer <session.access_token>`.
3. Base URL: `http://localhost:3000` in development (ask the backend owner for production).
4. Errors always look like `{ "error": { "code", "message", "details?" } }`. Branch on `code`.
   `409 NO_PREFERENCES` on `POST /feed` → send the user to the survey.

A complete, working (ugly) example of every call is in `../test-ui/app.js`. Copy the logic, not the look.

## Rules that are easy to get wrong

- **Carousel: use `photo_items`, not `photos`.** `photos` (plain URL list) only exists so old code keeps working.
- **Photo credit is required.** For every item with `source === "google"`, show
  `Photo: <author_name>` as a link to `author_url` (open in a new tab), and the text
  `Google Maps` somewhere near the photos. Don't translate or restyle "Google Maps" into a logo
  you made yourself. This is Google's rule, not a nice-to-have.
- For `source === "other"` (photos the owner uploaded), show `Photo: <author_name>` (linked to
  `author_url` if there is one) when `author_name` is not null; otherwise no credit is needed.
- Put photo `url`s straight into `<img src>`. Don't add any Google key to the frontend — there isn't one.
- Use `loading="lazy"` on images: each photo shown costs the backend owner a Google API call.
- **`null` means unknown.** `price.min_kd === null` → show "Price unknown" (never "0 KD" or "Free").
  `features === null` → don't show a features list. `max_group_size === null` → hide it.
  `hours === null` → hide it.
- **Survey option is `Nice view`** (it used to be `Sea view`; the backend still accepts the old
  word but new code should send `Nice view`). Use the exact strings from API.md section 3.
- **Directions buttons:** just open `place.directions_google` or `place.directions_apple`
  (`window.open(url, '_blank')`). On iPhone prefer Apple, elsewhere Google — or show both.
- **Map slide:** use `place.lat` / `place.lng`. Leaflet + OpenStreetMap tiles is free.
  If you draw a road route, the free OSRM demo server is for testing only (see main README).
- `website` may be an Instagram link — show it as "Website / Instagram".
- `rating` and `review_count` are always `null` for now. Don't build UI around them.
- `/admin/...` endpoints are for the backend owner only. The app doesn't use them.

## Fields at a glance (a place in the feed)

`id, name, kind ('cafe'|'restaurant'), area, logo_url, caption, photo_items[], photos[],
price{min_kd,max_kd}, distance_km, lat, lng, likes_count, liked_by_me, reviews_count, seating,
tags[], features[]|null, max_group_size|null, opening_hours, hours, type, website,
google_maps_link, google_place_id, directions_google, directions_apple, rating, review_count`

Full details and examples: `../API.md`.
