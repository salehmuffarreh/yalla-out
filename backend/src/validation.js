// Input validation: check what the user sent BEFORE touching the database.
// Each validator either returns clean values or throws a 400 error that
// lists every problem it found (so the user can fix them all at once).

const { HttpError } = require('./errors');
const C = require('./constants');

function fail(details) {
  throw new HttpError(400, 'VALIDATION_ERROR', 'Some values are invalid.', details);
}

function isPlainObject(x) {
  return x !== null && typeof x === 'object' && !Array.isArray(x);
}

// Checks an array of strings: every item allowed, no duplicates.
function checkList(body, field, allowed, problems) {
  const value = body[field];
  if (value === undefined) return []; // lists are optional -> empty = no preference
  if (!Array.isArray(value)) {
    problems.push(`${field} must be an array, e.g. ["${allowed[0]}"]`);
    return [];
  }
  const bad = value.filter((v) => !allowed.includes(v));
  if (bad.length) {
    problems.push(`${field} has unknown value(s): ${bad.map((b) => JSON.stringify(b)).join(', ')}. ` +
      `Allowed: ${allowed.join(', ')}`);
  }
  if (new Set(value).size !== value.length) problems.push(`${field} has duplicate values`);
  return value;
}

function checkInt(body, field, min, max, problems) {
  const value = body[field];
  if (!Number.isInteger(value) || value < min || value > max) {
    problems.push(`${field} must be a whole number from ${min} to ${max}`);
  }
  return value;
}

function checkOneOf(body, field, allowed, problems) {
  const value = body[field];
  if (!allowed.includes(value)) {
    problems.push(`${field} must be one of: ${allowed.join(', ')}`);
  }
  return value;
}

// ---------- PUT /me/preferences ----------
const PREFERENCE_FIELDS = ['kind', 'budget_kd', 'location_mode', 'area', 'seating',
  'cafe_types', 'food_types', 'group_size', 'must_haves'];

function validatePreferences(body) {
  if (!isPlainObject(body)) fail(['Body must be a JSON object']);

  const problems = [];
  const unknown = Object.keys(body).filter((k) => !PREFERENCE_FIELDS.includes(k));
  if (unknown.length) problems.push(`Unknown field(s): ${unknown.join(', ')}`);

  const prefs = {
    kind:       checkOneOf(body, 'kind', C.KINDS, problems),
    budget_kd:  checkInt(body, 'budget_kd', 0, 30, problems),
    // Optional. Missing = 'area' (how the survey worked before this question existed).
    location_mode: body.location_mode === undefined
      ? 'area'
      : checkOneOf(body, 'location_mode', C.LOCATION_MODES, problems),
    // Always required: it's the fallback starting point when the phone's location isn't available.
    area:       checkOneOf(body, 'area', C.AREAS, problems),
    seating:    checkOneOf(body, 'seating', C.SEATING, problems),
    cafe_types: checkList(body, 'cafe_types', C.CAFE_TYPES, problems),
    food_types: checkList(body, 'food_types', C.FOOD_TYPES, problems),
    group_size: checkInt(body, 'group_size', 1, 10, problems),
    must_haves: checkList(body, 'must_haves', C.MUST_HAVES, problems),
  };

  if (problems.length) fail(problems);
  return prefs;
}

// ---------- lat / lng (POST /feed body, or ?lat=&lng= query) ----------
// Both optional, but if you send one you must send the other.
function validateLatLng(lat, lng) {
  const problems = [];
  const has = (v) => v !== undefined && v !== null && v !== '';

  if (!has(lat) && !has(lng)) return null; // not given -> caller uses a fallback
  if (!has(lat) || !has(lng)) fail(['Send both lat and lng, or neither']);

  const la = typeof lat === 'string' ? Number(lat) : lat;
  const ln = typeof lng === 'string' ? Number(lng) : lng;
  if (typeof la !== 'number' || !Number.isFinite(la) || la < -90 || la > 90) {
    problems.push('lat must be a number from -90 to 90');
  }
  if (typeof ln !== 'number' || !Number.isFinite(ln) || ln < -180 || ln > 180) {
    problems.push('lng must be a number from -180 to 180');
  }
  if (problems.length) fail(problems);
  return { lat: la, lng: ln };
}

// ---------- :id in the URL ----------
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function validatePlaceId(id) {
  if (!UUID_RE.test(id)) fail([`"${id}" is not a valid place id (expected a UUID)`]);
  return id;
}

// ---------- POST /places/:id/reviews ----------
function validateReview(body) {
  if (!isPlainObject(body)) fail(['Body must be a JSON object like { "text": "..." }']);
  if (typeof body.text !== 'string') fail(['text is required and must be a string']);
  const text = body.text.trim();
  if (text.length < 1) fail(['text cannot be empty']);
  if (text.length > 1000) fail(['text must be at most 1000 characters']);
  return { text };
}

// ---------- /admin/photos/:id ----------
function validatePhotoId(id) {
  if (!UUID_RE.test(id)) fail([`"${id}" is not a valid photo id (expected a UUID)`]);
  return id;
}

// PATCH body: any of { approved: bool, hidden: bool, position: int 0–999 }
function validatePhotoPatch(body) {
  if (!isPlainObject(body)) fail(['Body must be a JSON object like { "approved": true }']);
  const allowed = ['approved', 'hidden', 'position'];
  const problems = [];
  const unknown = Object.keys(body).filter((k) => !allowed.includes(k));
  if (unknown.length) problems.push(`Unknown field(s): ${unknown.join(', ')}`);
  if (Object.keys(body).filter((k) => allowed.includes(k)).length === 0) {
    problems.push('Send at least one of: approved, hidden, position');
  }
  for (const key of ['approved', 'hidden']) {
    if (key in body && typeof body[key] !== 'boolean') problems.push(`${key} must be true or false`);
  }
  if ('position' in body && (!Number.isInteger(body.position) || body.position < 0 || body.position > 999)) {
    problems.push('position must be a whole number from 0 to 999');
  }
  if (problems.length) fail(problems);

  const changes = {};
  for (const key of allowed) if (key in body) changes[key] = body[key];
  return changes;
}

module.exports = {
  validatePreferences, validateLatLng, validatePlaceId, validateReview,
  validatePhotoId, validatePhotoPatch,
};
