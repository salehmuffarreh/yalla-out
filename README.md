# Yalla Out

Suggests cafés and restaurants in Kuwait based on a short survey, budget and location.
Places are shown like Instagram posts (photos, caption, likes, reviews as comments, map).

```
yalla-out/
├── backend/     Express API + Supabase (database migrations, seed, tests)
├── frontend/    The real React app (built by my friend)
├── test-ui/     A plain, ugly test page served at http://localhost:3000/test
├── API.md       The API contract for the frontend
└── README.md    This file
```

**Stack:** Node.js + Express (plain JavaScript) · Supabase (PostgreSQL + Auth + PostGIS).

---

## 1. Install

You need [Node.js 20+](https://nodejs.org) and the [Supabase CLI](https://supabase.com/docs/guides/cli)
(`brew install supabase/tap/supabase`).

```bash
cd backend
npm install
```

## 2. Create the Supabase project

1. On [supabase.com](https://supabase.com) → **New project** → name it `yalla-out`.
   Save the **database password** you choose.
2. **For testing:** Authentication → Sign In / Providers → Email → turn **off** "Confirm email"
   (otherwise every test sign-up needs an email click).

## 3. Set up `.env`

```bash
cp .env.example .env
```

Fill in `backend/.env` (each line in `.env.example` says where to find the value):

| Variable | Where | Secret? |
|---|---|---|
| `SUPABASE_URL` | Project Settings → Data API → Project URL | no |
| `SUPABASE_ANON_KEY` | Project Settings → API Keys → Publishable (anon) key | no (browser-safe) |
| `SUPABASE_SERVICE_ROLE_KEY` | Project Settings → API Keys → Secret (service_role) key | **YES** — tests only |
| `SUPABASE_DB_PASSWORD` | optional — the password from step 2 | **YES** |
| `SUPABASE_PROJECT_REF` | the `abcdefgh` part of `https://abcdefgh.supabase.co` | no |
| `GOOGLE_PLACES_API_KEY` | Google Cloud Console → APIs & Services → Credentials (enable **Places API (New)** and billing first) | **YES** — backend only, never in the browser |
| `PUBLIC_API_URL` | optional — the public address of the backend (e.g. `https://api.yallaout.com`), used to build photo URLs. Leave empty on your computer. | no |

`.env` is in `.gitignore` and must never be committed.

## 4. Run the migrations and seed the sample places

```bash
supabase login        # once per computer (opens your browser)
npm run db:link       # once: connects this folder to your project
npm run db:push       # creates the tables, security rules and functions
npm run db:seed       # loads 15 FAKE sample places (safe to re-run)
```

Migrations live in `backend/supabase/migrations/` and run in filename order:

1. `..._schema.sql` – tables (profiles, preferences, places, place_photos, likes, reviews)
2. `..._row_level_security.sql` – who may read/write which rows
3. `..._feed_functions.sql` – the feed matching + distance functions
4. `..._cafes_photos_admin.sql` – café columns (Google place ID, type, hours, website…),
   Google photo columns (author, approved, hidden), `profiles.is_admin`, "unknown" values allowed
5. `..._feed_functions_v2.sql` – feed v2: `photo_items`, unknown values pass filters, `Nice view`

To change the database later: add a **new** migration file (never edit an old one) and run `npm run db:push`.

## 4b. Import the 102 real cafés

```bash
npm run seed:cafes
```

Reads `backend/seed/cafes.csv` and adds/updates every café (matched by Google place ID, so
re-running never makes duplicates). Prints how many were imported. Price, features and group
size are left **unknown** (the CSV doesn't have them); Google ratings are deliberately not stored.

## 4c. Google photos

Needs `GOOGLE_PLACES_API_KEY` in `.env`.

```bash
npm run photos:fetch -- --only "Forest,Goodcup"   # just these cafés (exact names, comma-separated)
npm run photos:fetch                              # every café that has no photos yet
npm run photos:refresh                            # get fresh photo names, keep your choices
```

- **fetch** asks Google for up to 10 photos per café. The first 5 are approved automatically;
  the rest wait in the admin photo picker. Cafés that already have photos are skipped.
  At the end it prints how many Google calls it made, what failed and which cafés have 0 photos.
- **refresh**: Google photo names expire. This re-asks Google and swaps in the new names while
  keeping your approve/hide/order choices. Run it if photos start showing `PHOTO_EXPIRED`
  (roughly monthly is a good habit).
- Cost: 1 Google call per café per run, plus 1 call each time a photo is shown
  (the browser caches each photo for an hour).

**Google's rules we follow:** every photo shows `Photo: <author>` linked to the author's page,
plus the words "Google Maps"; the API key stays on the server (`GET /photos/...` fetches the image
for the browser). **Known exception:** Google says photo names should not be stored. We store them
anyway (decision made on purpose, to keep the approve/hide picker simple). If that ever becomes a
problem, switch to fetching names live per request.

## 4d. Your own photos (no Google needed)

Have your own pictures of the cafés (taken yourself, or sent by the café)? Upload them:

1. Make a folder called `cafe-photos` in the main `yalla-out` folder (it's in `.gitignore`,
   so the pictures never go to GitHub).
2. Inside it, make **one folder per café, named exactly like the café** (capital letters don't
   matter), and put the pictures in it (`.jpg`, `.jpeg`, `.png` or `.webp`, max 10 MB each).
   They are shown in file-name order (`1.jpg`, `2.jpg`, … `10.jpg`).
3. Optional: add a `credit.txt` in a café folder if someone else took the photos —
   line 1 their name, line 2 a link to them. It shows as "Photo: <name>" under each picture.

```
cafe-photos/
  Forest/
    1.jpg
    2.jpg
    credit.txt        Sara Al-Ali
                      https://instagram.com/sara
  Goodcup/
    front.png
```

```bash
npm run photos:upload -- --dry-run                 # see what would happen, changes nothing
npm run photos:upload                              # upload everything
npm run photos:upload -- --only "Forest,Goodcup"   # just these cafés
npm run photos:upload -- --folder ~/Desktop/pics   # a folder somewhere else
```

The pictures go to Supabase Storage (bucket `place-photos`, created automatically) and are
**approved right away**. Running it again only uploads new files. Hide or reorder them in the
admin photo picker. Only use photos you're allowed to use.

Note: `photos:fetch` (Google) skips cafés that already have photos, including your own.

### Make yourself an admin (for the photo picker)

Admins see all photos and can approve / hide / reorder them on the test page (section 4).
Only you should be an admin. In Supabase → **SQL Editor**:

```sql
update public.profiles set is_admin = true
where id = (select id from auth.users where email = 'YOUR-EMAIL');
```

Users can't make themselves admin — the database blocks it.

## 5. Start the server

```bash
npm run dev     # restarts automatically when you edit code
# or
npm start
```

- API: <http://localhost:3000/health>
- Test page: <http://localhost:3000/test>

## 6. Run the tests

```bash
npm test
```

- `test/validation.test.js` – checks input validation (no database needed).
- `test/cafes.test.js` – CSV import, place JSON (directions links, unknown = `null`, photo URLs),
  photo PATCH validation (no database needed).
- `test/api.test.js` – real end-to-end tests against your Supabase project: survey saving,
  feed filtering, likes and reviews, unknown values passing filters, admin photo approve/hide/reorder,
  the photo proxy. They create two temporary `test-…@example.com` users and a temporary café,
  and delete them at the end. Needs the migrations + seed applied and `SUPABASE_SERVICE_ROLE_KEY` set
  (skipped otherwise).

---

## How to test (manual checklist)

Open <http://localhost:3000/test>. Every request and raw response appears in the
**Raw request log** at the bottom; errors also pop up.

1. **Sign up** – fill name, email, password → *Sign up*. Status should say "logged in as …".
   Log out and *Log in* again to check that too.
2. **Fill the survey** – answer all 8 questions → *Save survey*. Reload the page: your answers
   should come back.
3. **See the feed** – *Show my places*. Check each place matches your answers
   (the place info shows price, seating, tags, features, max group). Try *Use my location*
   and check the distances and the maps change.
   *Tip:* Cafés · budget 3 · Kuwait City · Indoor · Study-friendly · group 2 · Wi-Fi + Power outlets
   → Sample Café 2, 5 and 7, with Café 2 first.
4. **Like + unlike** a place (count goes up/down), **add a review** (it appears in the list).
5. **Change the survey** (e.g. Restaurants · budget 30 · Italian) → save → *Show my places*
   → the feed changes (Sample Restaurant 7, 30–60 KD, only appears with budget 30).

6. **Real cafés** – survey: Cafés · Kuwait City · Specialty coffee → the imported cafés show up,
   with "Price unknown", Type, Hours and links. Ticking `Nice view` finds the view spots.
7. **Photos** – each photo shows "Photo: <name>" (a link) and "Google Maps".
8. **Directions** – *Open in Google Maps* / *Open in Apple Maps* open the right spot.
   *Show map + road route* draws the driving route from you (or your area's centre) to the café.
9. **Admin photo picker** (after making yourself admin) – *Load places* → pick a café →
   Approve / Hide / ▲▼. Then *Show my places* again: the café's photos follow your choices.

Also try breaking things: a review with only spaces, lat = 500, logging out and pressing
*Show my places* – you should see clear error messages.

---

## Maps and road routes (OSRM)

The test page draws the driving route with the free **OSRM demo server**
(`router.project-osrm.org`). That server is **for testing only** — it has no uptime promise and
asks for light use. For the real app, pick one of:

- **Self-host OSRM** (free, Docker, load the Kuwait/GCC map from Geofabrik) — most control.
- **Mapbox Directions API** or **GraphHopper** — hosted, free tier, easy.
- **Google Routes API** — same Google account as the photos, paid per request.

Or skip drawing the route and just use the `directions_google` / `directions_apple` links,
which open the phone's maps app (free, works everywhere).
