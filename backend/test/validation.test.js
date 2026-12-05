// Unit tests for input validation. No database needed.
// Run: npm test   (uses Node's built-in test runner)

const { test } = require('node:test');
const assert = require('node:assert/strict');

// config.js requires these; the values don't matter for these tests.
process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_ANON_KEY ||= 'test';

const { validatePreferences, validateLatLng, validatePlaceId, validateReview } = require('../src/validation');

const goodSurvey = {
  kind: 'cafes', budget_kd: 5, area: 'Salmiya', seating: 'indoor',
  cafe_types: ['Quiet'], food_types: [], group_size: 2, must_haves: ['Wi-Fi'],
};

// Helper: expect a 400 VALIDATION_ERROR whose details mention `text`.
function assertRejects(fn, text) {
  assert.throws(fn, (err) => {
    assert.equal(err.status, 400);
    assert.equal(err.code, 'VALIDATION_ERROR');
    assert.match(JSON.stringify(err.details), new RegExp(text));
    return true;
  });
}

test('survey: a correct survey passes (location_mode defaults to "area")', () => {
  assert.deepEqual(validatePreferences(goodSurvey), { ...goodSurvey, location_mode: 'area' });
});

test('survey: location_mode accepts nearby / area / anywhere only', () => {
  for (const mode of ['nearby', 'area', 'anywhere']) {
    assert.equal(validatePreferences({ ...goodSurvey, location_mode: mode }).location_mode, mode);
  }
  assert.throws(() => validatePreferences({ ...goodSurvey, location_mode: 'far' }), /invalid/);
  assert.throws(() => validatePreferences({ ...goodSurvey, location_mode: null }), /invalid/);
});

test('survey: lists are optional and default to empty', () => {
  const { cafe_types, food_types, must_haves, ...rest } = goodSurvey;
  const result = validatePreferences(rest);
  assert.deepEqual(result.cafe_types, []);
  assert.deepEqual(result.must_haves, []);
});

test('survey: rejects bad values with clear messages', () => {
  assertRejects(() => validatePreferences({ ...goodSurvey, kind: 'bars' }), 'kind must be one of');
  assertRejects(() => validatePreferences({ ...goodSurvey, budget_kd: 31 }), 'budget_kd');
  assertRejects(() => validatePreferences({ ...goodSurvey, budget_kd: -1 }), 'budget_kd');
  assertRejects(() => validatePreferences({ ...goodSurvey, budget_kd: 2.5 }), 'whole number');
  assertRejects(() => validatePreferences({ ...goodSurvey, budget_kd: '5' }), 'budget_kd');
  assertRejects(() => validatePreferences({ ...goodSurvey, area: 'Dubai' }), 'area');
  assertRejects(() => validatePreferences({ ...goodSurvey, seating: 'roof' }), 'seating');
  assertRejects(() => validatePreferences({ ...goodSurvey, group_size: 0 }), 'group_size');
  assertRejects(() => validatePreferences({ ...goodSurvey, group_size: 11 }), 'group_size');
  assertRejects(() => validatePreferences({ ...goodSurvey, cafe_types: ['Karaoke'] }), 'Karaoke');
  assertRejects(() => validatePreferences({ ...goodSurvey, must_haves: 'Wi-Fi' }), 'must be an array');
  assertRejects(() => validatePreferences({ ...goodSurvey, must_haves: ['Wi-Fi', 'Wi-Fi'] }), 'duplicate');
  assertRejects(() => validatePreferences({ ...goodSurvey, hacker: true }), 'Unknown field');
});

test('survey: reports ALL problems at once', () => {
  try {
    validatePreferences({ ...goodSurvey, kind: 'x', area: 'y', group_size: 99 });
    assert.fail('should have thrown');
  } catch (err) {
    assert.equal(err.details.length, 3);
  }
});

test('lat/lng: optional, but both or neither, and in range', () => {
  assert.equal(validateLatLng(undefined, undefined), null);
  assert.deepEqual(validateLatLng(29.3, 48), { lat: 29.3, lng: 48 });
  assert.deepEqual(validateLatLng('29.3', '48'), { lat: 29.3, lng: 48 }); // from ?lat= query string
  assertRejects(() => validateLatLng(29.3, undefined), 'both');
  assertRejects(() => validateLatLng(91, 48), 'lat');
  assertRejects(() => validateLatLng(29, 200), 'lng');
  assertRejects(() => validateLatLng('abc', 48), 'lat');
});

test('place id must be a UUID', () => {
  assert.equal(validatePlaceId('00000000-0000-4000-8000-0000000000c1'), '00000000-0000-4000-8000-0000000000c1');
  assertRejects(() => validatePlaceId('123'), 'not a valid place id');
});

test('review text: trimmed, not empty, max 1000 chars', () => {
  assert.deepEqual(validateReview({ text: '  Great coffee  ' }), { text: 'Great coffee' });
  assertRejects(() => validateReview({}), 'text is required');
  assertRejects(() => validateReview({ text: '   ' }), 'empty');
  assertRejects(() => validateReview({ text: 'a'.repeat(1001) }), '1000');
});
