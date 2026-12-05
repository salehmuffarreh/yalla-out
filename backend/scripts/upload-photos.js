// Upload your OWN café photos (not from Google) and show them in the app.
//
//   npm run photos:upload                              uses the folder yalla-out/cafe-photos
//   npm run photos:upload -- --folder ~/Desktop/pics   a different folder
//   npm run photos:upload -- --only "Forest,Goodcup"   just these cafés
//   npm run photos:upload -- --dry-run                 show what WOULD happen, change nothing
//
// Folder layout — one folder per café, named exactly like the café:
//
//   cafe-photos/
//     Forest/
//       1.jpg
//       2.jpg
//       credit.txt      (optional) line 1: who took the photos, line 2: link to them
//     Goodcup/
//       front.png
//
// What it does for each picture:
//   1. uploads it to Supabase Storage (bucket "place-photos", public links)
//   2. adds a row to place_photos with that link, APPROVED, after the café's existing photos
// Re-running is safe: pictures already uploaded (same café + same file name) are skipped.
// To remove or hide a photo later, use the admin photo picker on the test page.
//
// Only use photos you are allowed to use (your own, or with the owner's permission).

const fs = require('fs');
const path = require('path');
const { adminClient } = require('./lib/adminClient');
const {
  MAX_BYTES, contentTypeFor, naturalSort, parseCredit, matchFolders, storagePath,
} = require('./lib/photoUpload');

const BUCKET = 'place-photos';
const DEFAULT_FOLDER = path.join(__dirname, '..', '..', 'cafe-photos');

function argValue(name) {
  const i = process.argv.indexOf(name);
  if (i === -1) return null;
  const v = process.argv[i + 1];
  if (!v || v.startsWith('--')) { console.error(`${name} needs a value`); process.exit(1); }
  return v;
}

async function ensureBucket(db) {
  const { data, error } = await db.storage.getBucket(BUCKET);
  if (data && !error) return;
  const { error: createError } = await db.storage.createBucket(BUCKET, {
    public: true, // anyone with the link can see the picture (needed for <img src>)
    fileSizeLimit: MAX_BYTES,
    allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
  });
  if (createError && !/already exists/i.test(createError.message)) throw createError;
  console.log(`Created storage bucket "${BUCKET}"`);
}

async function main() {
  const folder = path.resolve((argValue('--folder') || DEFAULT_FOLDER).replace(/^~(?=$|\/)/, process.env.HOME));
  const onlyArg = argValue('--only');
  const only = onlyArg ? onlyArg.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean) : null;
  const dryRun = process.argv.includes('--dry-run');

  if (!fs.existsSync(folder)) {
    console.error(`Folder not found: ${folder}\nMake it, add one folder per café (named like the café) and put the pictures inside.`);
    process.exit(1);
  }

  let folderNames = fs.readdirSync(folder, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith('.'))
    .map((d) => d.name);
  if (only) folderNames = folderNames.filter((n) => only.includes(n.trim().toLowerCase()));

  const db = adminClient();
  const { data: places, error } = await db.from('places').select('id, name');
  if (error) throw error;

  const { matched, unknown } = matchFolders(folderNames, places);
  if (unknown.length) {
    console.warn(`⚠ No café with these names (check spelling, it must match exactly): ${unknown.join(', ')}`);
  }
  if (matched.length === 0) { console.log('Nothing to upload.'); return; }
  if (dryRun) console.log('DRY RUN — nothing will be uploaded or saved.\n');
  else await ensureBucket(db);

  let uploaded = 0; let skipped = 0;
  const failures = [];

  for (const [i, { folder: name, place }] of matched.entries()) {
    const dir = path.join(folder, name);
    const files = naturalSort(fs.readdirSync(dir).filter((f) => !f.startsWith('.') && f.toLowerCase() !== 'credit.txt'));

    let credit = { author_name: null, author_url: null };
    const creditFile = path.join(dir, 'credit.txt');
    try {
      if (fs.existsSync(creditFile)) credit = parseCredit(fs.readFileSync(creditFile, 'utf8'));
    } catch (err) {
      failures.push(`${name}: ${err.message}`);
      console.log(`[${i + 1}/${matched.length}] ${place.name}: FAILED — ${err.message}`);
      continue;
    }

    // What this café already has, so we skip repeats and add new ones at the end.
    const { data: existing, error: exErr } = await db.from('place_photos')
      .select('url, position').eq('place_id', place.id);
    if (exErr) throw exErr;
    const existingUrls = new Set(existing.map((e) => e.url).filter(Boolean));
    let position = existing.reduce((m, e) => Math.max(m, e.position + 1), 0);

    let added = 0;
    for (const file of files) {
      const type = contentTypeFor(file);
      if (!type) { console.log(`   - ${file}: skipped (only .jpg .jpeg .png .webp)`); continue; }
      const filePath = path.join(dir, file);
      const size = fs.statSync(filePath).size;
      if (size > MAX_BYTES) {
        failures.push(`${place.name}/${file}: bigger than 10 MB — make it smaller first`);
        continue;
      }

      const key = storagePath(place.id, file);
      const publicUrl = db.storage.from(BUCKET).getPublicUrl(key).data.publicUrl;
      if (existingUrls.has(publicUrl)) { skipped++; continue; }

      if (dryRun) { console.log(`   + ${file} → would upload as photo #${position + 1}`); position++; added++; continue; }

      try {
        const { error: upErr } = await db.storage.from(BUCKET)
          .upload(key, fs.readFileSync(filePath), { contentType: type, upsert: true, cacheControl: '86400' });
        if (upErr) throw upErr;
        const { error: insErr } = await db.from('place_photos').insert({
          place_id: place.id,
          url: publicUrl,
          ...credit,
          position: position++,
          approved: true,
          hidden: false,
        });
        if (insErr) throw insErr;
        added++; uploaded++;
      } catch (err) {
        failures.push(`${place.name}/${file}: ${err.message}`);
      }
    }
    console.log(`[${i + 1}/${matched.length}] ${place.name}: ${added} new photo(s)` +
      (credit.author_name ? ` — credit: ${credit.author_name}` : ''));
  }

  console.log('\n----- summary -----');
  console.log(`${dryRun ? 'Would upload' : 'Uploaded'}: ${dryRun ? '(see above)' : uploaded}`);
  console.log(`Already there (skipped): ${skipped}`);
  console.log(`Failed: ${failures.length}`);
  for (const f of failures) console.log(`  ✖ ${f}`);
  if (failures.length) process.exitCode = 1;
}

main().catch((err) => { console.error(err); process.exit(1); });
