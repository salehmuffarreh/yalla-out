// End-to-end API tests against your REAL Supabase project.
//
// What happens:
//   1. Two throwaway users are created (test-...@example.com) with the secret key.
//   2. The Express app starts on a random port.
//   3. We call the endpoints like a frontend would, as those users.
//   4. The users are deleted at the end (their likes/reviews/survey go with them).
//
// Needs: migrations + seed applied, and SUPABASE_SERVICE_ROLE_KEY in backend/.env.
// If the key is missing these tests are skipped (the unit tests still run).

const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });

const SKIP = ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY']
  .filter((name) => !process.env[name])
  .map((name) => `${name} not set in backend/.env`)
  .join(', ') || false;

// Only load the app when we can actually run (config.js throws without keys).
const config = SKIP ? null : require('../src/config');
const app = SKIP ? null : require('../src/app');

// Fixed ids of some sample places from supabase/seed.sql
const CAFE_2 = '00000000-0000-4000-8000-0000000000c2';
const CAFE_5 = '00000000-0000-4000-8000-0000000000c5';
const CAFE_7 = '00000000-0000-4000-8000-0000000000c7';
const CAFE_8 = '00000000-0000-4000-8000-0000000000c8';
const RESTAURANT_7 = '00000000-0000-4000-8000-0000000000a7';

let server, baseUrl, admin, testPlaceId;
const users = {}; // { alice: { id, token }, bob: {...} }

// A Supabase client acting as one of our test users (to test the database's
// own security rules directly, without going through Express).
function dbAs(who) {
  return createClient(config.supabaseUrl, config.supabaseAnonKey, {
    auth: { persistSession: false },
    global: { headers: { Authorization: `Bearer ${users[who].token}` } },
  });
}

