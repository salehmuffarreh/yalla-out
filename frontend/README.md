# Yalla Out — frontend

React + Vite app. Pages: Home → Sign up / Sign in → Survey → Discover (feed).

Everything the frontend needs from the backend is described in [`../API.md`](../API.md).

**Using an AI to build it?** Point it at [`AI_NOTES.md`](AI_NOTES.md) first — it lists the rules
that are easy to get wrong (photo credits, `null` = unknown, `Nice view`, directions links).

## Run it

1. Start the backend first (in another terminal): `cd backend && npm run dev`
2. Then:

```bash
cd frontend
cp .env.example .env    # once — then fill in the two Supabase values (ask the backend owner)
npm install             # once
npm run dev
```

Open the address Vite prints (usually <http://localhost:5173>).

## How it talks to the backend

- `src/services/supabase.js` — login / sign-up / sign-out (Supabase, public anon key only).
- `src/services/api.js` — every backend call. In development, requests go to `/api/...` and
  Vite forwards them to `http://localhost:3000` (see `vite.config.js`), so there are no CORS problems.
  For a real deployment set `VITE_API_URL` to the backend's address.

## Files

| Path | What |
|---|---|
| `src/App.jsx` | Routes + "must be logged in" guard |
| `src/pages/` | Home, Auth (sign up / sign in), Survey, Feed |
| `src/components/PlaceCard.jsx` | One post: name, price, likes, reviews, directions |
| `src/components/PlaceMedia.jsx` | Photo carousel (with photo credits) + map slide |
| `src/services/location.js` | Asks the browser for the user's location |
