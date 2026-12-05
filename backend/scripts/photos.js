// Google photos for cafés.
//
//   npm run photos:fetch                       every café that has NO photos yet
//   npm run photos:fetch -- --only "Forest,Goodcup"   only these (exact names)
//   npm run photos:refresh                     re-get fresh photo names for cafés
//                                              that HAVE photos, keeping your
//                                              approve / hide / order choices
//   npm run photos:refresh -- --only "Forest"
//
// fetch:   up to 10 photos per café. The first 5 are approved automatically;
//          the rest wait for you in the admin photo picker.
// refresh: Google photo names can expire. A photo is recognised again by
//          its author + width + height. Matches keep their choices; new photos
//          are added unapproved; photos Google no longer returns are removed.
//
// Google calls: 1 Place Details call (field mask "photos") per café.
// (Showing a photo later costs 1 Place Photo call, made by GET /photos/...)

const { adminClient } = require('./lib/adminClient');
const { fetchPlacePhotos, photoAuthor } = require('../src/google');

const MAX_PHOTOS = 10;
const AUTO_APPROVE = 5;

function parseOnly(argv) {
  const i = argv.indexOf('--only');
  if (i === -1) return null;
  const value = argv[i + 1];
  if (!value) { console.error('--only needs a value, e.g. --only "Forest,Goodcup"'); process.exit(1); }
  return value.split(',').map((s) => s.trim()).filter(Boolean);
}

const fingerprint = (p) => `${p.author_url || ''}|${p.width_px}|${p.height_px}`;

function toRow(placeId, photo, position) {
  return {
    place_id: placeId,
    google_photo_name: photo.name,
    ...photoAuthor(photo),
    width_px: photo.widthPx ?? null,
    height_px: photo.heightPx ?? null,
    position,
    fetched_at: new Date().toISOString(),
  };
}

async function loadCafes(db, only) {
  const { data, error } = await db.from('places')
    .select('id, name, google_place_id, place_photos(id)')
    .not('google_place_id', 'is', null)
    .order('name');
  if (error) throw error;
  if (!only) return data;

  const wanted = new Map(only.map((n) => [n.toLowerCase(), n]));
  const found = data.filter((c) => wanted.has(c.name.toLowerCase()));
  for (const c of found) wanted.delete(c.name.toLowerCase());
  if (wanted.size) console.warn(`⚠ Not found (check spelling): ${[...wanted.values()].join(', ')}`);
  return found;
}

// ---------- fetch ----------
async function fetchOne(db, apiKey, cafe) {
  const photos = (await fetchPlacePhotos(apiKey, cafe.google_place_id)).slice(0, MAX_PHOTOS);
  if (photos.length === 0) return 0;
  const rows = photos.map((p, i) => ({ ...toRow(cafe.id, p, i), approved: i < AUTO_APPROVE, hidden: false }));
  const { error } = await db.from('place_photos').insert(rows);
  if (error) throw new Error(`Saving photos failed: ${error.message}`);
  return photos.length;
}

// ---------- refresh ----------
async function refreshOne(db, apiKey, cafe) {
  const photos = (await fetchPlacePhotos(apiKey, cafe.google_place_id)).slice(0, MAX_PHOTOS);
  const { data: existing, error } = await db.from('place_photos')
    .select('id, author_url, width_px, height_px, position')
    .eq('place_id', cafe.id).not('google_photo_name', 'is', null);
  if (error) throw error;

  const byPrint = new Map(existing.map((e) => [fingerprint(e), e]));
  let nextPosition = existing.reduce((m, e) => Math.max(m, e.position + 1), 0);
  let kept = 0; let added = 0;

  for (const photo of photos) {
    const row = toRow(cafe.id, photo, 0);
    const match = byPrint.get(fingerprint(row));
    if (match) {
      // Same photo: new name, keep approved/hidden/position.
      byPrint.delete(fingerprint(row));
      const { error: e } = await db.from('place_photos')
        .update({ google_photo_name: row.google_photo_name, author_name: row.author_name, fetched_at: row.fetched_at })
        .eq('id', match.id);
      if (e) throw e;
      kept++;
    } else {
      const { error: e } = await db.from('place_photos')
        .insert({ ...row, position: nextPosition++, approved: false, hidden: false });
      if (e) throw e;
      added++;
    }
  }
  // Photos Google no longer returns: their names are dead, remove them.
  const gone = [...byPrint.values()].map((e) => e.id);
  if (gone.length) {
    const { error: e } = await db.from('place_photos').delete().in('id', gone);
    if (e) throw e;
  }
  return { kept, added, removed: gone.length };
}

async function main() {
  const command = process.argv[2];
  if (!['fetch', 'refresh'].includes(command)) {
    console.log('Usage: node scripts/photos.js <fetch|refresh> [--only "Name 1,Name 2"]');
    process.exit(1);
  }
  const apiKey = process.env.GOOGLE_PLACES_API_KEY;
  if (!apiKey) { console.error('Missing GOOGLE_PLACES_API_KEY in backend/.env'); process.exit(1); }

  const db = adminClient();
  const only = parseOnly(process.argv);
  const all = await loadCafes(db, only);

  // fetch: skip cafés that already have photos. refresh: only those that do.
  const todo = command === 'fetch'
    ? all.filter((c) => c.place_photos.length === 0)
    : all.filter((c) => c.place_photos.length > 0);
  const skipped = all.length - todo.length;
  console.log(`${command}: ${todo.length} café(s) to do` +
    (skipped ? `, ${skipped} skipped (${command === 'fetch' ? 'already have photos' : 'no photos yet'})` : ''));

  let apiCalls = 0;
  const failures = [];
  const zeroPhotos = [];

  for (const [i, cafe] of todo.entries()) {
    const progress = `[${i + 1}/${todo.length}] ${cafe.name}`;
    try {
      apiCalls++;
      if (command === 'fetch') {
        const n = await fetchOne(db, apiKey, cafe);
        if (n === 0) zeroPhotos.push(cafe.name);
        console.log(`${progress}: ${n} photo(s), ${Math.min(n, AUTO_APPROVE)} approved`);
      } else {
        const r = await refreshOne(db, apiKey, cafe);
        if (r.kept + r.added === 0) zeroPhotos.push(cafe.name);
        console.log(`${progress}: kept ${r.kept}, added ${r.added} (unapproved), removed ${r.removed}`);
      }
    } catch (err) {
      failures.push(`${cafe.name}: ${err.message}`);
      console.log(`${progress}: FAILED — ${err.message}`);
    }
    await new Promise((r) => setTimeout(r, 150)); // be gentle with Google
  }

  console.log('\n----- summary -----');
  console.log(`Google API calls this run: ${apiCalls}`);
  console.log(`Failed: ${failures.length}`);
  for (const f of failures) console.log(`  ✖ ${f}`);
  console.log(`Cafés with 0 photos: ${zeroPhotos.length ? zeroPhotos.join(', ') : 'none'}`);
  if (failures.length) process.exitCode = 1;
}

main().catch((err) => { console.error(err); process.exit(1); });
