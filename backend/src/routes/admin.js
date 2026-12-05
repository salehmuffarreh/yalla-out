// Admin-only endpoints for choosing which photos users see.
// Every route here runs after requireAuth + requireAdmin (see app.js).
//
//   GET   /admin/places               list places with photo counts (for a picker)
//   GET   /admin/places/:id/photos    ALL photos of a place (approved or not)
//   PATCH /admin/photos/:id           { approved?, hidden?, position? }

const express = require('express');
const { HttpError, fromSupabase } = require('../errors');
const { validatePlaceId, validatePhotoId, validatePhotoPatch } = require('../validation');
const { toPhotoItem, baseUrlFrom } = require('./placeJson');

const router = express.Router();

const PHOTO_COLUMNS = 'id, place_id, url, google_photo_name, author_name, author_url, ' +
  'width_px, height_px, position, approved, hidden, fetched_at';

function toAdminPhotoJson(row, baseUrl) {
  return {
    ...toPhotoItem(row, baseUrl),   // id, url, author_name, author_url, source
    place_id: row.place_id,
    google_photo_name: row.google_photo_name,
    width_px: row.width_px,
    height_px: row.height_px,
    position: row.position,
    approved: row.approved,
    hidden: row.hidden,
    visible_to_users: row.approved && !row.hidden,
    fetched_at: row.fetched_at,     // when we got it from Google
  };
}

// ---------- GET /admin/places ----------
router.get('/places', async (req, res) => {
  const { data, error } = await req.db.from('places')
    .select('id, name, kind, area, google_place_id, place_photos(approved, hidden)')
    .order('name');
  if (error) throw fromSupabase(error);

  res.json({
    count: data.length,
    places: data.map((p) => ({
      id: p.id,
      name: p.name,
      kind: p.kind,
      area: p.area,
      google_place_id: p.google_place_id,
      photos_total: p.place_photos.length,
      photos_visible: p.place_photos.filter((ph) => ph.approved && !ph.hidden).length,
    })),
  });
});

// ---------- GET /admin/places/:id/photos ----------
router.get('/places/:id/photos', async (req, res) => {
  const id = validatePlaceId(req.params.id);

  const { data: place, error: placeError } = await req.db.from('places')
    .select('id, name').eq('id', id).maybeSingle();
  if (placeError) throw fromSupabase(placeError);
  if (!place) throw new HttpError(404, 'PLACE_NOT_FOUND', `No place with id ${id}.`);

  const { data, error } = await req.db.from('place_photos')
    .select(PHOTO_COLUMNS)
    .eq('place_id', id)
    .order('position').order('id');
  if (error) throw fromSupabase(error);

  const base = baseUrlFrom(req);
  res.json({ place, count: data.length, photos: data.map((r) => toAdminPhotoJson(r, base)) });
});

// ---------- PATCH /admin/photos/:id ----------
router.patch('/photos/:id', async (req, res) => {
  const id = validatePhotoId(req.params.id);
  const changes = validatePhotoPatch(req.body);

  const { data, error } = await req.db.from('place_photos')
    .update(changes).eq('id', id)
    .select(PHOTO_COLUMNS)
    .maybeSingle();
  if (error) throw fromSupabase(error);
  if (!data) throw new HttpError(404, 'PHOTO_NOT_FOUND', `No photo with id ${id}.`);

  res.json({ photo: toAdminPhotoJson(data, baseUrlFrom(req)) });
});

module.exports = router;