// Small helper: call our API as a user ("alice", "bob" or null for logged out).
async function call(who, method, path, body) {
  const headers = { 'Content-Type': 'application/json' };
  if (who) headers.Authorization = `Bearer ${users[who].token}`;
  const res = await fetch(baseUrl + path, {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}

async function createTestUser(name) {
  const email = `test-${name}-${Date.now()}@example.com`;
  const password = `Pw-${Math.random().toString(36).slice(2)}-${Date.now()}`;
  const { data, error } = await admin.auth.admin.createUser({
    email, password, email_confirm: true, user_metadata: { name },
  });
  if (error) throw error;
  const anon = createClient(config.supabaseUrl, config.supabaseAnonKey, { auth: { persistSession: false } });
  const login = await anon.auth.signInWithPassword({ email, password });
  if (login.error) throw login.error;
  return { id: data.user.id, token: login.data.session.access_token };
}

// The survey answers used in most tests.
const studySurvey = {
  kind: 'cafes', budget_kd: 3, area: 'Kuwait City', seating: 'indoor',
  cafe_types: ['Study-friendly'], food_types: [], group_size: 2,
  must_haves: ['Wi-Fi', 'Power outlets'],
};

describe('Yalla Out API', { skip: SKIP }, () => {
  before(async () => {
    admin = createClient(config.supabaseUrl, config.supabaseServiceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    users.alice = await createTestUser('Alice');
    users.bob = await createTestUser('Bob');
    await new Promise((resolve) => { server = app.listen(0, resolve); });
    baseUrl = `http://localhost:${server.address().port}`;

    // A temporary café with UNKNOWN price, features and group size (like the
    // CSV cafés), next to the Kuwait City centre. Deleted in after().
    const { data, error } = await admin.from('places').insert({
      name: `Test Unknown Café ${Date.now()}`, kind: 'cafe', area: 'Kuwait City',
      location: 'SRID=4326;POINT(47.9775 29.3760)', seating: 'indoor',
      tags: ['Quiet', 'Nice view'],
    }).select('id').single();
    if (error) throw error;
    testPlaceId = data.id;
  });

  after(async () => {
    server?.close();
    if (testPlaceId) await admin.from('places').delete().eq('id', testPlaceId); // photos go with it
    for (const u of Object.values(users)) await admin.auth.admin.deleteUser(u.id);
  });

  // ------------------------------------------------------------------
  describe('auth', () => {
    test('/health works without login', async () => {
      const r = await call(null, 'GET', '/health');
      assert.equal(r.status, 200);
      assert.equal(r.body.status, 'ok');
    });

    test('other endpoints need a valid token', async () => {
      assert.equal((await call(null, 'GET', '/me/preferences')).status, 401);
      const fake = await fetch(baseUrl + '/feed', { method: 'POST', headers: { Authorization: 'Bearer not-a-real-token' } });
      assert.equal(fake.status, 401);
    });
  });

  // ------------------------------------------------------------------
  describe('survey (preferences)', () => {
    test('404 before the survey is filled', async () => {
      const r = await call('alice', 'GET', '/me/preferences');
      assert.equal(r.status, 404);
      assert.equal(r.body.error.code, 'NO_PREFERENCES');
    });

    test('feed asks you to fill the survey first', async () => {
      const r = await call('alice', 'POST', '/feed', {});
      assert.equal(r.status, 409);
    });

    test('saves and loads the survey', async () => {
      const put = await call('alice', 'PUT', '/me/preferences', studySurvey);
      assert.equal(put.status, 200);
      const get = await call('alice', 'GET', '/me/preferences');
      assert.equal(get.status, 200);
      const { updated_at, ...saved } = get.body.preferences;
      assert.deepEqual(saved, { ...studySurvey, location_mode: 'area' });
    });

    test('location_mode is saved and loaded', async () => {
      await call('alice', 'PUT', '/me/preferences', { ...studySurvey, location_mode: 'nearby' });
      let get = await call('alice', 'GET', '/me/preferences');
      assert.equal(get.body.preferences.location_mode, 'nearby');
      await call('alice', 'PUT', '/me/preferences', studySurvey); // no location_mode -> back to 'area'
      get = await call('alice', 'GET', '/me/preferences');
      assert.equal(get.body.preferences.location_mode, 'area');
    });

    test('saving again replaces the answers', async () => {
      await call('alice', 'PUT', '/me/preferences', { ...studySurvey, budget_kd: 7 });
      const get = await call('alice', 'GET', '/me/preferences');
      assert.equal(get.body.preferences.budget_kd, 7);
      await call('alice', 'PUT', '/me/preferences', studySurvey); // put it back
    });

    test('rejects invalid answers with details', async () => {
      const r = await call('alice', 'PUT', '/me/preferences', { ...studySurvey, budget_kd: 99, area: 'Paris' });
      assert.equal(r.status, 400);
      assert.equal(r.body.error.code, 'VALIDATION_ERROR');
      assert.equal(r.body.error.details.length, 2);
    });

    test('users cannot see each other\'s survey', async () => {
      const r = await call('bob', 'GET', '/me/preferences');
      assert.equal(r.status, 404); // Bob has none; Alice's is invisible to him
    });
  });

  // ------------------------------------------------------------------
  describe('feed filtering', () => {
    // Checks every rule from the spec on every returned place.
    function assertMatches(places, s) {
      for (const p of places) {
        if (s.kind === 'cafes') assert.equal(p.kind, 'cafe', p.name);
        if (s.kind === 'restaurants') assert.equal(p.kind, 'restaurant', p.name);
        // null = unknown, and unknown values PASS the filters
        if (s.budget_kd < 30 && p.price.min_kd !== null) assert.ok(p.price.min_kd <= s.budget_kd, `${p.name} too expensive`);
        if (s.seating !== 'no_preference') assert.ok([s.seating, 'both'].includes(p.seating), `${p.name} seating`);
        let wanted = p.kind === 'cafe' ? s.cafe_types : s.food_types;
        if (wanted.includes('Sea view') || wanted.includes('Nice view')) wanted = [...wanted, 'Sea view', 'Nice view'];
        if (wanted.length) assert.ok(p.tags.some((t) => wanted.includes(t)), `${p.name} no matching tag`);
        if (p.features !== null) for (const m of s.must_haves) assert.ok(p.features.includes(m), `${p.name} missing ${m}`);
        if (p.max_group_size !== null) assert.ok(p.max_group_size >= s.group_size, `${p.name} too small`);
      }
      // closest first
      for (let i = 1; i < places.length; i++) {
        assert.ok(places[i - 1].distance_km <= places[i].distance_km, 'not sorted by distance');
      }
    }

    test('only matching places, closest first, from area centre', async () => {
      const r = await call('alice', 'POST', '/feed', {});
      assert.equal(r.status, 200);
      assert.equal(r.body.origin.source, 'area_center');
      assert.equal(r.body.origin.area, 'Kuwait City');
      assertMatches(r.body.places, studySurvey);

      const ids = r.body.places.map((p) => p.id);
      for (const id of [CAFE_2, CAFE_5, CAFE_7]) assert.ok(ids.includes(id), `expected ${id}`);
      // Real cafés (unknown price/features) now appear too, so only check the
      // samples' order relative to each other: Café 2 (Kuwait City) is closest.
      assert.ok(ids.indexOf(CAFE_2) < ids.indexOf(CAFE_5) && ids.indexOf(CAFE_5) < ids.indexOf(CAFE_7));

      const p = r.body.places.find((x) => x.id === CAFE_2);
      for (const key of ['id', 'name', 'logo_url', 'caption', 'photos', 'photo_items', 'distance_km', 'price',
        'likes_count', 'liked_by_me', 'reviews_count', 'lat', 'lng', 'directions_google', 'directions_apple']) {
        assert.ok(key in p, `missing ${key}`);
      }
      assert.equal(p.photos.length, 3);
      assert.equal(p.photo_items.length, 3);
      assert.equal(p.photos[0], p.photo_items[0].url, 'photos and photo_items are in the same order');
    });

    test('directions links point at the place', async () => {
      const r = await call('alice', 'GET', `/places/${CAFE_2}`);
      const { lat, lng, directions_google, directions_apple } = r.body.place;
      assert.equal(directions_google, `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`);
      assert.equal(directions_apple, `https://maps.apple.com/?daddr=${lat},${lng}`);
    });

    test('uses lat/lng when given', async () => {
      // Standing right next to Sample Café 7 (Mubarak Al-Kabeer)
      const r = await call('alice', 'POST', '/feed', { lat: 29.19, lng: 48.1 });
      assert.equal(r.body.origin.source, 'device');
      assert.equal(r.body.places[0].id, CAFE_7);
      assert.ok(r.body.places[0].distance_km < 0.5);
    });

    test('rejects bad lat/lng', async () => {
      assert.equal((await call('alice', 'POST', '/feed', { lat: 500, lng: 48 })).status, 400);
      assert.equal((await call('alice', 'POST', '/feed', { lat: 29 })).status, 400);
    });

    test('changing the survey changes the feed', async () => {
      const fancy = { ...studySurvey, kind: 'restaurants', budget_kd: 30, seating: 'no_preference',
        food_types: ['Italian'], must_haves: ['Takes reservations'], group_size: 8 };
      await call('bob', 'PUT', '/me/preferences', fancy);
      const r = await call('bob', 'POST', '/feed', {});
      assertMatches(r.body.places, fancy);
      const ids = r.body.places.map((p) => p.id);
      assert.ok(ids.includes(RESTAURANT_7), 'budget 30 = 30+, so the 30–60 KD place appears');
      assert.ok(!ids.includes(CAFE_2));

      const cheap = { ...fancy, budget_kd: 10 };
      await call('bob', 'PUT', '/me/preferences', cheap);
      const r2 = await call('bob', 'POST', '/feed', {});
      assert.ok(!r2.body.places.map((p) => p.id).includes(RESTAURANT_7), 'too expensive now');
    });

    test('budget 0 = free or unknown-price places only', async () => {
      const free = { kind: 'both', budget_kd: 0, area: 'Kuwait City', seating: 'no_preference',
        cafe_types: [], food_types: [], group_size: 1, must_haves: [] };
      await call('bob', 'PUT', '/me/preferences', free);
      const r = await call('bob', 'POST', '/feed', {});
      assert.ok(r.body.places.length >= 1);
      assert.ok(r.body.places.every((p) => p.price.min_kd === 0 || p.price.min_kd === null));
      assert.ok(r.body.places.map((p) => p.id).includes(CAFE_8));
    });
  });

  // ------------------------------------------------------------------
  describe('places + likes', () => {
    test('GET /places/:id', async () => {
      const r = await call('alice', 'GET', `/places/${CAFE_2}?lat=29.379&lng=47.99`);
      assert.equal(r.status, 200);
      assert.equal(r.body.place.name, 'Sample Café 2');
      assert.ok(r.body.place.distance_km < 1);
    });

    test('bad and unknown ids', async () => {
      assert.equal((await call('alice', 'GET', '/places/abc')).status, 400);
      assert.equal((await call('alice', 'GET', '/places/00000000-0000-4000-8000-000000000000')).status, 404);
      assert.equal((await call('alice', 'POST', '/places/00000000-0000-4000-8000-000000000000/like')).status, 404);
    });

    test('like, like again (no double count), other user likes, unlike', async () => {
      const start = (await call('alice', 'GET', `/places/${CAFE_5}`)).body.place.likes_count;

      let r = await call('alice', 'POST', `/places/${CAFE_5}/like`);
      assert.equal(r.status, 200);
      assert.equal(r.body.liked_by_me, true);
      assert.equal(r.body.likes_count, start + 1);

      r = await call('alice', 'POST', `/places/${CAFE_5}/like`);
      assert.equal(r.body.likes_count, start + 1, 'liking twice must not count twice');

      r = await call('bob', 'POST', `/places/${CAFE_5}/like`);
      assert.equal(r.body.likes_count, start + 2);

      // Alice sees Bob's like in the count, and liked_by_me is about HER
      const feed = await call('alice', 'POST', '/feed', {});
      const card = feed.body.places.find((p) => p.id === CAFE_5);
      assert.equal(card.likes_count, start + 2);
      assert.equal(card.liked_by_me, true);

      r = await call('alice', 'DELETE', `/places/${CAFE_5}/like`);
      assert.equal(r.body.liked_by_me, false);
      assert.equal(r.body.likes_count, start + 1);

      await call('bob', 'DELETE', `/places/${CAFE_5}/like`);
    });
  });

  // ------------------------------------------------------------------
  describe('reviews', () => {
    test('add and list reviews', async () => {
      const text = `Test review ${Date.now()}`;
      const post = await call('alice', 'POST', `/places/${CAFE_2}/reviews`, { text: `  ${text}  ` });
      assert.equal(post.status, 201);
      assert.equal(post.body.review.text, text); // trimmed
      assert.equal(post.body.review.author.name, 'Alice');

      // Bob can read Alice's review, but it's not "his"
      const list = await call('bob', 'GET', `/places/${CAFE_2}/reviews`);
      assert.equal(list.status, 200);
      const mine = list.body.reviews.find((r) => r.text === text);
      assert.ok(mine, 'review should be listed');
      assert.equal(mine.is_mine, false);
      assert.equal(list.body.reviews[0].text, text, 'newest first');

      const place = await call('bob', 'GET', `/places/${CAFE_2}`);
      assert.ok(place.body.place.reviews_count >= 1);
    });

    test('rejects empty or missing review text', async () => {
      assert.equal((await call('alice', 'POST', `/places/${CAFE_2}/reviews`, { text: '   ' })).status, 400);
      assert.equal((await call('alice', 'POST', `/places/${CAFE_2}/reviews`, {})).status, 400);
    });

    test('invalid JSON body gives a clear error', async () => {
      const res = await fetch(`${baseUrl}/places/${CAFE_2}/reviews`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${users.alice.token}`, 'Content-Type': 'application/json' },
        body: '{not json',
      });
      assert.equal(res.status, 400);
      assert.equal((await res.json()).error.code, 'INVALID_JSON');
    });
  });

  // ------------------------------------------------------------------
  describe('unknown values + Nice view', () => {
    test('unknown price / features / group size pass even strict filters', async () => {
      // budget 0, two must-haves and a group of 10: no known place would pass all of that
      const strict = { kind: 'cafes', budget_kd: 0, area: 'Kuwait City', seating: 'indoor',
        cafe_types: ['Quiet'], food_types: [], group_size: 10, must_haves: ['Wi-Fi', 'Kids area'] };
      await call('bob', 'PUT', '/me/preferences', strict);
      const r = await call('bob', 'POST', '/feed', {});
      const mine = r.body.places.find((p) => p.id === testPlaceId);
      assert.ok(mine, 'the unknown-value café should be in the feed');
      assert.deepEqual(mine.price, { min_kd: null, max_kd: null }, 'unknown price is null, not 0');
      assert.equal(mine.features, null);
      assert.equal(mine.max_group_size, null);
    });

    test('"Sea view" (old) and "Nice view" (new) match the same places', async () => {
      for (const word of ['Sea view', 'Nice view']) {
        const s = { kind: 'cafes', budget_kd: 30, area: 'Kuwait City', seating: 'no_preference',
          cafe_types: [word], food_types: [], group_size: 1, must_haves: [] };
        assert.equal((await call('bob', 'PUT', '/me/preferences', s)).status, 200, `${word} accepted`);
        const r = await call('bob', 'POST', '/feed', {});
        assert.ok(r.body.places.some((p) => p.id === testPlaceId), `${word} finds the "Nice view" café`);
      }
    });
  });

  // ------------------------------------------------------------------
  describe('admin photos', () => {
    let googlePhoto, otherPhoto;
    const fakeName = `places/TESTPLACE${Date.now()}/photos/testphotoA`;

    before(async () => {
      const { data, error } = await admin.from('place_photos').insert([
        { place_id: testPlaceId, google_photo_name: fakeName, author_name: 'Google Author',
          author_url: 'https://maps.google.com/maps/contrib/1', position: 0, approved: true },
        { place_id: testPlaceId, url: 'https://example.com/b.jpg', author_name: 'Other Author',
          position: 1, approved: false },
      ]).select('id, google_photo_name');
      if (error) throw error;
      googlePhoto = data.find((p) => p.google_photo_name);
      otherPhoto = data.find((p) => !p.google_photo_name);
    });

    const visiblePhotos = async () => (await call('bob', 'GET', `/places/${testPlaceId}`)).body.place.photo_items;

    test('normal users get 403 on admin endpoints and cannot make themselves admin', async () => {
      assert.equal((await call('bob', 'GET', '/admin/places')).status, 403);
      assert.equal((await call('bob', 'PATCH', `/admin/photos/${otherPhoto.id}`, { approved: true })).status, 403);
      const { error } = await dbAs('bob').from('profiles').update({ is_admin: true }).eq('id', users.bob.id);
      assert.ok(error, 'updating is_admin must be refused by the database');
      const { data } = await dbAs('bob').from('place_photos').select('id').eq('place_id', testPlaceId);
      assert.equal(data.length, 1, 'RLS: users only see approved, non-hidden photos');
    });

    test('users see only approved photos, with author credit and a proxy URL', async () => {
      const items = await visiblePhotos();
      assert.equal(items.length, 1);
      assert.equal(items[0].author_name, 'Google Author');
      assert.equal(items[0].source, 'google');
      assert.ok(items[0].url.endsWith(`/photos/${fakeName}`), 'Google photos go through our proxy');
    });

    test('admin can list, approve, hide and reorder photos', async () => {
      await admin.from('profiles').update({ is_admin: true }).eq('id', users.alice.id);

      const list = await call('alice', 'GET', `/admin/places/${testPlaceId}/photos`);
      assert.equal(list.status, 200);
      assert.equal(list.body.count, 2, 'admins see unapproved photos too');

      let r = await call('alice', 'PATCH', `/admin/photos/${otherPhoto.id}`, { approved: true });
      assert.equal(r.status, 200);
      assert.equal(r.body.photo.visible_to_users, true);
      assert.equal((await visiblePhotos()).length, 2);

      r = await call('alice', 'PATCH', `/admin/photos/${googlePhoto.id}`, { hidden: true });
      assert.equal(r.body.photo.visible_to_users, false);
      let items = await visiblePhotos();
      assert.deepEqual(items.map((i) => i.id), [otherPhoto.id], 'hidden photo is gone for users');

      await call('alice', 'PATCH', `/admin/photos/${googlePhoto.id}`, { hidden: false, position: 5 });
      items = await visiblePhotos();
      assert.deepEqual(items.map((i) => i.id), [otherPhoto.id, googlePhoto.id], 'position decides the order');
    });

    test('admin PATCH validation', async () => {
      assert.equal((await call('alice', 'PATCH', `/admin/photos/${otherPhoto.id}`, {})).status, 400);
      assert.equal((await call('alice', 'PATCH', `/admin/photos/${otherPhoto.id}`, { approved: 'yes' })).status, 400);
      assert.equal((await call('alice', 'PATCH', `/admin/photos/${otherPhoto.id}`, { position: -1 })).status, 400);
      assert.equal((await call('alice', 'PATCH', '/admin/photos/00000000-0000-4000-8000-000000000000', { hidden: true })).status, 404);
    });

    test('photo proxy only serves photo names from our database', async () => {
      assert.equal((await fetch(`${baseUrl}/photos/not-a-photo`)).status, 400);
      const unknown = await fetch(`${baseUrl}/photos/places/NOPE/photos/NOPE`);
      assert.equal(unknown.status, 404);
      assert.equal((await unknown.json()).error.code, 'PHOTO_NOT_FOUND');
    });
  });
});
