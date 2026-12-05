# Yalla Out API

The contract between the backend (Express + Supabase) and the frontend (React).

- **Base URL (local):** `http://localhost:3000`
- **Format:** JSON in, JSON out. Send `Content-Type: application/json` with bodies.
- **CORS:** open (`*`), so the React dev server on another port can call it.

---

## 1. Authentication

Sign-up and log-in happen **directly with Supabase Auth** from the frontend, using
[`@supabase/supabase-js`](https://supabase.com/docs/reference/javascript/auth-signup).
The backend never sees passwords.

```js
import { createClient } from '@supabase/supabase-js';
const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY); // public values, ask the backend owner

// Sign up (name is saved to the user's profile and shown on reviews)
await supabase.auth.signUp({ email, password, options: { data: { name: 'Sara' } } });

// Log in
await supabase.auth.signInWithPassword({ email, password });

// Log out
await supabase.auth.signOut();

// Every API call: send the current access token
const { data: { session } } = await supabase.auth.getSession();
fetch('http://localhost:3000/feed', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
  body: JSON.stringify({ lat: 29.37, lng: 47.97 }),
});
```

**Every endpoint except `GET /health` needs** `Authorization: Bearer <access_token>`.
supabase-js refreshes the token automatically; always read it from `getSession()` right before a call.

Google sign-in will be added later (it will still be a Supabase session, so nothing changes for the API).

---

## 2. Errors

Every error has the same shape:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Some values are invalid.",
    "details": ["budget_kd must be a whole number from 0 to 30", "area must be one of: Jahra, ..."]
  }
}
```

`details` is only present for validation errors. Show `message` (and `details`) to the user.

| Status | `code` | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | A value is missing or not allowed |
| 400 | `INVALID_JSON` | Body is not valid JSON |
| 401 | `UNAUTHORIZED` | No `Authorization: Bearer ...` header |
| 401 | `INVALID_TOKEN` | Token expired or fake → log the user in again |
| 403 | `FORBIDDEN` | `/admin/...` and you are not an admin |
| 404 | `NO_PREFERENCES` | `GET /me/preferences` before the survey was filled |
| 404 | `PLACE_NOT_FOUND` | No place with that id |
| 404 | `PHOTO_NOT_FOUND` | `GET /photos/...` with a name we don't have, or `PATCH /admin/photos/:id` with an unknown id |
| 404 | `PHOTO_EXPIRED` | Google no longer knows that photo name → the backend owner runs `npm run photos:refresh` |
| 404 | `NOT_FOUND` | Unknown URL |
| 409 | `NO_PREFERENCES` | `POST /feed` before the survey was filled → send the user to the survey |
| 500 | `DATABASE_ERROR` / `INTERNAL_ERROR` | Bug on our side |
| 502 | `GOOGLE_ERROR` | Google Places failed while loading a photo |
| 503 | `GOOGLE_NOT_CONFIGURED` | Server has no `GOOGLE_PLACES_API_KEY` |

---

## 3. Allowed survey values

Use these **exact strings** (case, spaces and slashes matter).

| Field | Type | Allowed values |
|---|---|---|
| `kind` | string | `cafes`, `restaurants`, `both` |
| `budget_kd` | integer | `0`–`30` per person. `0` = free only, `30` = 30+ (no limit) |
| `location_mode` | string | **optional**, default `area`. `nearby` = closest to me (send the phone's `lat`/`lng` to `POST /feed`) · `area` = distances from the chosen `area` · `anywhere` = location doesn't matter |
| `area` | string | `Jahra`, `Kuwait City`, `Salmiya`, `Hawalli`, `Farwaniya`, `Ahmadi`, `Mubarak Al-Kabeer`. Always required — it's the fallback starting point if the phone's location isn't available (send `Kuwait City` when the user didn't pick one) |
| `seating` | string | `indoor`, `outdoor`, `no_preference` |
| `cafe_types` | string[] | `Study-friendly`, `Quiet`, `Specialty coffee`, `Desserts`, `Cozy / aesthetic`, `Lively / social`, `Open late`, `Nice view` |
| `food_types` | string[] | `Kuwaiti / Arabic`, `Burgers`, `Asian`, `Italian`, `Indian`, `Seafood`, `Healthy`, `Breakfast`, `Steak / grill` |
| `group_size` | integer | `1`–`10`. `1` = just me, `10` = 10+ |
| `must_haves` | string[] | `Wi-Fi`, `Power outlets`, `Easy parking`, `Kids area`, `Wheelchair access`, `Takes reservations` |

The three lists are optional (empty `[]` = no preference) and cannot contain duplicates.

> **`Sea view` → `Nice view`.** The survey option was renamed. Use `Nice view` in new code.
> `Sea view` is still accepted (old saved surveys keep working) and matches exactly the same places.
Unknown fields are rejected.

---

## 4. Endpoints

### `GET /health` (no login)

```http
GET /health
```
```json
200 OK
{ "status": "ok", "time": "2026-12-04T16:55:46.141Z" }
```

---

### `GET /me/preferences`

Returns the logged-in user's saved survey answers.

```http
GET /me/preferences
Authorization: Bearer eyJhbGciOi...
```
```json
200 OK
{
  "preferences": {
    "kind": "cafes",
    "budget_kd": 5,
    "area": "Salmiya",
    "seating": "indoor",
    "cafe_types": ["Study-friendly", "Specialty coffee"],
    "food_types": [],
    "group_size": 2,
    "must_haves": ["Wi-Fi"],
    "updated_at": "2026-12-04T17:02:11.512Z"
  }
}
```
Not filled yet → `404 { "error": { "code": "NO_PREFERENCES", ... } }`

---

### `PUT /me/preferences`

Saves the survey (creates it the first time, replaces it after). Send **all** fields
(the three lists may be omitted, which means `[]`).

```http
PUT /me/preferences
Authorization: Bearer eyJhbGciOi...
Content-Type: application/json

