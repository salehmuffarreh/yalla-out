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
| 404 | `NO_PREFERENCES` | `GET /me/preferences` before the survey was filled |
| 404 | `PLACE_NOT_FOUND` | No place with that id |
| 404 | `NOT_FOUND` | Unknown URL |
| 409 | `NO_PREFERENCES` | `POST /feed` before the survey was filled → send the user to the survey |
| 500 | `DATABASE_ERROR` / `INTERNAL_ERROR` | Bug on our side |

---

## 3. Allowed survey values

Use these **exact strings** (case, spaces and slashes matter).

| Field | Type | Allowed values |
|---|---|---|
| `kind` | string | `cafes`, `restaurants`, `both` |
| `budget_kd` | integer | `0`–`30` per person. `0` = free only, `30` = 30+ (no limit) |
| `area` | string | `Jahra`, `Kuwait City`, `Salmiya`, `Hawalli`, `Farwaniya`, `Ahmadi`, `Mubarak Al-Kabeer` |
| `seating` | string | `indoor`, `outdoor`, `no_preference` |
| `cafe_types` | string[] | `Study-friendly`, `Quiet`, `Specialty coffee`, `Desserts`, `Cozy / aesthetic`, `Lively / social`, `Open late`, `Sea view` |
| `food_types` | string[] | `Kuwaiti / Arabic`, `Burgers`, `Asian`, `Italian`, `Indian`, `Seafood`, `Healthy`, `Breakfast`, `Steak / grill` |
| `group_size` | integer | `1`–`10`. `1` = just me, `10` = 10+ |
| `must_haves` | string[] | `Wi-Fi`, `Power outlets`, `Easy parking`, `Kids area`, `Wheelchair access`, `Takes reservations` |

The three lists are optional (empty `[]` = no preference) and cannot contain duplicates.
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
      "opening_hours": { "daily": "07:00-23:00" }
    }
  ]
}
```
When no position is sent: `"origin": { "lat": 29.3339, "lng": 48.0761, "source": "area_center", "area": "Salmiya" }`.

Survey not filled → `409 NO_PREFERENCES`. Bad lat/lng → `400 VALIDATION_ERROR`.

**Matching rules** (a place must pass all of them):

| Rule | Logic |
|---|---|
| kind | `cafes` → cafés only · `restaurants` → restaurants only · `both` → all |
| budget | `price.min_kd <= budget_kd` (budget `30` = no limit, budget `0` = free places only) |
| seating | `no_preference` → all · `indoor`/`outdoor` → that, or places with `both` |
| tags | cafés: at least one tag in `cafe_types` · restaurants: at least one tag in `food_types` · empty list = no filter |
| must-haves | the place has **all** of `must_haves` |
| group size | `max_group_size >= group_size` |

**Instagram-style display tip:** `photos` is the carousel; the spec says the last slide is a map —
use `lat`/`lng` for that (e.g. Leaflet or Google Maps). Reviews are the "comments".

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

## 5. What the frontend needs from the backend owner

- `SUPABASE_URL` and `SUPABASE_ANON_KEY` (the **publishable/anon** key — public, safe in the browser).
  **Never** the secret/service-role key.
- The API base URL (`http://localhost:3000` while developing).
- A plain working reference: `http://localhost:3000/test` (see `test-ui/app.js` for example calls).
