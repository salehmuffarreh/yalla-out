// npm run seed:cafes
// Imports every café from backend/seed/cafes.csv into the places table.
// Safe to run again: it "upserts" on google_place_id (update if it exists,
// insert if it doesn't), so you never get duplicates, and photos, likes
// and reviews of existing cafés are kept.

const fs = require('fs');
const path = require('path');
const { parseCsv } = require('./lib/csv');
const { cafeRowToPlace } = require('./lib/cafeImport');
const { adminClient } = require('./lib/adminClient');

const CSV_PATH = path.join(__dirname, '..', 'seed', 'cafes.csv');

async function main() {
  if (!fs.existsSync(CSV_PATH)) {
    console.error(`Missing ${CSV_PATH}. Put cafes.csv there and run again.`);
    process.exit(1);
  }

  const rows = parseCsv(fs.readFileSync(CSV_PATH, 'utf8'));
  console.log(`Read ${rows.length} rows from seed/cafes.csv`);

  // Convert every row first, so a bad row stops the import before anything is written.
  const places = rows.map(cafeRowToPlace);

  const db = adminClient();
  const BATCH = 50;
  for (let i = 0; i < places.length; i += BATCH) {
    const batch = places.slice(i, i + BATCH);
    const { error } = await db.from('places').upsert(batch, { onConflict: 'google_place_id' });
    if (error) {
      console.error(`Import failed at rows ${i + 1}-${i + batch.length}: ${error.message}`);
      process.exit(1);
    }
    console.log(`  saved ${Math.min(i + BATCH, places.length)}/${places.length}`);
  }

  const { count, error } = await db.from('places')
    .select('id', { count: 'exact', head: true })
    .not('google_place_id', 'is', null);
  if (error) throw error;
  console.log(`Done. Imported/updated ${places.length} cafés. Cafés with a Google place ID in the database: ${count}`);
}

main().catch((err) => { console.error(err); process.exit(1); });