{
  "kind": "cafes",
  "budget_kd": 5,
  "area": "Salmiya",
  "seating": "indoor",
  "cafe_types": ["Study-friendly", "Specialty coffee"],
  "food_types": [],
  "group_size": 2,
  "must_haves": ["Wi-Fi"]
}
```
```json
200 OK
{ "preferences": { "kind": "cafes", "budget_kd": 5, "...": "same as GET" } }
```
Bad values → `400`:
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Some values are invalid.",
    "details": [
      "budget_kd must be a whole number from 0 to 30",
      "cafe_types has unknown value(s): \"Karaoke\". Allowed: Study-friendly, Quiet, ..."
    ]
  }
}
```

---

### `POST /feed`

The places that match the user's saved survey, **closest first**.

Body (optional): `{ "lat": number, "lng": number }` — the user's position. Send both or neither.
Without it, distance is measured from the centre of the user's survey `area`.

```http
POST /feed
Authorization: Bearer eyJhbGciOi...
Content-Type: application/json

{ "lat": 29.3375, "lng": 48.0761 }
```
```json
200 OK
{
  "origin": { "lat": 29.3375, "lng": 48.0761, "source": "device" },
  "count": 1,
  "places": [
    {
      "id": "00000000-0000-4000-8000-0000000000c1",
      "name": "Sample Café 1",
      "kind": "cafe",
      "area": "Salmiya",
      "logo_url": "https://placehold.co/200x200/png?text=Sample+Cafe+1",
      "caption": "Flat whites with a view of the Gulf ☕🌊",
      "photos": [
        "https://picsum.photos/seed/sample-cafe-1-0/800/800",
        "https://picsum.photos/seed/sample-cafe-1-1/800/800",
        "https://picsum.photos/seed/sample-cafe-1-2/800/800"
      ],
      "photo_items": [
        { "id": "5f1c...", "url": "https://picsum.photos/seed/sample-cafe-1-0/800/800",
          "author_name": null, "author_url": null, "source": "other" }
      ],
      "price": { "min_kd": 1.5, "max_kd": 5 },
      "distance_km": 1.17,
      "lat": 29.34,
      "lng": 48.088,
      "likes_count": 12,
      "liked_by_me": false,
      "reviews_count": 3,
      "seating": "both",
      "tags": ["Specialty coffee", "Sea view", "Cozy / aesthetic"],
      "features": ["Wi-Fi", "Power outlets", "Wheelchair access"],
      "max_group_size": 6,
      "opening_hours": { "daily": "07:00-23:00" },
      "directions_google": "https://www.google.com/maps/dir/?api=1&destination=29.34,48.088",
      "directions_apple": "https://maps.apple.com/?daddr=29.34,48.088",
      "google_place_id": null,
      "type": null,
      "hours": null,
      "website": null,
      "google_maps_link": null,
      "rating": null,
      "review_count": null
    }
  ]
}
```

A café imported from the CSV looks like this (only the interesting fields):

