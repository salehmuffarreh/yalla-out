// Unit tests for the CSV import and the place JSON shape. No database needed.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_ANON_KEY ||= 'test';

const { parseCsv } = require('../scripts/lib/csv');
const { cafeRowToPlace } = require('../scripts/lib/cafeImport');
const { toPlaceJson } = require('../src/routes/placeJson');
const { validatePhotoPatch } = require('../src/validation');

test('CSV reader handles quotes, commas in quotes, "" and Windows line endings', () => {
  const rows = parseCsv('a,b,c\r\n1,"x, y","say ""hi"""\r\n\r\n2,,last\n');
  assert.deepEqual(rows, [
    { a: '1', b: 'x, y', c: 'say "hi"' },
    { a: '2', b: '', c: 'last' },
  ]);
});

test('the real seed/cafes.csv has 102 cafés that all convert', () => {
  const file = path.join(__dirname, '..', 'seed', 'cafes.csv');
  const rows = parseCsv(fs.readFileSync(file, 'utf8'));
  assert.equal(rows.length, 102);
  const places = rows.map(cafeRowToPlace);
  assert.equal(new Set(places.map((p) => p.google_place_id)).size, 102, 'place IDs are unique');
  assert.ok(places.every((p) => p.kind === 'cafe' && p.area === 'Kuwait City'));
});

const row = (extra) => ({
  group: 'Outdoor', name: 'Forest', type: 'Specialty', latitude: '29.378806', longitude: '48.000111',
  google_maps_link: 'https://maps.example/forest', place_id: 'ChIJtest', rating: '4.4', review_count: '554',
  hours: '24 hours', view: '', outdoor: 'yes', open_late: 'yes', cozy_aesthetic: 'yes', study_friendly: 'yes',
  indoor_outdoor: 'Indoor + outdoor', note: '24h; study room', website_or_instagram: '', ...extra,
});

test('CSV row -> place: seating, tags, caption, location', () => {
  const p = cafeRowToPlace(row());
  assert.equal(p.google_place_id, 'ChIJtest');
  assert.equal(p.seating, 'both');
  assert.deepEqual(p.tags, ['Specialty coffee', 'Open late', 'Cozy / aesthetic', 'Study-friendly']);
  assert.equal(p.caption, '24h; study room');
  assert.equal(p.location, 'SRID=4326;POINT(48.000111 29.378806)', 'longitude comes first');
  assert.equal(p.hours, '24 hours');
  assert.equal(p.website, null, 'empty website -> null');
});

test('CSV row -> place: Nice view, indoor, unknown hours, no ratings or prices', () => {
  const p = cafeRowToPlace(row({ view: 'yes', outdoor: '', type: 'View spot', hours: 'unknown',
    open_late: '', cozy_aesthetic: '', study_friendly: '' }));
  assert.equal(p.seating, 'indoor');
  assert.deepEqual(p.tags, ['Nice view']);
  assert.equal(p.hours, null);
  for (const key of ['rating', 'review_count', 'price_min_kd', 'price_max_kd', 'features', 'max_group_size']) {
    assert.ok(!(key in p), `${key} must not be imported`);
  }
});

test('CSV row -> place: bad rows are rejected', () => {
  assert.throws(() => cafeRowToPlace(row({ place_id: '' })), /place_id/);
  assert.throws(() => cafeRowToPlace(row({ latitude: 'abc' })), /latitude/);
});

const dbRow = {
  id: 'p1', name: 'Forest', kind: 'cafe', area: 'Kuwait City', logo_url: null, caption: '',
  photo_items: [
    { id: 'a', url: null, google_photo_name: 'places/X/photos/Y', author_name: 'Ali', author_url: 'https://a', position: 0 },
    { id: 'b', url: 'https://img/b.jpg', google_photo_name: null, author_name: null, author_url: null, position: 1 },
  ],
  price_min_kd: null, price_max_kd: null, distance_km: '1.5', lat: 29.37, lng: 47.98,
  likes_count: '2', liked_by_me: false, reviews_count: '0', seating: 'both', tags: [],
  features: null, max_group_size: null, opening_hours: {}, hours: '24 hours',
};

test('place JSON: directions links', () => {
  const p = toPlaceJson(dbRow, 'http://localhost:3000');
  assert.equal(p.directions_google, 'https://www.google.com/maps/dir/?api=1&destination=29.37,47.98');
  assert.equal(p.directions_apple, 'https://maps.apple.com/?daddr=29.37,47.98');
});

test('place JSON: unknown stays null (not 0), photos go through the proxy', () => {
  const p = toPlaceJson(dbRow, 'http://localhost:3000');
  assert.deepEqual(p.price, { min_kd: null, max_kd: null });
  assert.equal(p.features, null);
  assert.equal(p.max_group_size, null);
  assert.equal(p.photo_items[0].url, 'http://localhost:3000/photos/places/X/photos/Y');
  assert.equal(p.photo_items[0].source, 'google');
  assert.equal(p.photo_items[1].url, 'https://img/b.jpg');
  assert.deepEqual(p.photos, p.photo_items.map((i) => i.url));
});

test('admin photo PATCH validation', () => {
  assert.deepEqual(validatePhotoPatch({ approved: true, position: 3 }), { approved: true, position: 3 });
  assert.throws(() => validatePhotoPatch({}), (e) => JSON.stringify(e.details).includes("at least one"));
  assert.throws(() => validatePhotoPatch({ hidden: 'no' }));
  assert.throws(() => validatePhotoPatch({ position: 1.5 }));
  assert.throws(() => validatePhotoPatch({ approved: true, url: 'x' }));
});

const upload = require('../scripts/lib/photoUpload');

test('photo upload: only pictures are accepted', () => {
  assert.equal(upload.contentTypeFor('1.JPG'), 'image/jpeg');
  assert.equal(upload.contentTypeFor('a.webp'), 'image/webp');
  assert.equal(upload.contentTypeFor('notes.txt'), null);
  assert.equal(upload.contentTypeFor('noext'), null);
});

test('photo upload: files sorted like a human (2 before 10)', () => {
  assert.deepEqual(upload.naturalSort(['10.jpg', '2.jpg', '1.jpg']), ['1.jpg', '2.jpg', '10.jpg']);
});

test('photo upload: credit.txt', () => {
  assert.deepEqual(upload.parseCredit('Sara\nhttps://instagram.com/sara\n'),
    { author_name: 'Sara', author_url: 'https://instagram.com/sara' });
  assert.deepEqual(upload.parseCredit('  Sara  \r\n'), { author_name: 'Sara', author_url: null });
  assert.deepEqual(upload.parseCredit(''), { author_name: null, author_url: null });
  assert.throws(() => upload.parseCredit('Sara\ninstagram.com/sara'), /http/);
});

test('photo upload: folders match café names, ignoring capitals', () => {
  const places = [{ id: '1', name: 'Forest' }, { id: '2', name: '% Arabica Downtown' }];
  const r = upload.matchFolders(['forest', '% Arabica Downtown', 'Forrest'], places);
  assert.deepEqual(r.matched.map((m) => m.place.id), ['1', '2']);
  assert.deepEqual(r.unknown, ['Forrest']);
});

test('photo upload: storage path is safe and stable', () => {
  assert.equal(upload.storagePath('abc', 'My Photo (1).JPG'), 'abc/my-photo-1.jpg');
  assert.equal(upload.storagePath('abc', 'front.png'), 'abc/front.png');
});
