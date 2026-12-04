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

To change the database later: add a **new** migration file (never edit an old one) and run `npm run db:push`.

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
- `test/api.test.js` – real end-to-end tests against your Supabase project: survey saving,
  feed filtering, likes and reviews. They create two temporary `test-…@example.com` users and
  delete them at the end. Needs the migrations + seed applied and `SUPABASE_SERVICE_ROLE_KEY` set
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

Also try breaking things: a review with only spaces, lat = 500, logging out and pressing
*Show my places* – you should see clear error messages.