```json
{
  "name": "Forest",
  "kind": "cafe",
  "area": "Kuwait City",
  "photos": ["http://localhost:3000/photos/places/ChIJ.../photos/AZLasHq..."],
  "photo_items": [
    { "id": "8a2e...", "url": "http://localhost:3000/photos/places/ChIJ.../photos/AZLasHq...",
      "author_name": "Ahmad K.", "author_url": "https://maps.google.com/maps/contrib/1234", "source": "google" }
  ],
  "price": { "min_kd": null, "max_kd": null },
  "features": null,
  "max_group_size": null,
  "tags": ["Specialty coffee", "Open late", "Study-friendly"],
  "google_place_id": "ChIJ...",
  "type": "Specialty",
  "hours": "24 hours",
  "website": "https://instagram.com/...",
  "google_maps_link": "https://maps.google.com/?cid=...",
  "rating": null,
  "review_count": null
}
```

**Field notes (read these before building the UI):**

| Field | Meaning |
|---|---|
| `photo_items` | **Use this for the carousel.** Only approved, non-hidden photos, already in the right order. Each has `url`, `author_name`, `author_url`, `source`. |
| `photos` | Old field, kept so existing code doesn't break: just the URLs of `photo_items`, same order. |
| `source: "google"` | The photo comes from Google. You **must** show `Photo: <author_name>` linked to `author_url` on or under the photo, and the text `Google Maps` nearby (Google's rule). |
| `url` | Use it directly in `<img src>`. Google photos go through our backend (`/photos/...`), so no Google key is ever in the browser. |
| `price.min_kd` / `max_kd` | `null` = **unknown**, not free. Show "Price unknown", never "0 KD". |
| `features` | `null` = unknown (we don't know about Wi-Fi etc.), `[]` = known to have none. |
| `max_group_size` | `null` = unknown. |
| `directions_google` / `directions_apple` | Ready-made links: open them for "Directions" buttons. Apple link for iPhone, Google for everyone else (or show both). |
| `type` | From the cafés list: `Specialty`, `Chain`, `View spot` (or `null`). |
| `hours` | Plain text like `"7 AM–1 AM"` or `"24 hours"`, or `null`. (`opening_hours` is the older object field, used by sample places.) |
| `website` | Website or Instagram link, or `null`. |
| `google_maps_link` | Link to the place on Google Maps, or `null`. |
| `rating` / `review_count` | Always `null` for now (we don't store Google ratings — Google's rules). |

When no position is sent: `"origin": { "lat": 29.3339, "lng": 48.0761, "source": "area_center", "area": "Salmiya" }`.

Survey not filled → `409 NO_PREFERENCES`. Bad lat/lng → `400 VALIDATION_ERROR`.

**Matching rules** (a place must pass all of them):

| Rule | Logic |
|---|---|
| kind | `cafes` → cafés only · `restaurants` → restaurants only · `both` → all |
| budget | `price.min_kd <= budget_kd` (budget `30` = no limit, budget `0` = free places only). **Unknown price always passes.** |
| seating | `no_preference` → all · `indoor`/`outdoor` → that, or places with `both` |
| tags | cafés: at least one tag in `cafe_types` · restaurants: at least one tag in `food_types` · empty list = no filter |
| must-haves | the place has **all** of `must_haves`. **Unknown features always pass.** |
| group size | `max_group_size >= group_size`. **Unknown group size always passes.** |

Why unknown passes: the 102 real cafés have no price/feature/group data yet. Hiding them would
make the feed almost empty. Show "unknown" in the UI instead.

**Instagram-style display tip:** `photo_items` is the carousel (with the photo credit on each slide);
the last slide is a map — use `lat`/`lng` for that (e.g. Leaflet). For the road route on the map,
see `test-ui/app.js` → `drawMapWithRoute` (uses OSRM). Reviews are the "comments".

---

### `GET /places/:id`

One place, same shape as a feed item. Optional `?lat=&lng=` to get `distance_km`
(otherwise `distance_km` is `null`).

```http
GET /places/00000000-0000-4000-8000-0000000000c2?lat=29.3759&lng=47.9774
Authorization: Bearer eyJhbGciOi...
```
```json
200 OK
{ "place": { "id": "00000000-0000-4000-8000-0000000000c2", "name": "Sample Café 2", "distance_km": 1.27, "...": "same fields as a feed item" } }
```
Not a UUID → `400`. Unknown id → `404 PLACE_NOT_FOUND`.

---

### `POST /places/:id/like` · `DELETE /places/:id/like`

Like / unlike. Both are safe to repeat (liking twice still counts once).

```http
POST /places/00000000-0000-4000-8000-0000000000c2/like
Authorization: Bearer eyJhbGciOi...
```
```json
200 OK
{ "place_id": "00000000-0000-4000-8000-0000000000c2", "liked_by_me": true, "likes_count": 13 }
```
```http
DELETE /places/00000000-0000-4000-8000-0000000000c2/like
Authorization: Bearer eyJhbGciOi...
```
```json
200 OK
{ "place_id": "00000000-0000-4000-8000-0000000000c2", "liked_by_me": false, "likes_count": 12 }
```

---

### `GET /places/:id/reviews`

Newest first, up to 100.

```http
GET /places/00000000-0000-4000-8000-0000000000c2/reviews
Authorization: Bearer eyJhbGciOi...
```
```json
200 OK
{
  "place_id": "00000000-0000-4000-8000-0000000000c2",
  "count": 1,
  "reviews": [
    {
      "id": "6f1c1a0e-3b7a-4a55-9a51-2f7e0f6f2a11",
      "text": "Great place to study!",
      "created_at": "2026-12-04T17:10:00.000Z",
      "author": { "id": "b2c3...", "name": "Sara" },
      "is_mine": true
    }
  ]
}
```

### `POST /places/:id/reviews`

`text`: 1–1000 characters (spaces at the ends are trimmed).

```http
POST /places/00000000-0000-4000-8000-0000000000c2/reviews
Authorization: Bearer eyJhbGciOi...
Content-Type: application/json

{ "text": "Great place to study!" }
```
```json
201 Created
{
  "review": {
    "id": "6f1c1a0e-3b7a-4a55-9a51-2f7e0f6f2a11",
    "text": "Great place to study!",
    "created_at": "2026-12-04T17:10:00.000Z",
    "author": { "id": "b2c3...", "name": "Sara" },
    "is_mine": true
  }
}
```
Empty text → `400 VALIDATION_ERROR`.

---

### `GET /photos/:photoName` (no login)

Returns the image itself (JPEG/PNG bytes). You never build this URL yourself — it is the `url`
inside `photo_items`. Optional `?maxWidthPx=` (50–1600, default 800).

```http
GET /photos/places/ChIJ.../photos/AZLasHq...?maxWidthPx=400
```
`200` image · `400 VALIDATION_ERROR` bad name · `404 PHOTO_NOT_FOUND` not in our database ·
`404 PHOTO_EXPIRED` Google forgot it · `503 GOOGLE_NOT_CONFIGURED` · `502 GOOGLE_ERROR`.
Cached by the browser for 1 hour.

---

## 4b. Admin endpoints (photo picker)

All need login **and** `profiles.is_admin = true`, otherwise `403 FORBIDDEN`.
Only the backend owner is an admin. The friend's app doesn't need these — they power the
photo picker on the test page.

### `GET /admin/places`
```json
200 OK
{ "count": 117, "places": [
  { "id": "...", "name": "Forest", "kind": "cafe", "area": "Kuwait City",
    "google_place_id": "ChIJ...", "photos_total": 10, "photos_visible": 5 } ] }
```

### `GET /admin/places/:id/photos`
All photos of one place, including unapproved and hidden ones, in `position` order.
```json
200 OK
{ "place": { "id": "...", "name": "Forest" }, "count": 10, "photos": [
  { "id": "8a2e...", "url": "http://localhost:3000/photos/places/.../photos/...",
    "author_name": "Ahmad K.", "author_url": "https://...", "source": "google",
    "place_id": "...", "google_photo_name": "places/.../photos/...", "width_px": 4032, "height_px": 3024,
    "position": 0, "approved": true, "hidden": false, "visible_to_users": true,
    "fetched_at": "2026-12-05T10:00:00Z" } ] }
```

### `PATCH /admin/photos/:id`
Send any of `approved` (true/false), `hidden` (true/false), `position` (whole number 0–999,
lower = earlier). Other fields are rejected.
```http
PATCH /admin/photos/8a2e...
Content-Type: application/json

{ "approved": true, "position": 2 }
```
`200 { "photo": { ...same shape as above } }` · `400 VALIDATION_ERROR` · `404 PHOTO_NOT_FOUND`.

Users see a photo only when `approved = true` and `hidden = false`.

---

## 5. What the frontend needs from the backend owner

- `SUPABASE_URL` and `SUPABASE_ANON_KEY` (the **publishable/anon** key — public, safe in the browser).
  **Never** the secret/service-role key.
- The API base URL (`http://localhost:3000` while developing).
- A plain working reference: `http://localhost:3000/test` (see `test-ui/app.js` for example calls).
