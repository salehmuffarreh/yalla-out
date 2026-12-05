// GET    /places/:id            one place (optional ?lat=&lng= for distance)
// POST   /places/:id/like       like it
// DELETE /places/:id/like       unlike it
// GET    /places/:id/reviews    list reviews, newest first
// POST   /places/:id/reviews    add a review  { "text": "..." }

const express = require('express');
const { HttpError, fromSupabase } = require('../errors');
const { validatePlaceId, validateLatLng, validateReview } = require('../validation');
const { toPlaceJson, baseUrlFrom } = require('./placeJson');

const router = express.Router();

// Loads one place card, or throws 404.
async function getPlaceOr404(db, id, position) {
  const { data, error } = await db.rpc('get_place', {
    p_id: id,
    p_lat: position?.lat ?? null,
    p_lng: position?.lng ?? null,
  });
  if (error) throw fromSupabase(error);
  if (!data || data.length === 0) {
    throw new HttpError(404, 'PLACE_NOT_FOUND', `No place with id ${id}.`);
  }
  return data[0];
}

async function likesCount(db, placeId) {
  const { data, error } = await db.rpc('place_like_count', { p_place_id: placeId });
  if (error) throw fromSupabase(error);
  return Number(data);
}

// ---------- GET /places/:id ----------
router.get('/:id', async (req, res) => {
  const id = validatePlaceId(req.params.id);
  const position = validateLatLng(req.query.lat, req.query.lng);
  const row = await getPlaceOr404(req.db, id, position);
  res.json({ place: toPlaceJson(row, baseUrlFrom(req)) });
});

// ---------- POST /places/:id/like ----------
router.post('/:id/like', async (req, res) => {
  const id = validatePlaceId(req.params.id);
  await getPlaceOr404(req.db, id);

  const { error } = await req.db.from('likes').insert({ user_id: req.user.id, place_id: id });
  // 23505 = "already exists" -> you already liked it, that's fine (no double likes).
  if (error && error.code !== '23505') throw fromSupabase(error);

  res.json({ place_id: id, liked_by_me: true, likes_count: await likesCount(req.db, id) });
});

// ---------- DELETE /places/:id/like ----------
router.delete('/:id/like', async (req, res) => {
  const id = validatePlaceId(req.params.id);
  await getPlaceOr404(req.db, id);

  const { error } = await req.db.from('likes').delete()
    .eq('user_id', req.user.id).eq('place_id', id);
  if (error) throw fromSupabase(error);

  res.json({ place_id: id, liked_by_me: false, likes_count: await likesCount(req.db, id) });
});

// ---------- GET /places/:id/reviews ----------
const REVIEW_COLUMNS = 'id, text, created_at, user_id, author:profiles(name)';

function toReviewJson(row, myId) {
  return {
    id: row.id,
    text: row.text,
    created_at: row.created_at,
    author: { id: row.user_id, name: row.author?.name || '' },
    is_mine: row.user_id === myId,
  };
}

router.get('/:id/reviews', async (req, res) => {
  const id = validatePlaceId(req.params.id);
  await getPlaceOr404(req.db, id);

  const { data, error } = await req.db.from('reviews')
    .select(REVIEW_COLUMNS)
    .eq('place_id', id)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw fromSupabase(error);

  res.json({ place_id: id, count: data.length, reviews: data.map((r) => toReviewJson(r, req.user.id)) });
});

// ---------- POST /places/:id/reviews ----------
router.post('/:id/reviews', async (req, res) => {
  const id = validatePlaceId(req.params.id);
  const { text } = validateReview(req.body);
  await getPlaceOr404(req.db, id);

  const { data, error } = await req.db.from('reviews')
    .insert({ user_id: req.user.id, place_id: id, text })
    .select(REVIEW_COLUMNS)
    .single();
  if (error) throw fromSupabase(error);

  res.status(201).json({ review: toReviewJson(data, req.user.id) });
});

module.exports = router;
