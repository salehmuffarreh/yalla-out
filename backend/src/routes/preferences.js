// GET /me/preferences  -> your saved survey answers (or 404 if never saved)
// PUT /me/preferences  -> save (create or replace) your survey answers

const express = require('express');
const { HttpError, fromSupabase } = require('../errors');
const { validatePreferences } = require('../validation');

const router = express.Router();

const COLUMNS = 'kind, budget_kd, location_mode, area, seating, cafe_types, food_types, group_size, must_haves, updated_at';

// Helper used by /feed too: load the user's preferences or null.
async function loadPreferences(db, userId) {
  const { data, error } = await db
    .from('preferences')
    .select(COLUMNS)
    .eq('user_id', userId)
    .maybeSingle(); // returns null instead of an error when there is no row
  if (error) throw fromSupabase(error);
  return data;
}

router.get('/', async (req, res) => {
  const prefs = await loadPreferences(req.db, req.user.id);
  if (!prefs) {
    throw new HttpError(404, 'NO_PREFERENCES', 'You have not filled the survey yet.');
  }
  res.json({ preferences: prefs });
});

router.put('/', async (req, res) => {
  const prefs = validatePreferences(req.body);

  // "upsert" = insert, or update if a row with this user_id already exists.
  const { data, error } = await req.db
    .from('preferences')
    .upsert({ user_id: req.user.id, ...prefs, updated_at: new Date().toISOString() })
    .select(COLUMNS)
    .single();
  if (error) throw fromSupabase(error);

  res.json({ preferences: data });
});

module.exports = { router, loadPreferences };
