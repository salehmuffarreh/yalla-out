// POST /feed   body: { lat?, lng? }
// Returns the places that match your survey answers, closest first.
// If you don't send lat/lng, we measure from the centre of your survey area.

const express = require('express');
const { HttpError, fromSupabase } = require('../errors');
const { validateLatLng } = require('../validation');
const { AREA_CENTERS } = require('../constants');
const { loadPreferences } = require('./preferences');
const { toPlaceJson, baseUrlFrom } = require('./placeJson');

const router = express.Router();

router.post('/', async (req, res) => {
  const body = req.body ?? {};
  if (typeof body !== 'object' || Array.isArray(body)) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Body must be a JSON object like { "lat": 29.37, "lng": 47.97 }');
  }

  const prefs = await loadPreferences(req.db, req.user.id);
  if (!prefs) {
    throw new HttpError(409, 'NO_PREFERENCES',
      'Fill the survey first (PUT /me/preferences), then ask for your feed.');
  }

  // Where are we measuring distance from?
  const position = validateLatLng(body.lat, body.lng);
  const origin = position
    ? { ...position, source: 'device' }
    : { ...AREA_CENTERS[prefs.area], source: 'area_center', area: prefs.area };

  // The filtering + sorting happens in the database (see migration 3).
  const { data, error } = await req.db.rpc('feed_places', {
    p_lat: origin.lat,
    p_lng: origin.lng,
    p_kind: prefs.kind,
    p_budget_kd: prefs.budget_kd,
    p_seating: prefs.seating,
    p_cafe_types: prefs.cafe_types,
    p_food_types: prefs.food_types,
    p_must_haves: prefs.must_haves,
    p_group_size: prefs.group_size,
  });
  if (error) throw fromSupabase(error);

  res.json({ origin, count: data.length, places: data.map((row) => toPlaceJson(row, baseUrlFrom(req))) });
});

module.exports = router;
